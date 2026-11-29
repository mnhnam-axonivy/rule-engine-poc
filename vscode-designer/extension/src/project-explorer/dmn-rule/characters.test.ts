import { expect, test } from 'vitest';
import { isAsciiDigit, isAsciiLetter, isAsciiLetterOrDigit, isDigit, isLetter, wordsOf } from './characters';

test('letters and digits: of ASCII only, or of any language', () => {
  expect(['a', 'Z'].every(isAsciiLetter)).toBe(true);
  expect(['ü', '金', '5', '_'].some(isAsciiLetter)).toBe(false);
  expect(isAsciiDigit('7')).toBe(true);
  expect(isAsciiLetterOrDigit('-')).toBe(false);

  expect(['a', 'ü', '金'].every(isLetter)).toBe(true);
  expect(['5', '_', ' '].some(isLetter)).toBe(false);
  expect(['5', '٣'].every(isDigit)).toBe(true);
});

test('the words of a text are what its whitespace separates', () => {
  expect(wordsOf('  gold \n\tcustomer ')).toEqual(['gold', 'customer']);
  expect(wordsOf(' \n ')).toEqual([]);
});
