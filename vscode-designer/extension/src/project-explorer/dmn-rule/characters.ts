export const isAsciiLetter = (character: string) => (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z');

export const isAsciiDigit = (character: string) => character >= '0' && character <= '9';

export const isAsciiLetterOrDigit = (character: string) => isAsciiLetter(character) || isAsciiDigit(character);

// JavaScript knows the letters and digits of all languages only as Unicode properties of a regular expression
export const isLetter = (character: string) => /\p{L}/u.test(character);

export const isDigit = (character: string) => /\p{Nd}/u.test(character);
