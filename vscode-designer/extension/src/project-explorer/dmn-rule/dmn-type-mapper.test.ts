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
const mapper = () =>
  new DmnTypeMapper([customer, address, otherCustomer], qualifiedName =>
    qualifiedName === 'com.acme.Segment' ? ['GOLD', 'SILVER'] : undefined
  );

test.describe('DmnTypeMapper', () => {
  test('the types of the Ivy scripting language and of Java', () => {
    const types = mapper();
    expect(types.toDmnType('String')).toEqual(DmnTypes.STRING);
    expect(types.toDmnType('Number')).toEqual(DmnTypes.NUMBER);
    expect(types.toDmnType('java.lang.Integer')).toEqual(DmnTypes.NUMBER);
    expect(types.toDmnType('java.lang.Boolean')).toEqual(DmnTypes.BOOLEAN);
    expect(types.toDmnType('Date')).toEqual(DmnTypes.DATE);
    expect(types.toDmnType('DateTime')).toEqual(DmnTypes.DATE_TIME);
    expect(types.toDmnType('java.util.Date')).toEqual(DmnTypes.DATE_TIME);
    expect(types.toDmnType('Time')).toEqual(DmnTypes.TIME);
    expect(types.toDmnType('Duration')).toEqual(DmnTypes.DAYS_TIME_DURATION);
    expect(types.toDmnType('File')).toEqual(DmnTypes.ANY);
    expect(types.toDmnType('java.lang.Object')).toEqual(DmnTypes.ANY);
  });

  test('a list, a set and an array are a collection of their element', () => {
    const types = mapper();
    expect(types.toDmnType('List<String>')).toEqual({ kind: 'collection', element: DmnTypes.STRING });
    expect(types.toDmnType('java.util.List<java.lang.Integer>')).toEqual({ kind: 'collection', element: DmnTypes.NUMBER });
    expect(types.toDmnType('java.util.Set<Number>')).toEqual({ kind: 'collection', element: DmnTypes.NUMBER });
    expect(types.toDmnType('String[]')).toEqual({ kind: 'collection', element: DmnTypes.STRING });
    expect(types.toDmnType('List')).toEqual({ kind: 'collection', element: DmnTypes.ANY });
    expect(types.toDmnType('byte[]')).toEqual(DmnTypes.ANY);
  });

  test('any other type with a type argument is the type without it', () => {
    const types = mapper();
    expect(types.toDmnType('java.util.Map<String, Number>')).toEqual(DmnTypes.ANY);
    expect(types.toDmnType('com.acme.Address<String>')).toMatchObject({ kind: 'structure', name: 'tAddress' });
  });

  test('an enum is the list of its constants', () => {
    expect(mapper().toDmnType('com.acme.Segment')).toEqual({ kind: 'enumeration', name: 'tSegment', values: ['GOLD', 'SILVER'] });
  });

  test('a data class is a structure of its fields; a recursive field ends as Any', () => {
    expect(mapper().toDmnType('com.acme.Customer')).toEqual({
      kind: 'structure',
      name: 'tCustomer',
      fields: [
        { name: 'name', type: DmnTypes.STRING },
        { name: 'segment', type: { kind: 'enumeration', name: 'tSegment', values: ['GOLD', 'SILVER'] } },
        { name: 'address', type: { kind: 'structure', name: 'tAddress', fields: [{ name: 'city', type: DmnTypes.STRING }] } },
        { name: 'friend', type: DmnTypes.ANY }
      ]
    });
  });

  test('an enum is looked up once, also the answer "no enum", however often it is used', () => {
    const asked: string[] = [];
    const tier = dataClass('com.acme.Tier', [
      ['segment', 'com.acme.Segment'],
      ['file', 'java.io.File']
    ]);
    const shop = dataClass('com.acme.Shop', [
      ['gold', 'com.acme.Tier'],
      ['silver', 'com.acme.Tier'],
      ['bronze', 'com.acme.Tier']
    ]);
    const types = new DmnTypeMapper([shop, tier], qualifiedName => {
      asked.push(qualifiedName);
      return qualifiedName === 'com.acme.Segment' ? ['GOLD'] : undefined;
    });
    types.toDmnType('com.acme.Shop');
    types.toDmnType('List<com.acme.Shop>');
    expect(asked).toEqual(['com.acme.Segment', 'java.io.File']);
  });

  test('a structure that no path cut is built once', () => {
    const types = mapper();
    expect(types.toDmnType('com.acme.Address')).toBe(types.toDmnType('com.acme.Address'));
  });

  test('forProjects reads the enums the chosen types can reach, and only those', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmn-rule-'));
    try {
      const write = (file: string, content: string) => {
        fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        fs.writeFileSync(path.join(dir, file), content);
      };
      write('src/com/acme/Segment.java', 'package com.acme; public enum Segment { GOLD, SILVER }');
      write('src/com/acme/Unused.java', 'package com.acme; public enum Unused { A }');
      const types = await DmnTypeMapper.forProjects([customer, address], [dir], ['com.acme.Customer']);
      expect(types.toDmnType('com.acme.Segment')).toEqual({ kind: 'enumeration', name: 'tSegment', values: ['GOLD', 'SILVER'] });
      expect(types.toDmnType('com.acme.Unused')).toEqual(DmnTypes.ANY);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('two data classes with the same simple name stay apart', () => {
    const types = mapper();
    expect(types.toDmnType('com.acme.Customer')).toMatchObject({ name: 'tCustomer' });
    expect(types.toDmnType('com.other.Customer')).toMatchObject({ name: 'tCustomer2' });
    expect(types.toDmnType('com.acme.Customer')).toMatchObject({ name: 'tCustomer' });
  });
});
