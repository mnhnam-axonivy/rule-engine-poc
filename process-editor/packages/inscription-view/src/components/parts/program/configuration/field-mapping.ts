import type { ConfigurationData, Group, Script, Widget } from '@axonivy/process-editor-inscription-protocol';

export type MappingKey = { selectKey: string; value: string; name: string };

export type ShownGroup = Group & { mapping: boolean };

/**
 * A widget keyed <selectKey>[<value>].<name> maps a field of the value <value> of the multi-select <selectKey>, e.g.
 * decision[invoice-discount#discount].output.discountPercent. The value may hold brackets and dots itself, so it ends
 * at the last "]." of the key.
 */
export const mappingKeyOf = (widget: Widget): MappingKey | undefined => {
  const key = 'configKey' in widget ? widget.configKey : '';
  const open = key.indexOf('[');
  const close = key.lastIndexOf('].');
  if (open < 1 || close < open || close + 2 >= key.length || key.slice(0, open).includes(']')) {
    return undefined;
  }
  return { selectKey: key.slice(0, open), value: key.slice(open + 1, close), name: key.slice(close + 2) };
};

const isMappingWidget = (widget: Widget) => mappingKeyOf(widget) !== undefined;

/** The mapping fields of the shown value are shown together, as one mapping table. */
export const isMappingField = (widget: Widget): widget is Script => widget.widgetType === 'SCRIPT' && isMappingWidget(widget);

const isShown = (widget: Widget, userConfig: ConfigurationData['userConfig']) => {
  const key = mappingKeyOf(widget);
  if (!key) {
    return true;
  }
  const chosen = userConfig[key.selectKey];
  return typeof chosen === 'string' && chosen.split(',')[0]?.trim() === key.value;
};

/** A group of mapping widgets disappears while none of them is shown, its help text included. */
export const shownGroups = (groups: Group[], userConfig: ConfigurationData['userConfig']): ShownGroup[] =>
  groups
    .map(group => ({
      ...group,
      mapping: group.widgets.some(isMappingWidget),
      widgets: group.widgets.filter(widget => isShown(widget, userConfig))
    }))
    .filter(group => group.widgets.length > 0 && (!group.mapping || group.widgets.some(isMappingWidget)));
