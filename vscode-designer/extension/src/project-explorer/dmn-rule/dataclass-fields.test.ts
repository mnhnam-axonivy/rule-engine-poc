import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { type DataClass, parseDataClass, readDataClasses, ruleFields, typeNames } from './dataclass-fields';

test('parseDataClass: a field without a type is a String, a file without a simple name is no data class', () => {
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
  expect(parseDataClass('{"fields": []}', '/work/demo')).toBeUndefined();
});

test('ruleFields: every field of every data class, with its id and its declared type without packages', () => {
  const address: DataClass = {
    qualifiedName: 'com.acme.Address',
    simpleName: 'Address',
    namespace: 'com.acme',
    project: 'demo',
    projectDir: '/work/demo',
    fields: [
      { name: 'city', type: 'String' },
      { name: 'neighbours', type: 'java.util.List<com.acme.Address>' }
    ]
  };
  const field = { dataClass: 'Address', namespace: 'com.acme', project: 'demo' };
  expect(ruleFields([address])).toEqual([
    { ...field, id: 'demo:com.acme.Address.city', name: 'city', type: 'String' },
    { ...field, id: 'demo:com.acme.Address.neighbours', name: 'neighbours', type: 'List<Address>' }
  ]);
  expect(typeNames('java.util.List<com.acme.Address>')).toEqual(['java.util.List', 'com.acme.Address']);
});

test('readDataClasses: a data class that cannot be read is reported, a project without data classes is not', async () => {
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
