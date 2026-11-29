import type { ConfigurationData, Group, Script, Widget } from '@axonivy/process-editor-inscription-protocol';

export type WidgetCondition = { selectKey: string; value: string; name: string };

export type ShownGroup = Group & { conditional: boolean };

/**
 * A widget keyed <selectKey>[<value>].<name> belongs to the choice <value> of the multi-select <selectKey>, e.g.
 * decision[invoice-discount#discount].output.discountPercent. The value may hold brackets and dots itself, so it ends
 * at the last "]." of the key.
 */
export const conditionOf = (widget: Widget): WidgetCondition | undefined => {
  const key = 'configKey' in widget ? widget.configKey : '';
  const open = key.indexOf('[');
  const close = key.lastIndexOf('].');
  if (open < 1 || close < open || close + 2 >= key.length || key.slice(0, open).includes(']')) {
    return undefined;
  }
  return { selectKey: key.slice(0, open), value: key.slice(open + 1, close), name: key.slice(close + 2) };
};

const isConditional = (widget: Widget) => conditionOf(widget) !== undefined;

/** The script fields of a choice are shown together, as one mapping table. */
export const isChoiceScript = (widget: Widget): widget is Script => widget.widgetType === 'SCRIPT' && isConditional(widget);

const isShown = (widget: Widget, userConfig: ConfigurationData['userConfig']) => {
  const condition = conditionOf(widget);
  if (!condition) {
    return true;
  }
  const chosen = userConfig[condition.selectKey];
  return typeof chosen === 'string' && chosen.split(',')[0]?.trim() === condition.value;
};

/** A group of choices disappears while none of its widgets is shown, its help text included. */
export const shownGroups = (groups: Group[], userConfig: ConfigurationData['userConfig']): ShownGroup[] =>
  groups
    .map(group => ({
      ...group,
      conditional: group.widgets.some(isConditional),
      widgets: group.widgets.filter(widget => isShown(widget, userConfig))
    }))
    .filter(group => group.widgets.length > 0 && (!group.conditional || group.widgets.some(isConditional)));
