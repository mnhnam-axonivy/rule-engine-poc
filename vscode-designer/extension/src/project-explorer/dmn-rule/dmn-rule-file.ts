import { isAsciiLetterOrDigit } from './characters';
import { DmnTypes, generateDmn } from './dmn-generator';

export const DMN_FOLDER = 'dmn';
export const DMN_EXTENSION = '.dmn';

const isNameCharacter = (character: string) =>
  isAsciiLetterOrDigit(character) || character === '.' || character === '_' || character === '-';

/** The name of the model is the name of its file, as the Business Rule Task of the rule engine finds it. */
export const dmnRuleName = (typed: string) => {
  const name = typed.trim();
  return name.toLowerCase().endsWith(DMN_EXTENSION) ? name.slice(0, -DMN_EXTENSION.length) : name;
};

/** Letters, digits, ".", "_" and "-", the first of them a letter or a digit. */
export const isValidDmnRuleName = (name: string) => {
  const characters = [...name];
  const [first] = characters;
  return first !== undefined && isAsciiLetterOrDigit(first) && characters.every(isNameCharacter);
};

/** A decision table with one input, one output and a placeholder rule, until fields are chosen for it. */
export const dmnRuleTemplate = (model: string) =>
  generateDmn({
    modelName: model,
    inputs: [{ name: 'input', type: DmnTypes.STRING }],
    outputs: [{ name: 'output', type: DmnTypes.STRING }],
    description: 'Rename the input and the output, add your rules, then map them to process data in the Business Rule Task.'
  });
