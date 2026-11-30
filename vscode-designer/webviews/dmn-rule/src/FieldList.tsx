import {
  Button,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxList,
  ComboboxRoot,
  ComboboxTrigger,
  Flex,
  Label
} from '@axonivy/ui-components';
import { IvyIcons } from '@axonivy/ui-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { RuleField } from './protocol';

export type FieldRow = { key: number; field: RuleField | null };

const MAX_RESULTS = 50;

const fieldLabel = (field: RuleField) => `${field.dataClass}.${field.name}`;

// built once per field: the search runs for every field on every keystroke
const searchTexts = new WeakMap<RuleField, string>();
const searchText = (field: RuleField) => {
  let text = searchTexts.get(field);
  if (text === undefined) {
    text = `${fieldLabel(field)} ${field.type} ${field.namespace} ${field.project}`.toLowerCase();
    searchTexts.set(field, text);
  }
  return text;
};

const matchesQuery = (field: RuleField, query: string) => {
  const text = searchText(field);
  // two blanks in a row give an empty word, which is in every text
  return query
    .toLowerCase()
    .split(' ')
    .every(word => text.includes(word));
};

type FieldSearchProps = {
  fields: RuleField[];
  takenFieldIds: Set<string>;
  value: RuleField | null;
  onChange: (field: RuleField | null) => void;
  autoFocus: boolean;
};

const FieldSearch = ({ fields, takenFieldIds, value, onChange, autoFocus }: FieldSearchProps) => {
  const { t } = useTranslation();
  const items = useMemo(
    () => fields.filter(field => field.id === value?.id || !takenFieldIds.has(field.id)),
    [fields, takenFieldIds, value]
  );
  return (
    <ComboboxRoot<RuleField>
      items={items}
      value={value}
      onValueChange={field => {
        if (!field || field.supported) {
          onChange(field);
        }
      }}
      itemToStringLabel={fieldLabel}
      isItemEqualToValue={(item, other) => item.id === other.id}
      filter={matchesQuery}
      limit={MAX_RESULTS}
      autoHighlight
    >
      <ComboboxInputGroup className='flex-1'>
        <ComboboxInput placeholder={t('searchPlaceholder')} autoFocus={autoFocus} />
        <ComboboxTrigger />
      </ComboboxInputGroup>
      <ComboboxContent>
        <ComboboxEmpty>{t('noFieldFound')}</ComboboxEmpty>
        <ComboboxList>
          {(field: RuleField) => (
            <ComboboxItem key={field.id} value={field} disabled={!field.supported}>
              <Flex alignItems='center' gap={2} className='w-full min-w-0'>
                <span className='truncate'>
                  {!field.supported && `${t('unsupportedType')} `}
                  {field.dataClass}.<b>{field.name}</b>
                </span>
                <span className='ml-auto shrink-0 text-n700'>{field.type}</span>
              </Flex>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </ComboboxRoot>
  );
};

type FieldListProps = {
  title: string;
  help: string;
  fields: RuleField[];
  rows: FieldRow[];
  onChange: (rows: FieldRow[]) => void;
  focusedRowKey?: number;
  onAdd: () => void;
  takenFieldIds: Set<string>;
};

export const FieldList = ({ title, help, fields, rows, onChange, focusedRowKey, onAdd, takenFieldIds }: FieldListProps) => {
  const { t } = useTranslation();
  const replaceField = (key: number, field: RuleField | null) => onChange(rows.map(row => (row.key === key ? { key, field } : row)));
  const removeRow = (key: number) => onChange(rows.filter(row => row.key !== key));
  return (
    <Flex direction='column' gap={2}>
      <Flex direction='column' gap={1}>
        <Label>{title}</Label>
        <span className='text-xs text-n700'>{help}</span>
      </Flex>
      {rows.map(row => (
        <Flex key={row.key} alignItems='center' gap={1}>
          <FieldSearch
            fields={fields}
            takenFieldIds={takenFieldIds}
            value={row.field}
            onChange={field => replaceField(row.key, field)}
            autoFocus={row.key === focusedRowKey}
          />
          <Button icon={IvyIcons.Trash} aria-label={t('remove')} title={t('remove')} onClick={() => removeRow(row.key)} />
        </Flex>
      ))}
      <Flex>
        <Button icon={IvyIcons.Plus} onClick={onAdd}>
          {t('addMore')}
        </Button>
      </Flex>
    </Flex>
  );
};
