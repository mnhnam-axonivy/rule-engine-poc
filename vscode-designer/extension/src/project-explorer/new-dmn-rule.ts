import path from 'path';
import { IvyBrowserViewProvider } from '../views/browser/ivy-browser-view-provider';
import { type AddCommandSelectionContext } from './ivy-project-explorer';

/**
 * The dialog for a new DMN rule: the process start NewDmnRule/newDmnRule.ivp of the project rule-engine-editor of the
 * rule engine, served by the engine of the Designer. It asks for the name and the fields of the rule and writes its
 * .dmn file into the project.
 */
const NEW_DMN_RULE_START = 'pro/rule-engine-editor/19AD5F5ADD0C0001/newDmnRule.ivp';

/** Opens the dialog for a new DMN rule in the browser, with the project of the menu it was chosen in. */
export const addNewDmnRule = async (selectionContext: AddCommandSelectionContext) => {
  const browser = IvyBrowserViewProvider.instance;
  const project = selectionContext.projectPathSelection ? path.basename(selectionContext.projectPathSelection) : '';
  await browser.openEngineRelativeUrl(`${browser.devContextPath}/${NEW_DMN_RULE_START}?project=${encodeURIComponent(project)}`);
};
