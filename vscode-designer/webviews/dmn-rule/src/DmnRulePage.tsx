import { Button, Flex, Message, Spinner } from '@axonivy/ui-components';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HOST_EXTENSION } from 'vscode-messenger-common';
import type { Messenger } from 'vscode-messenger-webview';
import { FieldList, type FieldRow } from './FieldList';
import { DmnRuleApplyRequest, DmnRuleInitRequest, DmnRuleSkipNotification, type DmnRuleInit } from './protocol';

const chosenIds = (rows: FieldRow[]) => rows.flatMap(row => (row.field ? [row.field.id] : []));

const useFieldRows = () => {
  const nextRowKeyRef = useRef(2);
  const [inputs, setInputs] = useState<FieldRow[]>([{ key: 0, field: null }]);
  const [outputs, setOutputs] = useState<FieldRow[]>([{ key: 1, field: null }]);
  const [focusedRowKey, setFocusedRowKey] = useState(0);
  const addRowTo = (rows: FieldRow[], setRows: (rows: FieldRow[]) => void) => () => {
    const key = nextRowKeyRef.current++;
    setRows([...rows, { key, field: null }]);
    setFocusedRowKey(key);
  };
  return {
    inputs,
    setInputs,
    addInput: addRowTo(inputs, setInputs),
    outputs,
    setOutputs,
    addOutput: addRowTo(outputs, setOutputs),
    focusedRowKey
  };
};

const Loading = () => (
  <Flex alignItems='center' justifyContent='center' className='h-screen'>
    <Spinner />
  </Flex>
);

const PageHeader = ({ model }: { model: string }) => {
  const { t } = useTranslation();
  return (
    <Flex direction='column' gap={1}>
      <h2 className='m-0 text-lg font-semibold'>{t('title', { model })}</h2>
      <span className='text-n700'>{t('intro')}</span>
    </Flex>
  );
};

const NoDataClasses = ({ model, onSkip }: { model: string; onSkip: () => void }) => {
  const { t } = useTranslation();
  return (
    <Flex direction='column' gap={4} className='max-w-3xl p-6'>
      <PageHeader model={model} />
      <Message variant='warning' message={t('noDataClasses')} />
      <Flex>
        <Button size='large' onClick={onSkip}>
          {t('skip')}
        </Button>
      </Flex>
    </Flex>
  );
};

export const DmnRulePage = ({ messenger }: { messenger: Messenger }) => {
  const { t } = useTranslation();
  const [ruleData, setRuleData] = useState<DmnRuleInit>();
  const rows = useFieldRows();
  const [error, setError] = useState<string>();
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    messenger.sendRequest(DmnRuleInitRequest, HOST_EXTENSION).then(setRuleData);
  }, [messenger]);
  const takenFieldIds = useMemo(() => new Set([...chosenIds(rows.inputs), ...chosenIds(rows.outputs)]), [rows.inputs, rows.outputs]);

  if (!ruleData) {
    return <Loading />;
  }
  const skip = () => messenger.sendNotification(DmnRuleSkipNotification, HOST_EXTENSION);
  if (ruleData.fields.length === 0) {
    return <NoDataClasses model={ruleData.model} onSkip={skip} />;
  }

  const inputIds = chosenIds(rows.inputs);
  const outputIds = chosenIds(rows.outputs);
  const apply = async () => {
    setApplying(true);
    try {
      const result = await messenger.sendRequest(DmnRuleApplyRequest, HOST_EXTENSION, { inputs: inputIds, outputs: outputIds });
      setError(result.error);
    } finally {
      setApplying(false);
    }
  };

  return (
    <Flex direction='column' gap={4} className='max-w-3xl p-6'>
      <PageHeader model={ruleData.model} />
      <FieldList
        title={t('inputs')}
        help={t('inputsHelp')}
        fields={ruleData.fields}
        rows={rows.inputs}
        onChange={rows.setInputs}
        focusedRowKey={rows.focusedRowKey}
        onAdd={rows.addInput}
        takenFieldIds={takenFieldIds}
      />
      <FieldList
        title={t('outputs')}
        help={t('outputsHelp')}
        fields={ruleData.fields}
        rows={rows.outputs}
        onChange={rows.setOutputs}
        focusedRowKey={rows.focusedRowKey}
        onAdd={rows.addOutput}
        takenFieldIds={takenFieldIds}
      />
      {error && <Message variant='error' message={error} />}
      <Flex gap={2}>
        <Button variant='primary' size='large' disabled={applying || inputIds.length === 0 || outputIds.length === 0} onClick={apply}>
          {t('create')}
        </Button>
        <Button size='large' onClick={skip}>
          {t('skip')}
        </Button>
      </Flex>
    </Flex>
  );
};
