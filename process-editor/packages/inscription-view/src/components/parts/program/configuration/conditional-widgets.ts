import type { ConfigurationData, Group, Widget } from '@axonivy/process-editor-inscription-protocol';
import { IvyIcons } from '@axonivy/ui-icons';

export type WidgetCondition = { selectKey: string; value: string; name: string };

export type ShownGroup = Group & { icon?: IvyIcons; conditional: boolean };

const INPUT = 'input.';
const OUTPUT = 'output.';

const configKeyOf = (widget: Widget) => ('configKey' in widget ? widget.configKey : '');

/**
 * A widget keyed <selectKey>[<value>].<name> belongs to the choice <value> of the multi-select <selectKey>, e.g.
 * decision[invoice-discount#discount].output.discountPercent. The value may hold brackets and dots itself, so it ends
 * at the last "]." of the key.
 */
export const conditionOf = (widget: Widget): WidgetCondition | undefined => {
  const key = configKeyOf(widget);
  const open = key.indexOf('[');
  const close = key.lastIndexOf('].');
  if (open < 1 || close < open || close + 2 >= key.length || key.slice(0, open).includes(']')) {
    return undefined;
  }
  return { selectKey: key.slice(0, open), value: key.slice(open + 1, close), name: key.slice(close + 2) };
};

export const isOutput = (condition: WidgetCondition) => condition.name.startsWith(OUTPUT);

const conditionsOf = (widgets: Widget[]) => widgets.map(conditionOf).filter(condition => condition !== undefined);

export const selectKeysOf = (groups: Group[]) => new Set(conditionsOf(groups.flatMap(group => group.widgets)).map(c => c.selectKey));

const isShown = (widget: Widget, userConfig: ConfigurationData['userConfig']) => {
  const condition = conditionOf(widget);
  if (!condition) {
    return true;
  }
  const chosen = userConfig[condition.selectKey];
  return typeof chosen === 'string' && chosen.split(',')[0]?.trim() === condition.value;
};

const iconOf = (group: Group, selectKeys: Set<string>) => {
  if (group.widgets.some(widget => selectKeys.has(configKeyOf(widget)))) {
    return IvyIcons.Rule;
  }
  const names = conditionsOf(group.widgets).map(condition => condition.name);
  if (names.length > 0 && names.every(name => name.startsWith(INPUT))) {
    return IvyIcons.Download;
  }
  if (names.length > 0 && names.every(name => name.startsWith(OUTPUT))) {
    return IvyIcons.Upload;
  }
  return undefined;
};

/** A group that belongs to choices disappears while none of its widgets is shown, its help text included. */
export const shownGroups = (groups: Group[], selectKeys: Set<string>, userConfig: ConfigurationData['userConfig']): ShownGroup[] =>
  groups
    .map(group => ({
      ...group,
      icon: iconOf(group, selectKeys),
      conditional: conditionsOf(group.widgets).length > 0,
      widgets: group.widgets.filter(widget => isShown(widget, userConfig))
    }))
    .filter(group => group.widgets.length > 0 && (!group.conditional || conditionsOf(group.widgets).length > 0));
