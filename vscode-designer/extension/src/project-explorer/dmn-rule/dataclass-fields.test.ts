import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { type DataClass, parseDataClass, readDataClasses, ruleFields } from './dataclass-fields';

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

test('ruleFields: every field with its id and its type without packages; only a text, a number and a truth value are supported', () => {
  const order: DataClass = {
    qualifiedName: 'com.acme.Order',
    simpleName: 'Order',
    namespace: 'com.acme',
    project: 'demo',
    projectDir: '/work/demo',
    fields: [
      { name: 'customer', type: 'String' },
      { name: 'amount', type: 'java.math.BigDecimal' },
      { name: 'express', type: 'Boolean' },
      { name: 'orderDate', type: 'Date' },
      { name: 'lines', type: 'java.util.List<com.acme.Line>' }
    ]
  };
  const field = { dataClass: 'Order', namespace: 'com.acme', project: 'demo' };
  expect(ruleFields([order])).toEqual([
    { ...field, id: 'demo:com.acme.Order.customer', name: 'customer', type: 'String', supported: true },
    { ...field, id: 'demo:com.acme.Order.amount', name: 'amount', type: 'BigDecimal', supported: true },
    { ...field, id: 'demo:com.acme.Order.express', name: 'express', type: 'Boolean', supported: true },
    { ...field, id: 'demo:com.acme.Order.orderDate', name: 'orderDate', type: 'Date', supported: false },
    { ...field, id: 'demo:com.acme.Order.lines', name: 'lines', type: 'List<Line>', supported: false }
  ]);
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
