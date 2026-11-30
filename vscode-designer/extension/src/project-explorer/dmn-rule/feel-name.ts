import { isDigit, isLetter } from './characters';

const FEEL_KEYWORDS = new Set([
  'and',
  'between',
  'else',
  'every',
  'external',
  'false',
  'for',
  'function',
  'if',
  'in',
  'instance',
  'not',
  'null',
  'of',
  'or',
  'return',
  'satisfies',
  'some',
  'then',
  'true'
]);

const feelNameStart = (character: string) => {
  if (isLetter(character) || character === '_') {
    return character;
  }
  return isDigit(character) ? `_${character}` : '_';
};

const feelNamePart = (character: string) => (isLetter(character) || isDigit(character) || character === '_' ? character : '_');

/** @returns a name that FEEL reads as one name: other characters become "_", a keyword gets a "_" at the end */
export const toFeelName = (fieldName: string) => {
  if (!fieldName.trim()) {
    return '_';
  }
  const [first = '', ...others] = [...fieldName];
  const name = feelNameStart(first) + others.map(feelNamePart).join('');
  return FEEL_KEYWORDS.has(name) ? `${name}_` : name;
};
