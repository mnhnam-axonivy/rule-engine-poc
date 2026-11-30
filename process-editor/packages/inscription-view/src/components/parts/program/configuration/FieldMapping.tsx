import type { ConfigurationData, Script, ValidationResult, VariableInfo } from '@axonivy/process-editor-inscription-protocol';
import { EMPTY_VAR_INFO, IVY_SCRIPT_TYPES } from '@axonivy/process-editor-inscription-protocol';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataContextProvider, useDataContext } from '../../../../context/useDataContext';
import { useEditorContext } from '../../../../context/useEditorContext';
import { useMeta } from '../../../../context/useMeta';
import { mergePaths, useFullPath } from '../../../../context/usePath';
import { BrowserReplacesValue } from '../../../widgets/code-editor/useCodeEditor';
import { MappingField } from '../../common/mapping-tree/MappingPart';
import { typeMismatch } from './type-check';
import { useConfigurationData } from './useConfigurationData';

type Row = { attribute: string; widget: Script };

// the table keys a value by the name of its row: a label that is taken already gets a number
const mappingRows = (widgets: Script[]): Row[] => {
  const takenAttributes = new Set<string>();
  return widgets.map(widget => {
    let attribute = widget.label;
    for (let number = 2; takenAttributes.has(attribute); number++) {
      attribute = `${widget.label} (${number})`;
    }
    takenAttributes.add(attribute);
    return { attribute, widget };
  });
};

const rowsVariableInfo = (rows: Row[]): VariableInfo => ({
  variables: rows.map(({ attribute, widget }) => {
    const type = widget.requiredType || IVY_SCRIPT_TYPES.STRING;
    return { attribute, type, simpleType: type, description: widget.help };
  }),
  types: {}
});

const rowValues = (rows: Row[], userConfig: ConfigurationData['userConfig']) =>
  Object.fromEntries(
    rows.flatMap(({ attribute, widget }) => {
      const value = userConfig[widget.configKey];
      return value ? [[attribute, value]] : [];
    })
  );

/** @returns an error for each row with process data of another type, on the path of the row in the mapping table */
const useTypeMismatches = (rows: Row[]): ValidationResult[] => {
  const { t } = useTranslation();
  const { config } = useConfigurationData();
  const { elementContext: context } = useEditorContext();
  const { data: processData } = useMeta('meta/scripting/in', { context, location: 'userConfig' }, EMPTY_VAR_INFO);
  const rowsPath = useFullPath(['userConfig']);
  return rows.flatMap(({ attribute, widget }) => {
    const mismatch = typeMismatch(config.userConfig[widget.configKey] ?? '', widget.requiredType, processData);
    if (!mismatch) {
      return [];
    }
    const message = t('part.program.configuration.typeMismatch', mismatch);
    return [{ path: mergePaths(rowsPath, [attribute]), message, severity: 'ERROR', code: '', url: '' }];
  });
};

/** The mapping fields of the shown value as a mapping table: a row per field, named by its label, its help as tooltip. */
export const FieldMapping = ({ widgets }: { widgets: Script[] }) => {
  const dataContext = useDataContext();
  const { config, updateUserConfig } = useConfigurationData();
  const rows = useMemo(() => mappingRows(widgets), [widgets]);
  const variableInfo = useMemo(() => rowsVariableInfo(rows), [rows]);
  const typeMismatches = useTypeMismatches(rows);
  const onChange = (change: Record<string, string>) =>
    rows.forEach(({ attribute, widget }) => {
      const value = change[attribute] ?? '';
      if (value !== (config.userConfig[widget.configKey] ?? '')) {
        updateUserConfig(widget.configKey, value);
      }
    });
  // a row shows the validation of its path: the type mismatches of the rows join the validations of the element
  return (
    <DataContextProvider context={{ ...dataContext, validations: [...dataContext.validations, ...typeMismatches] }}>
      <BrowserReplacesValue value={true}>
        <MappingField
          path='userConfig'
          data={rowValues(rows, config.userConfig)}
          variableInfo={variableInfo}
          onChange={onChange}
          browsers={['attr', 'func', 'type', 'cms']}
        />
      </BrowserReplacesValue>
    </DataContextProvider>
  );
};
