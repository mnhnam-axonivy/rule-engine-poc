import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { type DataClass, displayType, fieldId, parseDataClass, readDataClasses, ruleFields, typeNames } from './dataclass-fields';

const address: DataClass = {
  qualifiedName: 'com.acme.Address',
  simpleName: 'Address',
  namespace: 'com.acme',
  project: 'demo',
  projectDir: '/work/demo',
  fields: [{ name: 'city', type: 'String' }]
};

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
  });

  test('the id of a field names its project, its data class and the field', () => {
    expect(fieldId(address, { name: 'city', type: 'String' })).toBe('demo:com.acme.Address.city');
  });
});

test.describe('declared types', () => {
  test('are shown without packages', () => {
    expect(displayType('List<com.acme.Address>')).toBe('List<Address>');
    expect(displayType('java.lang.Integer')).toBe('Integer');
    expect(displayType('java.util.Map<java.lang.String, com.acme.Address>')).toBe('Map<String, Address>');
    expect(displayType('com.acme.Address[]')).toBe('Address[]');
    expect(displayType('String')).toBe('String');
  });

  test('refer to the types they name', () => {
    expect(typeNames('List<com.acme.Address>')).toEqual(['List', 'com.acme.Address']);
    expect(typeNames('java.util.Map<String, com.acme.Outer$Inner>')).toEqual(['java.util.Map', 'String', 'com.acme.Outer$Inner']);
    expect(typeNames('com.acme.Address[]')).toEqual(['com.acme.Address']);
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
