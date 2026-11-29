import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { type DataClass } from './dataclass-fields';
import { DmnTypes } from './dmn-generator';
import { DmnTypeMapper } from './dmn-type-mapper';

const dataClass = (qualifiedName: string, fields: Array<[string, string]>): DataClass => ({
  qualifiedName,
  simpleName: qualifiedName.substring(qualifiedName.lastIndexOf('.') + 1),
  namespace: qualifiedName.substring(0, qualifiedName.lastIndexOf('.')),
  project: 'demo',
  projectDir: '/work/demo',
  fields: fields.map(([name, type]) => ({ name, type }))
});

const customer = dataClass('com.acme.Customer', [
  ['name', 'String'],
  ['segment', 'com.acme.Segment'],
  ['address', 'com.acme.Address'],
  ['friend', 'com.acme.Customer']
]);
const address = dataClass('com.acme.Address', [['city', 'String']]);
const otherCustomer = dataClass('com.other.Customer', [['id', 'Number']]);
const segment = { kind: 'enumeration', name: 'tSegment', values: ['GOLD', 'SILVER'] };

/** A mapper of these data classes that notes which types it asks for as an enum. */
const mapper = (asked: string[] = []) =>
  new DmnTypeMapper([customer, address, otherCustomer], qualifiedName => {
    asked.push(qualifiedName);
    return qualifiedName === 'com.acme.Segment' ? segment.values : undefined;
  });

test('the types of the Ivy scripting language and of Java, alone and in a collection', () => {
  const types = mapper();
  expect(types.toDmnType('String')).toEqual(DmnTypes.STRING);
  expect(types.toDmnType('java.lang.Integer')).toEqual(DmnTypes.NUMBER);
  expect(types.toDmnType('java.lang.Boolean')).toEqual(DmnTypes.BOOLEAN);
  expect(types.toDmnType('Date')).toEqual(DmnTypes.DATE);
  expect(types.toDmnType('java.util.Date')).toEqual(DmnTypes.DATE_TIME);
  expect(types.toDmnType('Time')).toEqual(DmnTypes.TIME);
  expect(types.toDmnType('Duration')).toEqual(DmnTypes.DAYS_TIME_DURATION);
  expect(types.toDmnType('java.io.File')).toEqual(DmnTypes.ANY);

  expect(types.toDmnType('java.util.List<java.lang.Integer>')).toEqual({ kind: 'collection', element: DmnTypes.NUMBER });
  expect(types.toDmnType('String[]')).toEqual({ kind: 'collection', element: DmnTypes.STRING });
  expect(types.toDmnType('java.util.Map<String, Number>'), 'the type argument of anything else is left out').toEqual(DmnTypes.ANY);
});

test('a data class is a structure of its fields, an enum the list of its constants; a recursive field ends as Any', () => {
  expect(mapper().toDmnType('com.acme.Customer')).toEqual({
    kind: 'structure',
    name: 'tCustomer',
    fields: [
      { name: 'name', type: DmnTypes.STRING },
      { name: 'segment', type: segment },
      { name: 'address', type: { kind: 'structure', name: 'tAddress', fields: [{ name: 'city', type: DmnTypes.STRING }] } },
      { name: 'friend', type: DmnTypes.ANY }
    ]
  });
});

test('an enum is looked up once and a complete structure is built once, however often they are used', () => {
  const asked: string[] = [];
  const types = mapper(asked);
  types.toDmnType('com.acme.Customer');
  types.toDmnType('List<com.acme.Customer>');
  types.toDmnType('java.io.File');
  types.toDmnType('java.io.File');
  expect(asked).toEqual(['com.acme.Segment', 'java.io.File']);
  expect(types.toDmnType('com.acme.Address')).toBe(types.toDmnType('com.acme.Address'));
});

test('two data classes with the same simple name stay apart', () => {
  const types = mapper();
  expect(types.toDmnType('com.acme.Customer')).toMatchObject({ name: 'tCustomer' });
  expect(types.toDmnType('com.other.Customer')).toMatchObject({ name: 'tCustomer2' });
  expect(types.toDmnType('com.acme.Customer')).toMatchObject({ name: 'tCustomer' });
});

test('forProjects reads the enums the chosen types can reach, and only those', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmn-rule-'));
  try {
    const sourceDir = path.join(dir, 'src', 'com', 'acme');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(path.join(sourceDir, 'Segment.java'), 'package com.acme; public enum Segment { GOLD, SILVER }');
    fs.writeFileSync(path.join(sourceDir, 'Unused.java'), 'package com.acme; public enum Unused { A }');
    const types = await DmnTypeMapper.forProjects([customer, address], [dir], ['com.acme.Customer']);
    expect(types.toDmnType('com.acme.Segment')).toEqual(segment);
    expect(types.toDmnType('com.acme.Unused')).toEqual(DmnTypes.ANY);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
