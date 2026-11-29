import type { Script, VariableInfo } from '@axonivy/process-editor-inscription-protocol';
import { IVY_SCRIPT_TYPES } from '@axonivy/process-editor-inscription-protocol';
import { useMemo } from 'react';
import { MappingField } from '../../common/mapping-tree/MappingPart';
import { useConfigurationData } from './useConfigurationData';

type Row = { attribute: string; widget: Script };

// the table keys a value by the name of its row: a label that is taken already gets a number
const rowsOf = (widgets: Script[]): Row[] => {
  const taken = new Set<string>();
  return widgets.map(widget => {
    let attribute = widget.label;
    for (let number = 2; taken.has(attribute); number++) {
      attribute = `${widget.label} (${number})`;
    }
    taken.add(attribute);
    return { attribute, widget };
  });
};

/** The script fields of the shown choice as a mapping table: a row per field, named by its label, its help as tooltip. */
export const ChoiceMapping = ({ widgets }: { widgets: Script[] }) => {
  const { config, updateUserConfig } = useConfigurationData();
  const rows = useMemo(() => rowsOf(widgets), [widgets]);
  const variableInfo = useMemo<VariableInfo>(
    () => ({
      variables: rows.map(({ attribute, widget }) => {
        const type = widget.requiredType || IVY_SCRIPT_TYPES.STRING;
        return { attribute, type, simpleType: type, description: widget.help };
      }),
      types: {}
    }),
    [rows]
  );
  const data = Object.fromEntries(
    rows.flatMap(({ attribute, widget }) => {
      const value = config.userConfig[widget.configKey];
      return value ? [[attribute, value]] : [];
    })
  );
  const onChange = (change: Record<string, string>) =>
    rows.forEach(({ attribute, widget }) => {
      const value = change[attribute] ?? '';
      if (value !== (config.userConfig[widget.configKey] ?? '')) {
        updateUserConfig(widget.configKey, value);
      }
    });
  return (
    <MappingField
      path='userConfig'
      data={data}
      variableInfo={variableInfo}
      onChange={onChange}
      browsers={['attr', 'func', 'type', 'cms']}
    />
  );
};
