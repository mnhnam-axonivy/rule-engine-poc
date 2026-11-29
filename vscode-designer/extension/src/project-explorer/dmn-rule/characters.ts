/**
 * Checks of a single character, and the words of a text. New DMN Rule reads names, types and Java sources with
 * these instead of regular expressions.
 */

export const isAsciiLetter = (character: string) => (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z');

export const isAsciiDigit = (character: string) => character >= '0' && character <= '9';

export const isAsciiLetterOrDigit = (character: string) => isAsciiLetter(character) || isAsciiDigit(character);

/**
 * A letter of any language, e.g. a, ü or 金. JavaScript knows the letters of all languages only as a Unicode
 * property of a regular expression, so this one stays.
 */
export const isLetter = (character: string) => /\p{L}/u.test(character);

/** A decimal digit of any language, see isLetter. */
export const isDigit = (character: string) => /\p{Nd}/u.test(character);

export const isWhitespace = (character: string) => character.trim() === '';

/** @returns the words of the text, which whitespace separates: "a  b\n c" gives a, b and c */
export const wordsOf = (text: string) => {
  const words: string[] = [];
  let word = '';
  for (const character of text) {
    if (!isWhitespace(character)) {
      word += character;
    } else if (word) {
      words.push(word);
      word = '';
    }
  }
  if (word) {
    words.push(word);
  }
  return words;
};
