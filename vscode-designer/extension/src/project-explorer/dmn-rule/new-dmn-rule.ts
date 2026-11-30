import path from 'path';
import type { ExtensionContext } from 'vscode';
import { l10n, RelativePattern, Uri, workspace } from 'vscode';
import { logErrorMessage } from '../../base/logging-util';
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
import { projectDirectoriesWithRequired } from './project-directories';

interface NewDmnRuleState extends MSStateBase {
  project?: ProjectSelection;
  name?: string;
  projectFromSelection?: ProjectSelection;
}

type ProjectDirectories = (projectPath: string) => Promise<string[]>;
type NameValidator = (typedName: string) => Promise<string | undefined>;

const projectSelection = (projectPath: string): ProjectSelection => ({
  label: path.basename(projectPath),
  description: projectPath,
  path: projectPath
});

/** Asks the engine once per project: the name is validated on every keystroke. */
const cachedProjectDirectories = (): ProjectDirectories => {
  const directoriesByProject = new Map<string, Promise<string[]>>();
  return projectPath => {
    const directories = directoriesByProject.get(projectPath) ?? projectDirectoriesWithRequired(projectPath);
    directoriesByProject.set(projectPath, directories);
    return directories;
  };
};

const findExistingRule = async (projectDirectories: string[], name: string) => {
  for (const directory of projectDirectories) {
    const pattern = new RelativePattern(Uri.file(directory), `**/${name}${DMN_EXTENSION}`);
    const [existing] = await workspace.findFiles(pattern, '**/{target,node_modules}/**', 1);
    if (existing) {
      return existing;
    }
  }
  return undefined;
};

const nameValidator =
  (state: NewDmnRuleState, projectDirectories: ProjectDirectories): NameValidator =>
  async typedName => {
    const name = dmnRuleName(typedName);
    if (!isValidDmnRuleName(name)) {
      return l10n.t(
        'Only letters, digits, "-", "_" and "." are allowed -- Must start with a letter or digit -- No spaces -- Cannot be empty'
      );
    }
    const existing = state.project ? await findExistingRule(await projectDirectories(state.project.path), name) : undefined;
    if (existing) {
      return l10n.t(
        'A DMN rule with this name already exists: {0}. Choose another name, the Business Rule Task sees only one of them.',
        workspace.asRelativePath(existing)
      );
    }
    return undefined;
  };

const projectStep =
  (selectionContext: AddCommandSelectionContext): InputStep<NewDmnRuleState> =>
  async (input, state) => {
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

const nameStep =
  (validateName: NameValidator): InputStep<NewDmnRuleState> =>
  async (input, state) => {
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
      onBack: (typedName: string) => {
        state.name = typedName;
      }
    });
  };

/** @returns the chosen project and name, undefined if the user cancelled */
const askForDmnRule = async (selectionContext: AddCommandSelectionContext, projectDirectories: ProjectDirectories) => {
  const selectedProjectPath = selectionContext.projectPathSelection;
  const state: NewDmnRuleState = {
    dialogTitle: l10n.t('Add New DMN Rule'),
    currentStep: 1,
    totalSteps: 0,
    projectFromSelection: selectedProjectPath ? projectSelection(selectedProjectPath) : undefined
  };
  const steps = [projectStep(selectionContext), nameStep(nameValidator(state, projectDirectories))];
  state.totalSteps = steps.length;
  try {
    await new MultiStepInput<NewDmnRuleState>().stepThrough(steps, state);
  } catch (error) {
    if (error instanceof MultiStepCancelledError) {
      if (error.message.trim()) {
        logErrorMessage(error.message);
      }
      return undefined;
    }
    throw error;
  }
  if (state.project === undefined || state.name === undefined) {
    throw new MultiStepInvalidStateError(
      'DMN rule creation failed due to corrupted input state. name or project selection is undefined. Current input state: ' +
        JSON.stringify(state)
    );
  }
  return { projectPath: state.project.path, name: dmnRuleName(state.name) };
};

const createDmnRuleFile = async (projectPath: string, name: string) => {
  const dmnFolder = Uri.joinPath(Uri.file(projectPath), DMN_FOLDER);
  const dmnFile = Uri.joinPath(dmnFolder, `${name}${DMN_EXTENSION}`);
  await workspace.fs.createDirectory(dmnFolder);
  await workspace.fs.writeFile(dmnFile, new TextEncoder().encode(dmnRuleTemplate(name)));
  return dmnFile;
};

export const addNewDmnRule = async (context: ExtensionContext, selectionContext: AddCommandSelectionContext) => {
  const projectDirectories = cachedProjectDirectories();
  const rule = await askForDmnRule(selectionContext, projectDirectories);
  if (!rule) {
    return;
  }
  const uri = await createDmnRuleFile(rule.projectPath, rule.name);
  openDmnRulePanel(context, { model: rule.name, uri, projectDirectories: await projectDirectories(rule.projectPath) });
};
