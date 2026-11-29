import path from 'path';
import type { ExtensionContext } from 'vscode';
import { l10n, RelativePattern, Uri, workspace } from 'vscode';
import { extensionLogOutputChannel } from '../../base/extension-output-channel';
import { logErrorMessage } from '../../base/logging-util';
import { IvyEngineManager } from '../../engine/engine-manager';
import { type AddCommandSelectionContext } from '../ivy-project-explorer';
import {
  type InputStep,
  type MSStateBase,
  MultiStepCancelledError,
  MultiStepInput,
  MultiStepInvalidStateError,
  type ProjectSelection
} from '../utils/multi-step-input';
import { DMN_EXTENSION, DMN_FOLDER, dmnRuleName, dmnRuleTemplate, isValidDmnRuleName } from './dmn-rule-file';
import { openDmnRulePanel } from './dmn-rule-panel';

interface NewDmnRuleState extends MSStateBase {
  project?: ProjectSelection;
  name?: string;
  projectFromSelection?: ProjectSelection;
}

const projectSelection = (projectPath: string): ProjectSelection => ({
  label: path.basename(projectPath),
  description: projectPath,
  path: projectPath
});

const dmnRuleUri = (projectPath: string, name: string) => Uri.joinPath(Uri.file(projectPath), DMN_FOLDER, `${name}${DMN_EXTENSION}`);

const sameDirectory = (a: string, b: string) => {
  const normalize = (dir: string) => (process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir));
  return normalize(a) === normalize(b);
};

/**
 * @returns the directory of the project and of the projects it requires, its own first: the data classes the rule can
 *          use, as the engine resolves them. Without an engine, the project alone.
 */
const projectWithRequired = async (projectPath: string) => {
  try {
    const projects = (await IvyEngineManager.instance.projects(true)) ?? [];
    const byId = new Map(projects.map(project => [project.id.id, project]));
    const start = projects.find(project => sameDirectory(project.projectDirectory, projectPath));
    const dirs = [projectPath];
    const queue = start ? [start] : [];
    const seen = new Set(queue.map(project => project.id.id));
    for (let project = queue.shift(); project; project = queue.shift()) {
      for (const dependency of project.dependencies) {
        const required = byId.get(dependency.id);
        if (required && !seen.has(required.id.id)) {
          seen.add(required.id.id);
          queue.push(required);
          // a packed project has no data class files to read
          if (!required.id.isIar && required.projectDirectory) {
            dirs.push(required.projectDirectory);
          }
        }
      }
    }
    return dirs;
  } catch (error) {
    extensionLogOutputChannel.warn(
      `The projects that ${projectPath} requires are unknown, only its own data classes are offered: ${error}`
    );
    return [projectPath];
  }
};

/** @returns a .dmn file of that name in any folder of the projects: the Business Rule Task sees only one model of a name */
const existingRule = async (projectDirs: string[], name: string) => {
  for (const dir of projectDirs) {
    const pattern = new RelativePattern(Uri.file(dir), `**/${name}${DMN_EXTENSION}`);
    const [found] = await workspace.findFiles(pattern, '**/{target,node_modules}/**', 1);
    if (found) {
      return found;
    }
  }
  return undefined;
};

export const addNewDmnRule = async (context: ExtensionContext, selectionContext: AddCommandSelectionContext) => {
  const required = new Map<string, Promise<string[]>>();
  const projectDirsOf = (projectPath: string) => {
    const known = required.get(projectPath) ?? projectWithRequired(projectPath);
    required.set(projectPath, known);
    return known;
  };

  const validateName = async (typed: string) => {
    const name = dmnRuleName(typed);
    if (!isValidDmnRuleName(name)) {
      return l10n.t(
        'Only letters, digits, "-", "_" and "." are allowed -- Must start with a letter or digit -- No spaces -- Cannot be empty'
      );
    }
    const existing = state.project ? await existingRule(await projectDirsOf(state.project.path), name) : undefined;
    if (existing) {
      return l10n.t(
        'A DMN rule with this name already exists: {0}. Choose another name, the Business Rule Task sees only one of them.',
        workspace.asRelativePath(existing)
      );
    }
    return undefined;
  };

  const stepProject: InputStep<NewDmnRuleState> = async (input: MultiStepInput<NewDmnRuleState>, state: NewDmnRuleState) => {
    if (state.projectFromSelection && state.project === undefined) {
      state.project = state.projectFromSelection;
      state.projectFromSelection = undefined;
      return;
    }
    state.project = await input.showQuickPick<ProjectSelection>({
      title: state.dialogTitle,
      titleSuffix: l10n.t('Choose project'),
      placeholder: l10n.t('Select one of the available projects'),
      currentStep: state.currentStep,
      totalSteps: state.totalSteps,
      value: state.project ? state.project.label : '',
      items: selectionContext.existingIvyProjects.map(projectSelection)
    });
  };

  const stepName: InputStep<NewDmnRuleState> = async (input: MultiStepInput<NewDmnRuleState>, state: NewDmnRuleState) => {
    state.name = await input.showTextInput({
      title: state.dialogTitle,
      titleSuffix: l10n.t('Choose name'),
      placeholder: l10n.t(
        'Enter the name of the rule, e.g. member-discount. It is the name of the model and of its file in the folder dmn.'
      ),
      currentStep: state.currentStep,
      totalSteps: state.totalSteps,
      value: state.name,
      validationFunction: validateName,
      onBack: (typedValue: string) => {
        state.name = typedValue;
      }
    });
  };

  const steps: InputStep<NewDmnRuleState>[] = [stepProject, stepName];
  const projectPath = selectionContext.projectPathSelection;
  const state: NewDmnRuleState = {
    dialogTitle: l10n.t('Add New DMN Rule'),
    currentStep: 1,
    totalSteps: steps.length,
    projectFromSelection: projectPath ? projectSelection(projectPath) : undefined
  };

  try {
    await new MultiStepInput<NewDmnRuleState>().stepThrough(steps, state);
  } catch (err) {
    if (err instanceof MultiStepCancelledError) {
      if (err.message.trim()) {
        logErrorMessage(err.message);
      }
      return;
    }
    throw err;
  }

  if (state.project === undefined || state.name === undefined) {
    throw new MultiStepInvalidStateError(
      'DMN rule creation failed due to corrupted input state. name or project selection is undefined. Current input state: ' +
        JSON.stringify(state)
    );
  }
  const name = dmnRuleName(state.name);
  const uri = dmnRuleUri(state.project.path, name);
  await workspace.fs.createDirectory(Uri.joinPath(Uri.file(state.project.path), DMN_FOLDER));
  await workspace.fs.writeFile(uri, new TextEncoder().encode(dmnRuleTemplate(name)));
  openDmnRulePanel(context, { model: name, uri, projectDirs: await projectDirsOf(state.project.path) });
};
