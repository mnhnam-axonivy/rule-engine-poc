import { expect, test } from 'vitest';
import { dmnRuleName, dmnRuleTemplate, isValidDmnRuleName } from './dmn-rule-file';

test('dmnRuleName: the typed name without spaces around it and without the extension of the file', () => {
  expect(dmnRuleName('  member-discount ')).toBe('member-discount');
  expect(dmnRuleName('member-discount.DMN')).toBe('member-discount');
});

test('isValidDmnRuleName: letters, digits, "-", "_" and ".", the first of them a letter or a digit', () => {
  expect(['member-discount', 'invoice_approval.v2', '2026-pricing'].every(isValidDmnRuleName)).toBe(true);
  expect(['-discount', '_discount', 'member discount', 'rabatt/kunde', 'räbatt', ''].some(isValidDmnRuleName)).toBe(false);
});

test('dmnRuleTemplate: a model named like the rule, with one input, one output and a placeholder rule', () => {
  const dmn = dmnRuleTemplate('pricing.v2');
  expect(dmn.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<definitions ')).toBe(true);
  expect(dmn, 'a dot is no character of an XML id').toContain('id="_definitions_pricing_v2" name="pricing.v2"');
  expect(dmn).toContain('<inputData id="_input_input" name="input">');
  expect(dmn).toContain('<decision id="_decision_output" name="output">');
  expect(dmn.split('<rule ')).toHaveLength(2);
});
