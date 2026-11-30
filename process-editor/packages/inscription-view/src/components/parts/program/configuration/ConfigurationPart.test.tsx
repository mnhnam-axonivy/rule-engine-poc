import type { ConfigurationData, ValidationResult } from '@axonivy/process-editor-inscription-protocol';
import type { DeepPartial } from 'test-utils';
import { customRender, customRenderHook, screen } from 'test-utils';
import { describe, expect, test } from 'vitest';
import type { PartStateFlag } from '../../../editors/part/usePart';
import { useConfigurationPart } from './ConfigurationPart';

const Part = () => {
  const part = useConfigurationPart();
  return <>{part.content}</>;
};

describe('ConfigurationPart', () => {
  function renderPart(data?: DeepPartial<ConfigurationData>) {
    customRender(<Part />, {
      wrapperProps: {
        data: data && { config: data },
        meta: {
          groups: [
            {
              name: 'Configuration',
              widgets: [
                { configKey: 'directory', multiline: false, widgetType: 'TEXT', label: 'Directory', help: 'Path of directory to scan' },
                { text: 'Multiline-Text', multiline: true, widgetType: 'LABEL' }
              ]
            }
          ]
        }
      }
    });
  }

  test('empty data', async () => {
    customRender(<Part />);
    expect(screen.getByTitle('No configuration needed')).toBeInTheDocument();
  });

  test('full data', async () => {
    renderPart({
      userConfig: { directory: '/tmp/myDir' }
    });
    await screen.findByText('Directory');
    expect(screen.getByLabelText('Directory')).toHaveValue('/tmp/myDir');
  });

  test('the script fields of the first selected decision as a mapping table', async () => {
    customRender(<Part />, {
      wrapperProps: {
        data: { config: { userConfig: { decision: 'm#a', 'decision[m#a].input.amount': 'in.total' } } },
        meta: {
          groups: [
            {
              name: 'Decision',
              widgets: [{ configKey: 'decision', label: 'Decision', help: '', items: [], multiline: false, widgetType: 'MULTI_SELECT' }]
            },
            {
              name: 'Input',
              widgets: [
                { text: 'The process data each input reads.', multiline: false, widgetType: 'LABEL' },
                {
                  configKey: 'decision[m#a].input.amount',
                  label: 'amount',
                  help: 'number',
                  multiline: false,
                  requiredType: 'java.lang.Number',
                  widgetType: 'SCRIPT'
                },
                {
                  configKey: 'decision[m#b].input.tier',
                  label: 'tier',
                  help: 'string',
                  multiline: false,
                  requiredType: 'java.lang.String',
                  widgetType: 'SCRIPT'
                }
              ]
            }
          ]
        }
      }
    });
    await screen.findByText('amount');
    expect(screen.queryByText('tier')).not.toBeInTheDocument();
    expect(screen.getByText('The process data each input reads.')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByDisplayValue('in.total')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Expand tree' })).not.toBeInTheDocument();
  });

  test('process data of another type in a row of the mapping table', async () => {
    const variable = (attribute: string, type: string) => ({ attribute, type, simpleType: type, description: '' });
    customRender(<Part />, {
      wrapperProps: {
        data: { config: { userConfig: { decision: 'm#a', 'decision[m#a].input.amount': 'in.tier' } } },
        meta: {
          inScripting: { variables: [variable('in', 'demo.Data')], types: { 'demo.Data': [variable('tier', 'java.lang.String')] } },
          groups: [
            {
              name: 'Input',
              widgets: [
                {
                  configKey: 'decision[m#a].input.amount',
                  label: 'amount',
                  help: 'number',
                  multiline: false,
                  requiredType: 'java.lang.Number',
                  widgetType: 'SCRIPT'
                }
              ]
            }
          ]
        }
      }
    });
    const message = await screen.findByText('Type mismatch: in.tier is String, not Number.');
    expect(message.closest('p')?.querySelector('button')).toBeNull();
  });

  function assertState(expectedState: PartStateFlag, data?: DeepPartial<ConfigurationData>, validation?: ValidationResult) {
    const { result } = customRenderHook(() => useConfigurationPart(), {
      wrapperProps: { data: data && { config: data }, validations: validation && [validation] }
    });
    expect(result.current.state.state).toEqual(expectedState);
  }

  test('configured', async () => {
    assertState(undefined);
    assertState('configured', {
      userConfig: { directory: '/tmp/myDir' }
    });
  });
});
