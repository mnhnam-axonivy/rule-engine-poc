/** Checks of a single character. New DMN Rule reads and writes names with these instead of regular expressions. */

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
