import type { Script } from '@axonivy/process-editor-inscription-protocol';
import { EMPTY_VAR_INFO, IVY_SCRIPT_TYPES } from '@axonivy/process-editor-inscription-protocol';
import { Label, Message } from '@axonivy/ui-components';
import { useTranslation } from 'react-i18next';
import { useEditorContext } from '../../../../context/useEditorContext';
import { useMeta } from '../../../../context/useMeta';
import { ScriptInput } from '../../../widgets/code-editor/ScriptInput';
import { isOutput, type WidgetCondition } from './conditional-widgets';
import { typeMismatch } from './type-check';
import { useConfigurationData } from './useConfigurationData';

// only these rows ask for the types of the process data; a result needs a field, so it offers only the attribute browser
export const MappingRow = ({ widget, condition }: { widget: Script; condition: WidgetCondition }) => {
  const { t } = useTranslation();
  const { config, updateUserConfig } = useConfigurationData();
  const { elementContext: context } = useEditorContext();
  const { data: inVarInfo } = useMeta('meta/scripting/in', { context, location: 'userConfig' }, EMPTY_VAR_INFO);
  const value = config.userConfig[widget.configKey] ?? '';
  const output = isOutput(condition);
  const mismatch = typeMismatch(value, widget.requiredType, inVarInfo);
  return (
    <div className='configuration-mapping-row'>
      <div className='configuration-mapping-name'>
        <Label>{widget.label}</Label>
        {widget.help && <span className='configuration-mapping-type'>{widget.help}</span>}
      </div>
      <div className='configuration-mapping-value'>
        <ScriptInput
          type={widget.requiredType || IVY_SCRIPT_TYPES.STRING}
          value={value}
          aria-label={widget.configKey}
          onChange={change => updateUserConfig(widget.configKey, change)}
          browsers={output ? ['attr'] : ['attr', 'func', 'type', 'cms']}
        />
        {mismatch && (
          <Message
            message={t(output ? 'part.program.configuration.typeMismatchOutput' : 'part.program.configuration.typeMismatchInput', mismatch)}
            variant='error'
          />
        )}
      </div>
    </div>
  );
};
