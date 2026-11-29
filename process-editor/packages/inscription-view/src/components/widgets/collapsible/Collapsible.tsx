import {
  ButtonGroup,
  CollapsibleContent,
  type CollapsibleControlProps,
  Collapsible as CollapsibleRoot,
  CollapsibleState,
  CollapsibleTrigger,
  Flex,
  IvyIcon
} from '@axonivy/ui-components';
import type { IvyIcons } from '@axonivy/ui-icons';
import type { ReactNode } from 'react';
import { memo, useState } from 'react';
import { useAction } from '../../../context/useAction';
import type { FieldsetControl } from '../fieldset/fieldset-control';
import { type ValidationMessage, toMessageDataArray } from '../message/Message';
import './Collapsible.css';

export type CollapsibleProps = {
  label: string;
  icon?: IvyIcons;
  defaultOpen?: boolean;
  children: ReactNode;
  controls?: Array<FieldsetControl>;
  validations?: Array<ValidationMessage>;
};

const Controls = ({ controls, ...props }: Pick<CollapsibleProps, 'controls'> & CollapsibleControlProps) => {
  if (!controls) {
    return null;
  }
  return (
    <ButtonGroup
      {...props}
      controls={controls.map(({ action, icon, label, active }) => ({
        icon,
        title: label,
        onClick: action,
        toggle: active,
        'aria-label': label
      }))}
    />
  );
};

const State = ({ validations }: Pick<CollapsibleProps, 'validations'>) => {
  const openUrl = useAction('openPage');
  if (validations) {
    return <CollapsibleState messages={toMessageDataArray(validations, openUrl)} />;
  }
  return null;
};

const Collapsible = ({ label, icon, defaultOpen, validations, children, controls }: CollapsibleProps) => {
  const [open, setOpen] = useState(defaultOpen || (validations?.length ?? 0) > 0);
  const [prevDefaultOpen, setPrevDefaultOpen] = useState(defaultOpen);
  if (defaultOpen && prevDefaultOpen !== defaultOpen) {
    setPrevDefaultOpen(defaultOpen);
    setOpen(defaultOpen);
  }
  return (
    <CollapsibleRoot open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger control={props => <Controls {...props} controls={controls} />} state={<State validations={validations} />}>
        {icon ? (
          <Flex alignItems='center' gap={2} className='collapsible-label'>
            <IvyIcon icon={icon} />
            {label}
          </Flex>
        ) : (
          label
        )}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Flex direction='column' gap={3}>
          {children}
        </Flex>
      </CollapsibleContent>
    </CollapsibleRoot>
  );
};

export default memo(Collapsible);
