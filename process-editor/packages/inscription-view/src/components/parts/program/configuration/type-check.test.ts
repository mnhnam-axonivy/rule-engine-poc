import type { VariableInfo } from '@axonivy/process-editor-inscription-protocol';
import { describe, expect, test } from 'vitest';
import { fieldType, typeMismatch } from './type-check';

const variable = (attribute: string, type: string) => ({ attribute, type, simpleType: type, description: '' });

const info: VariableInfo = {
  variables: [variable('in', 'demo.Data')],
  types: {
    'demo.Data': [variable('invoice', 'demo.Invoice'), variable('total', 'java.lang.Number')],
    'demo.Invoice': [variable('tier', 'java.lang.String'), variable('due', 'java.util.Date'), variable('segment', 'demo.Segment')]
  }
};

describe('type check', () => {
  test('the type of a field path of the process data', () => {
    expect(fieldType('in.invoice.tier', info)).toBe('java.lang.String');
    expect(fieldType(' in.total ', info)).toBe('java.lang.Number');
    expect(fieldType('in.invoice.missing', info)).toBeUndefined();
    expect(fieldType('in.total + 1', info)).toBeUndefined();
    expect(fieldType('out.total', info)).toBeUndefined();
  });

  test('process data of another kind is a mismatch', () => {
    expect(typeMismatch('in.invoice.tier', 'java.lang.Number', info)).toEqual({
      field: 'in.invoice.tier',
      found: 'String',
      required: 'Number'
    });
    expect(typeMismatch('in.total', 'java.lang.Number', info)).toBeUndefined();
  });

  test('calculations and kinds without a rule are not judged', () => {
    expect(typeMismatch('in.total * 2', 'java.lang.String', info)).toBeUndefined();
    expect(typeMismatch('in.invoice.segment', 'java.lang.String', info)).toBeUndefined();
    expect(typeMismatch('in.invoice.due', 'ch.ivyteam.ivy.scripting.objects.DateTime', info)).toBeUndefined();
    expect(typeMismatch('in.invoice.tier', '', info)).toBeUndefined();
  });
});
