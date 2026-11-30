import type { Script, ValidationResult, VariableInfo } from '@axonivy/process-editor-inscription-protocol';
import { EMPTY_VAR_INFO, IVY_SCRIPT_TYPES } from '@axonivy/process-editor-inscription-protocol';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DataContextProvider, useDataContext } from '../../../../context/useDataContext';
import { useEditorContext } from '../../../../context/useEditorContext';
import { useMeta } from '../../../../context/useMeta';
import { mergePaths, useFullPath } from '../../../../context/usePath';
import { MappingField } from '../../common/mapping-tree/MappingPart';
import { typeMismatch } from './type-check';
import { BrowserReplacesValue } from '../../../widgets/code-editor/useCodeEditor';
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

/** The mapping fields of the shown value as a mapping table: a row per field, named by its label, its help as tooltip. */
export const FieldMapping = ({ widgets }: { widgets: Script[] }) => {
  const { t } = useTranslation();
  const dataContext = useDataContext();
  const { config, updateUserConfig } = useConfigurationData();
  const { elementContext: context } = useEditorContext();
  const { data: inVarInfo } = useMeta('meta/scripting/in', { context, location: 'userConfig' }, EMPTY_VAR_INFO);
  const rowsPath = useFullPath(['userConfig']);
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
  // a row shows the validation of its path: the type mismatches of the rows join the validations of the element
  const mismatches = rows.flatMap(({ attribute, widget }): ValidationResult[] => {
    const mismatch = typeMismatch(config.userConfig[widget.configKey] ?? '', widget.requiredType, inVarInfo);
    return mismatch
      ? [
          {
            path: mergePaths(rowsPath, [attribute]),
            message: t('part.program.configuration.typeMismatch', mismatch),
            severity: 'ERROR',
            code: '',
            url: ''
          }
        ]
      : [];
  });
  const onChange = (change: Record<string, string>) =>
    rows.forEach(({ attribute, widget }) => {
      const value = change[attribute] ?? '';
      if (value !== (config.userConfig[widget.configKey] ?? '')) {
        updateUserConfig(widget.configKey, value);
      }
    });
  return (
    <DataContextProvider context={{ ...dataContext, validations: [...dataContext.validations, ...mismatches] }}>
      <BrowserReplacesValue value={true}>
        <MappingField
          path='userConfig'
          data={data}
          variableInfo={variableInfo}
          onChange={onChange}
          browsers={['attr', 'func', 'type', 'cms']}
        />
      </BrowserReplacesValue>
    </DataContextProvider>
  );
};
