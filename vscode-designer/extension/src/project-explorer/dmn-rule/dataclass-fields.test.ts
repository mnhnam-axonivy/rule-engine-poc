import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { type DataClass, displayType, DmnTypeMapper, enumConstants, parseDataClass, readDataClasses, ruleFields } from './dataclass-fields';
import { DmnTypes } from './dmn-generator';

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

test.describe('parseDataClass', () => {
  test('a field without a type is a String', () => {
    const json = JSON.stringify({
      simpleName: 'Member',
      namespace: 'com.acme',
      fields: [{ name: 'name' }, { name: 'amount', type: 'Number' }]
    });
    expect(parseDataClass(json, '/work/demo')).toEqual({
      qualifiedName: 'com.acme.Member',
      simpleName: 'Member',
      namespace: 'com.acme',
      project: 'demo',
      projectDir: '/work/demo',
      fields: [
        { name: 'name', type: 'String' },
        { name: 'amount', type: 'Number' }
      ]
    });
  });

  test('a file without a simple name is no data class', () => {
    expect(parseDataClass('{"fields": []}', '/work/demo')).toBeUndefined();
  });
});

test.describe('ruleFields', () => {
  test('every field of every data class, with its declared type without packages', () => {
    expect(ruleFields([address])).toEqual([
      { id: 'demo:com.acme.Address.city', name: 'city', dataClass: 'Address', namespace: 'com.acme', project: 'demo', type: 'String' }
    ]);
    expect(displayType('List<com.acme.Address>')).toBe('List<Address>');
    expect(displayType('java.lang.Integer')).toBe('Integer');
  });
});

test.describe('enumConstants', () => {
  test('the constants of an enum, also with arguments, annotations, comments and a body', () => {
    const source = `package com.acme;
      /** the segments */
      public enum Segment {
        @Deprecated GOLD("g"), // the best
        SILVER("s") { @Override public String toString() { return "silver"; } },
        /* the rest */ STANDARD;
        private final String code;
        Segment(String code) { this.code = code; }
        Segment() { this(""); }
      }`;
    expect(enumConstants(source, 'Segment')).toEqual(['GOLD', 'SILVER', 'STANDARD']);
  });

  test('a class is no enum', () => {
    expect(enumConstants('public class Segment { }', 'Segment')).toBeUndefined();
  });

  test('string and char literals are no code: neither a // nor a bracket nor a comma in them ends a constant', () => {
    const urls = 'public enum Tier { GOLD("http://gold.example"), SILVER("http://silver.example"), STANDARD("none"); }';
    expect(enumConstants(urls, 'Tier')).toEqual(['GOLD', 'SILVER', 'STANDARD']);
    const brackets = `public enum Token { OPEN("("), CLOSE(")"), COMMA(','), QUOTE("\\"),"), NONE }`;
    expect(enumConstants(brackets, 'Token')).toEqual(['OPEN', 'CLOSE', 'COMMA', 'QUOTE', 'NONE']);
    const textBlock = 'public enum Doc { A("""\n  /* not a comment ) } \n  """), B }';
    expect(enumConstants(textBlock, 'Doc')).toEqual(['A', 'B']);
  });

  test('an enum without constants is no enum: it has no value to allow', () => {
    expect(enumConstants('public enum Nothing { ; static int count() { return 0; } }', 'Nothing')).toBeUndefined();
    expect(enumConstants('public enum Nothing { }', 'Nothing')).toBeUndefined();
  });
});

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
    expect(types.toDmnType('List<String>')).toEqual({ kind: 'collection', element: DmnTypes.STRING });
    expect(types.toDmnType('java.util.List<java.lang.Integer>')).toEqual({ kind: 'collection', element: DmnTypes.NUMBER });
    expect(types.toDmnType('File')).toEqual(DmnTypes.ANY);
    expect(types.toDmnType('java.lang.Object')).toEqual(DmnTypes.ANY);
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

test.describe('readDataClasses', () => {
  test('a data class that cannot be read is reported, a project without data classes is not', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmn-rule-'));
    try {
      fs.mkdirSync(path.join(dir, 'dataclass'));
      fs.writeFileSync(path.join(dir, 'dataclass', 'Broken.d.json'), '{ not json');
      fs.writeFileSync(path.join(dir, 'dataclass', 'Member.d.json'), JSON.stringify({ simpleName: 'Member', fields: [{ name: 'name' }] }));
      const problems: string[] = [];
      const dataClasses = await readDataClasses([dir, path.join(dir, 'missing')], message => problems.push(message));
      expect(dataClasses.map(found => found.simpleName)).toEqual(['Member']);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain('Broken.d.json');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
