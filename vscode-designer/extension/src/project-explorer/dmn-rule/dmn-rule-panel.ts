import type { ExtensionContext, Uri } from 'vscode';
import { l10n, ViewColumn, window, workspace } from 'vscode';
import { Messenger } from 'vscode-messenger';
import { executeCommand } from '../../base/commands';
import { extensionLogOutputChannel } from '../../base/extension-output-channel';
import { createWebViewContent } from '../../editors/webview-helper';
import { type DataClass, type DataClassField, fieldId, readDataClasses, ruleFields } from './dataclass-fields';
import { type DmnField, generateDmn, toFeelName } from './dmn-generator';
import { DmnTypeMapper } from './dmn-type-mapper';
import { DmnRuleApplyRequest, DmnRuleInitRequest, type DmnRuleSelection, DmnRuleSkipNotification } from './protocol';

/** @param projectDirs the project of the rule first, then the projects it requires */
export type DmnRule = { model: string; uri: Uri; projectDirs: string[] };

type ChosenField = { label: string; field: DataClassField };

const chosenFields = (ids: string[], dataClasses: DataClass[]): ChosenField[] =>
  ids.flatMap(id => {
    for (const dataClass of dataClasses) {
      const field = dataClass.fields.find(candidate => id === fieldId(dataClass, candidate));
      if (field) {
        return [{ label: `${dataClass.simpleName}.${field.name}`, field }];
      }
    }
    return [];
  });

const duplicateName = (chosen: ChosenField[]) => {
  const names = chosen.map(({ field }) => toFeelName(field.name));
  return names.find((name, index) => names.indexOf(name) !== index);
};

/** @returns why the chosen fields cannot become a DMN rule, or undefined if they can */
const problemOf = (inputs: ChosenField[], outputs: ChosenField[]) => {
  if (inputs.length === 0 || outputs.length === 0) {
    return l10n.t('Choose at least one input and one output field.');
  }
  const input = duplicateName(inputs);
  if (input) {
    return l10n.t('Two chosen inputs are named "{0}". The inputs of a DMN rule need different names: choose other fields.', input);
  }
  const output = duplicateName(outputs);
  if (output) {
    return l10n.t('Two chosen outputs are named "{0}". The outputs of a DMN rule need different names: choose other fields.', output);
  }
  return undefined;
};

const description = (inputs: ChosenField[], outputs: ChosenField[]) =>
  `Created with New DMN Rule. Inputs: ${inputs.map(chosen => chosen.label).join(', ')}. Outputs: ${outputs
    .map(chosen => chosen.label)
    .join(', ')}. Map them to process data in the Business Rule Task.`;

const logProblem = (message: string) => extensionLogOutputChannel.warn(message);

/**
 * Lets the author choose the fields of the data classes that the new rule reads and fills, then generates the DMN
 * from them. The file is opened when the panel closes, with or without chosen fields.
 */
export const openDmnRulePanel = (context: ExtensionContext, rule: DmnRule) => {
  const panel = window.createWebviewPanel('ivy.dmnRule', l10n.t('DMN Rule {0}', rule.model), ViewColumn.Active, {
    enableScripts: true,
    retainContextWhenHidden: true
  });
  // the webview shows a spinner while the data classes are read
  const loading = readDataClasses(rule.projectDirs, logProblem);
  const messenger = new Messenger();
  messenger.registerWebviewPanel(panel);
  messenger.onRequest(DmnRuleInitRequest, async () => ({ model: rule.model, fields: ruleFields(await loading) }));
  messenger.onRequest(DmnRuleApplyRequest, async (selection: DmnRuleSelection) => {
    const dataClasses = await loading;
    const inputs = chosenFields(selection.inputs, dataClasses);
    const outputs = chosenFields(selection.outputs, dataClasses);
    const error = problemOf(inputs, outputs);
    if (error) {
      return { error };
    }
    const types = [...inputs, ...outputs].map(chosen => chosen.field.type);
    const mapper = await DmnTypeMapper.forProjects(dataClasses, rule.projectDirs, types, logProblem);
    const dmnField = ({ field }: ChosenField): DmnField => ({ name: field.name, type: mapper.toDmnType(field.type) });
    const dmn = generateDmn({
      modelName: rule.model,
      inputs: inputs.map(dmnField),
      outputs: outputs.map(dmnField),
      description: description(inputs, outputs)
    });
    await workspace.fs.writeFile(rule.uri, new TextEncoder().encode(dmn));
    // closed after the answer is sent
    setTimeout(() => panel.dispose());
    return {};
  });
  messenger.onNotification(DmnRuleSkipNotification, () => panel.dispose());
  panel.onDidDispose(() => executeCommand('vscode.open', rule.uri));
  panel.webview.html = createWebViewContent(context, panel.webview, 'dmn-rule');
};
