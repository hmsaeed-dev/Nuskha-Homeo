'use client';

import React, { useRef, useState } from 'react';
import { CircleDollarSign } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/modal/ConfirmDialog';
import { ReferenceEmpty } from '@/components/medicines/ReferenceMessage';
import { getFeeStatusMeta } from '@/constants/vocab';
import { usePatientsContext } from '@/context/PatientsContext';
import { useSettingsContext } from '@/context/SettingsContext';
import { PatientDues } from '@/types';
import { formatCount, formatCurrency } from '@/utils/formatters';
import { playUiCue } from '@/utils/sound';
import type { OpenVisit } from './VisitList';

interface DuesListProps {
  /** Longest waiting first. */
  dues: PatientDues[];
  /** True while a search leaves some patients out. */
  isNarrowed: boolean;
  /** Called once the server has confirmed that a patient's dues are paid. */
  onPaid: (patientId: string) => void;
  onOpenVisit?: OpenVisit;
}

/** One row per patient who owes money, with everything they owe. */
export const DuesList: React.FC<DuesListProps> = ({ dues, isNarrowed, onPaid, onOpenVisit }) => {
  const { settlePatientDues } = usePatientsContext();
  const { audioChimeEnabled, clinicConfig } = useSettingsContext();
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const [asked, setAsked] = useState<PatientDues | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPaid, setLastPaid] = useState('');

  const money = (amount: number) => formatCurrency(amount, clinicConfig.currency);
  const total = dues.reduce((sum, item) => sum + item.total, 0);

  const ask = (item: PatientDues) => {
    setAsked(item);
    setError(null);
    setIsConfirming(true);
  };

  const confirm = async () => {
    if (!asked || isBusy) return;
    setIsBusy(true);
    setError(null);
    try {
      await settlePatientDues(asked.patientId);
      playUiCue('settle', audioChimeEnabled);
      setLastPaid(`${asked.patientName} paid ${money(asked.total)}.`);
      setIsConfirming(false);
      // The row that was pressed is about to go.
      summaryRef.current?.focus({ preventScroll: true });
      onPaid(asked.patientId);
    } catch (err) {
      playUiCue('error', audioChimeEnabled);
      setError(err instanceof Error ? err.message : 'The dues were not marked as paid.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 pb-2 border-b border-border-subtle">
        <h3
          ref={summaryRef}
          tabIndex={-1}
          className="text-sm font-bold tabular-nums text-content-primary focus:outline-none"
        >
          {formatCount(dues.length, 'patient')} · {money(total)}
        </h3>
        <span role="status" className="text-xs font-medium text-content-secondary">
          {lastPaid || 'Every unpaid visit, longest waiting first'}
        </span>
      </div>

      {dues.length === 0 ? (
        <ReferenceEmpty>
          {isNarrowed ? 'Nobody who owes money matches.' : 'Nobody owes anything.'}
        </ReferenceEmpty>
      ) : (
        <ul className="divide-y divide-brand-surface-subtle">
          {dues.map((item) => (
            <li
              key={item.patientId}
              className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_auto] items-center gap-x-4 gap-y-1 px-3 py-3 text-sm"
            >
              <div className="min-w-0">
                {onOpenVisit ? (
                  <button
                    type="button"
                    onClick={() => onOpenVisit(item.patientId)}
                    title="Open in OPD"
                    className="block max-w-full truncate rounded font-bold text-content-primary hover:text-brand-primary hover:underline underline-offset-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                  >
                    {item.patientName}
                  </button>
                ) : (
                  <span className="block truncate font-bold">{item.patientName}</span>
                )}
                <span className="block truncate text-xs text-content-secondary">
                  {item.relationType} {item.relativeName} · {item.locality}
                </span>
              </div>
              <span className="tabular-nums text-content-primary max-md:row-start-2">
                {item.phone || <span className="text-content-secondary">No phone</span>}
              </span>
              <span className="text-xs tabular-nums text-content-secondary max-md:row-start-3">
                {formatCount(item.visitCount, 'unpaid visit')} since{' '}
                {item.oldestDate === 'Today' ? 'today' : item.oldestDate}
              </span>
              <span
                className={`text-right font-bold tabular-nums whitespace-nowrap max-md:col-start-2 max-md:row-start-1 ${getFeeStatusMeta('Due').textClass}`}
              >
                {money(item.total)}
              </span>
              <Button
                size="sm"
                onClick={() => ask(item)}
                aria-label={`Mark ${item.patientName}'s dues as paid`}
                className="max-md:col-start-2 max-md:row-start-2 max-md:row-span-2"
              >
                Mark paid
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        onConfirm={() => void confirm()}
        icon={CircleDollarSign}
        tone="brand"
        title={asked ? `Received ${money(asked.total)}?` : ''}
        subtitle={asked?.patientName}
        message={
          asked
            ? `This marks ${
                asked.visitCount === 1 ? 'the unpaid visit' : `all ${asked.visitCount} unpaid visits`
              } as paid. It cannot be undone.`
            : ''
        }
        confirmLabel="Mark paid"
        busyLabel="Saving…"
        isBusy={isBusy}
        error={error}
      />
    </div>
  );
};
