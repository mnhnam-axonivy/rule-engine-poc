import { expect, test } from 'vitest';
import { isAsciiDigit, isAsciiLetter, isAsciiLetterOrDigit, isDigit, isLetter, isWhitespace, wordsOf } from './characters';

test.describe('characters', () => {
  test('letters and digits of ASCII', () => {
    expect(['a', 'z', 'A', 'Z'].every(isAsciiLetter)).toBe(true);
    expect(['0', '9'].every(isAsciiDigit)).toBe(true);
    expect(['a', 'Z', '5'].every(isAsciiLetterOrDigit)).toBe(true);
    expect(['ü', '金', '_', '-', ' ', '5', ''].some(isAsciiLetter)).toBe(false);
    expect(['a', '٣', '_', ''].some(isAsciiDigit)).toBe(false);
  });

  test('letters and digits of any language', () => {
    expect(['a', 'Z', 'ü', 'ß', '金', 'я'].every(isLetter)).toBe(true);
    expect(['5', '٣'].every(isDigit)).toBe(true);
    expect(['5', '_', '$', ' ', '-'].some(isLetter)).toBe(false);
    expect(['a', '_', '½'].some(isDigit)).toBe(false);
  });

  test('whitespace', () => {
    expect([' ', '\t', '\n', '\r'].every(isWhitespace)).toBe(true);
    expect(['a', '_', '.'].some(isWhitespace)).toBe(false);
  });
});

test.describe('wordsOf', () => {
  test('the words between whitespace of any kind and length', () => {
    expect(wordsOf('a  b\n\tc')).toEqual(['a', 'b', 'c']);
    expect(wordsOf('  gold customer ')).toEqual(['gold', 'customer']);
  });

  test('a text without a word has none', () => {
    expect(wordsOf('')).toEqual([]);
    expect(wordsOf(' \n ')).toEqual([]);
  });
});
