import { isAsciiLetterOrDigit } from './characters';
import { generateDmn } from './dmn-generator';

export const DMN_FOLDER = 'dmn';
export const DMN_EXTENSION = '.dmn';

const isNameCharacter = (character: string) =>
  isAsciiLetterOrDigit(character) || character === '.' || character === '_' || character === '-';

export const dmnRuleName = (typed: string) => {
  const name = typed.trim();
  return name.toLowerCase().endsWith(DMN_EXTENSION) ? name.slice(0, -DMN_EXTENSION.length) : name;
};

export const isValidDmnRuleName = (name: string) => {
  const characters = [...name];
  const [first] = characters;
  return first !== undefined && isAsciiLetterOrDigit(first) && characters.every(isNameCharacter);
};

export const dmnRuleTemplate = (model: string) =>
  generateDmn({
    modelName: model,
    inputs: [{ name: 'input', type: 'string' }],
    outputs: [{ name: 'output', type: 'string' }],
    description: 'Rename the input and the output, add your rules, then map them to process data in the Business Rule Task.'
  });
