import type { ExtensionContext, Uri } from 'vscode';
import { l10n, ViewColumn, window, workspace } from 'vscode';
import { Messenger } from 'vscode-messenger';
import { executeCommand } from '../../base/commands';
import { extensionLogOutputChannel } from '../../base/extension-output-channel';
import { createWebViewContent } from '../../editors/webview-helper';
import { type DataClass, fieldId, readDataClasses, ruleFields } from './dataclass-fields';
import { type DmnField, generateDmn } from './dmn-generator';
import { dmnTypeOf } from './dmn-type';
import { toFeelName } from './feel-name';
import {
  DmnRuleApplyRequest,
  type DmnRuleApplyResult,
  DmnRuleInitRequest,
  type DmnRuleSelection,
  DmnRuleSkipNotification
} from './protocol';

export type DmnRule = { model: string; uri: Uri; projectDirectories: string[] };

type ChosenField = { label: string; field: DmnField };

const chosenFields = (fieldIds: string[], dataClasses: DataClass[]): ChosenField[] =>
  fieldIds.flatMap(id => {
    for (const dataClass of dataClasses) {
      const field = dataClass.fields.find(candidate => id === fieldId(dataClass, candidate));
      const type = field ? dmnTypeOf(field.type) : undefined;
      if (field && type) {
        return [{ label: `${dataClass.simpleName}.${field.name}`, field: { name: field.name, type } }];
      }
    }
    return [];
  });

const duplicateName = (chosen: ChosenField[]) => {
  const names = chosen.map(({ field }) => toFeelName(field.name));
  return names.find((name, index) => names.indexOf(name) !== index);
};

const selectionProblem = (inputs: ChosenField[], outputs: ChosenField[]) => {
  if (inputs.length === 0 || outputs.length === 0) {
    return l10n.t('Choose at least one input and one output field.');
  }
  const duplicateInput = duplicateName(inputs);
  if (duplicateInput) {
    return l10n.t('Two chosen inputs are named "{0}". The inputs of a DMN rule need different names: choose other fields.', duplicateInput);
  }
  const duplicateOutput = duplicateName(outputs);
  if (duplicateOutput) {
    return l10n.t(
      'Two chosen outputs are named "{0}". The outputs of a DMN rule need different names: choose other fields.',
      duplicateOutput
    );
  }
  return undefined;
};

const labels = (chosen: ChosenField[]) => chosen.map(({ label }) => label).join(', ');

const ruleDescription = (inputs: ChosenField[], outputs: ChosenField[]) =>
  `Created with New DMN Rule. Inputs: ${labels(inputs)}. Outputs: ${labels(outputs)}. Map them to process data in the Business Rule Task.`;

const applySelection = async (rule: DmnRule, dataClasses: DataClass[], selection: DmnRuleSelection): Promise<DmnRuleApplyResult> => {
  const inputs = chosenFields(selection.inputs, dataClasses);
  const outputs = chosenFields(selection.outputs, dataClasses);
  const problem = selectionProblem(inputs, outputs);
  if (problem) {
    return { error: problem };
  }
  const dmn = generateDmn({
    modelName: rule.model,
    inputs: inputs.map(({ field }) => field),
    outputs: outputs.map(({ field }) => field),
    description: ruleDescription(inputs, outputs)
  });
  await workspace.fs.writeFile(rule.uri, new TextEncoder().encode(dmn));
  return {};
};

export const openDmnRulePanel = (context: ExtensionContext, rule: DmnRule) => {
  const panel = window.createWebviewPanel('ivy.dmnRule', l10n.t('DMN Rule {0}', rule.model), ViewColumn.Active, {
    enableScripts: true,
    retainContextWhenHidden: true
  });
  const dataClasses = readDataClasses(rule.projectDirectories, message => extensionLogOutputChannel.warn(message));
  const messenger = new Messenger();
  messenger.registerWebviewPanel(panel);
  messenger.onRequest(DmnRuleInitRequest, async () => ({ model: rule.model, fields: ruleFields(await dataClasses) }));
  messenger.onRequest(DmnRuleApplyRequest, async (selection: DmnRuleSelection) => {
    const result = await applySelection(rule, await dataClasses, selection);
    if (!result.error) {
      // closed after the answer is sent
      setTimeout(() => panel.dispose());
    }
    return result;
  });
  messenger.onNotification(DmnRuleSkipNotification, () => panel.dispose());
  panel.onDidDispose(() => executeCommand('vscode.open', rule.uri));
  panel.webview.html = createWebViewContent(context, panel.webview, 'dmn-rule');
};
