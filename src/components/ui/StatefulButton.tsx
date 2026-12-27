import React from 'react';
import { Check, LoaderCircle, TriangleAlert } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/Button';
import type { ActionStatus } from '@/hooks/useActionStatus';

interface StatefulLabelProps {
  status: ActionStatus;
  /** What the button says at rest. */
  children: React.ReactNode;
  loadingLabel: string;
  successLabel?: string;
  errorLabel?: string;
}

/**
 * Every label lies in the same place and only one is visible, so the button is
 * as wide as its longest label and never changes size.
 */
export const StatefulLabel: React.FC<StatefulLabelProps> = ({
  status,
  children,
  loadingLabel,
  successLabel,
  errorLabel,
}) => {
  const layers: Array<[ActionStatus, React.ReactNode]> = [
    ['idle', children],
    [
      'loading',
      <>
        <LoaderCircle
          className={`w-4 h-4 ${status === 'loading' ? 'motion-safe:animate-spin' : ''}`}
        />
        {loadingLabel}
      </>,
    ],
  ];
  if (successLabel) layers.push(['success', <><Check className="w-4 h-4" strokeWidth={3} />{successLabel}</>]);
  if (errorLabel) layers.push(['error', <><TriangleAlert className="w-4 h-4" />{errorLabel}</>]);
  const shown = layers.some(([layer]) => layer === status) ? status : 'idle';

  return (
    <span className="grid place-items-center gap-[inherit]">
      {layers.map(([layer, content]) => (
        <span
          key={layer}
          aria-hidden={layer !== shown || undefined}
          className={`col-start-1 row-start-1 inline-flex items-center gap-[inherit] whitespace-nowrap transition-[opacity,visibility] ${
            layer === shown ? 'opacity-100' : 'invisible opacity-0'
          }`}
        >
          {content}
        </span>
      ))}
    </span>
  );
};

type StatefulButtonProps = ButtonProps & StatefulLabelProps;

/** A button that shows how its own action is going. See useActionStatus. */
export const StatefulButton: React.FC<StatefulButtonProps> = ({
  status,
  children,
  loadingLabel,
  successLabel,
  errorLabel,
  disabled,
  ...props
}) => (
  <Button disabled={disabled || status === 'loading'} aria-busy={status === 'loading'} {...props}>
    <StatefulLabel
      status={status}
      loadingLabel={loadingLabel}
      successLabel={successLabel}
      errorLabel={errorLabel}
    >
      {children}
    </StatefulLabel>
  </Button>
);
