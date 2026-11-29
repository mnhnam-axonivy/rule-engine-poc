import { expect, test } from 'vitest';
import { dmnTypeOf } from './dmn-type';

test('dmnTypeOf: a text, a number and a truth value, with or without the package of Java', () => {
  expect(['String', 'java.lang.String'].map(dmnTypeOf)).toEqual(['string', 'string']);
  expect(['Boolean', 'java.lang.Boolean', 'boolean'].map(dmnTypeOf)).toEqual(['boolean', 'boolean', 'boolean']);
  const numbers = ['Number', 'java.lang.Integer', 'Long', 'Double', 'java.lang.Float', 'java.math.BigDecimal', 'int', 'double'];
  expect(numbers.map(dmnTypeOf)).toEqual(numbers.map(() => 'number'));
});

test('dmnTypeOf: every other type is not supported', () => {
  const others = ['Date', 'DateTime', 'Time', 'Duration', 'java.util.Date', 'com.acme.Segment', 'com.acme.Address', 'List<String>'];
  expect(others.map(dmnTypeOf)).toEqual(others.map(() => undefined));
  expect(dmnTypeOf('com.acme.Number')).toBeUndefined();
});
