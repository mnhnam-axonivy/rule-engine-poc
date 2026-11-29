import type { Group, Widget } from '@axonivy/process-editor-inscription-protocol';
import { describe, expect, test } from 'vitest';
import { conditionOf, isChoiceScript, shownGroups } from './conditional-widgets';

const script = (configKey: string): Widget => ({
  configKey,
  label: configKey,
  help: '',
  multiline: false,
  requiredType: '',
  widgetType: 'SCRIPT'
});
const select: Widget = { configKey: 'decision', label: 'Decision', help: '', items: [], multiline: false, widgetType: 'MULTI_SELECT' };
const help: Widget = { text: 'help', multiline: false, widgetType: 'LABEL' };

const groups: Group[] = [
  { name: 'Decision', widgets: [select] },
  { name: 'Input', widgets: [help, script('decision[m#a].input.amount'), script('decision[m#b].input.tier')] },
  { name: 'Output', widgets: [help, script('decision[m#a].output.discount')] },
  { name: 'Other', widgets: [script('note')] }
];

const shown = (decision?: string) => shownGroups(groups, decision === undefined ? {} : { decision });
const keysOf = (group?: Group) => group?.widgets.map(widget => ('configKey' in widget ? widget.configKey : 'label'));

describe('conditional widgets', () => {
  test('a key names its multi-select, its choice and its name', () => {
    expect(conditionOf(script('decision[invoice-discount#discount].output.discountPercent'))).toEqual({
      selectKey: 'decision',
      value: 'invoice-discount#discount',
      name: 'output.discountPercent'
    });
    expect(conditionOf(script('decision[m[1].x#d].input.a'))).toEqual({ selectKey: 'decision', value: 'm[1].x#d', name: 'input.a' });
    expect(conditionOf(script('note'))).toBeUndefined();
    expect(conditionOf(script('[m].input.a'))).toBeUndefined();
    expect(conditionOf(script('decision[m].'))).toBeUndefined();
    expect(conditionOf(help)).toBeUndefined();
  });

  test('only the widgets of the first chosen value are shown', () => {
    expect(keysOf(shown('m#a, m#b')[1])).toEqual(['label', 'decision[m#a].input.amount']);
    expect(keysOf(shown('m#b')[1])).toEqual(['label', 'decision[m#b].input.tier']);
    expect(keysOf(shown('m#a')[3])).toEqual(['note']);
  });

  test('a group of choices without a shown widget disappears with its help', () => {
    expect(shown('m#a').map(group => group.name)).toEqual(['Decision', 'Input', 'Output', 'Other']);
    expect(shown('m#b').map(group => group.name)).toEqual(['Decision', 'Input', 'Other']);
    expect(shown().map(group => group.name)).toEqual(['Decision', 'Other']);
    expect(shown('m#a').map(group => group.conditional)).toEqual([false, true, true, false]);
  });

  test('the script fields of a choice go into the mapping table, other widgets stay', () => {
    expect(isChoiceScript(script('decision[m#a].input.amount'))).toBe(true);
    expect(isChoiceScript(script('note'))).toBe(false);
    expect(isChoiceScript(help)).toBe(false);
    expect(isChoiceScript(select)).toBe(false);
  });
});
