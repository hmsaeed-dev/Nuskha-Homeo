'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { ArrowUpRight, ChevronDown, Printer } from 'lucide-react';
import { Collapse } from '@/components/motion';
import { Button } from '@/components/ui/Button';
import { REACTION_EDGE_CLASS, REACTION_ICONS } from '@/components/ui/clinical';
import { ReferenceEmpty } from '@/components/medicines/ReferenceMessage';
import { isRegistrationOnly } from '@/constants/clinical';
import { getFeeStatusMeta, getReactionMeta } from '@/constants/vocab';
import { useSettingsContext } from '@/context/SettingsContext';
import { getClinicDateString } from '@/lib/clinicDate';
import { RegisterVisit } from '@/types';
import { formatCount, formatCurrency } from '@/utils/formatters';
import { printPrescription } from '@/utils/print';

/** Whole days are added until at least this many visits are listed. */
const VISITS_PER_STEP = 40;

const ROW_FOCUS =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary';

export type OpenVisit = (patientId: string, visitId?: string) => void;

interface VisitGroup {
  /** The start of the clinic dates in it: YYYY-MM-DD for a day, YYYY-MM for a month. */
  key: string;
  visits: RegisterVisit[];
}

/** Groups visits that are already in date order. */
function groupByDate(visits: RegisterVisit[], keyLength: 7 | 10): VisitGroup[] {
  const groups: VisitGroup[] = [];
  for (const visit of visits) {
    const key = visit.clinicDate.slice(0, keyLength);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.visits.push(visit);
    else groups.push({ key, visits: [visit] });
  }
  return groups;
}

/** A date from a key, at noon so no time zone moves it to another day. */
function toDate(key: string): Date {
  const [year, month, day = 1] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

const getDayLabel = (key: string): string =>
  key === getClinicDateString()
    ? 'Today'
    : toDate(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

const getMonthLabel = (key: string): string =>
  toDate(key).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

const sumFees = (visits: RegisterVisit[], status: RegisterVisit['feeStatus']): number =>
  visits.reduce((sum, visit) => (visit.feeStatus === status ? sum + visit.fee : sum), 0);

/** "14 visits · Rs. 4,200 paid · Rs. 300 due" */
const GroupSummary: React.FC<{ visits: RegisterVisit[]; isNarrowed: boolean }> = ({
  visits,
  isNarrowed,
}) => {
  const { currency } = useSettingsContext().clinicConfig;
  const due = sumFees(visits, 'Due');
  return (
    <span className="text-xs font-medium tabular-nums text-content-secondary">
      {formatCount(visits.length, 'visit')}
      {/* A part of the day's visits would give a misleading total. */}
      {!isNarrowed && (
        <>
          {` · ${formatCurrency(sumFees(visits, 'Paid'), currency)} paid`}
          {due > 0 && ` · ${formatCurrency(due, currency)} due`}
        </>
      )}
    </span>
  );
};

const listMedicines = (visit: RegisterVisit): string =>
  visit.prescriptions.map(({ remedy, potency }) => `${remedy} ${potency}`).join(', ');

const VisitDetails: React.FC<{ visit: RegisterVisit; onOpenVisit?: OpenVisit }> = ({
  visit,
  onOpenVisit,
}) => {
  const { clinicConfig } = useSettingsContext();
  const facts = [
    visit.durationDays && `${visit.durationDays} day course`,
    visit.locality,
    visit.phone,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-3 pl-27 pr-4 pt-1 pb-5">
      <p className="max-w-prose text-sm leading-relaxed text-content-primary">
        {isRegistrationOnly(visit)
          ? 'Registered, but no consultation was recorded.'
          : visit.symptoms || 'No observations were written.'}
      </p>
      {visit.prescriptions.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {visit.prescriptions.map((rx) => (
            <li key={rx.id}>
              <span className="font-semibold">
                {rx.remedy} <span className="text-brand-primary">{rx.potency}</span>
              </span>{' '}
              <span className="text-content-secondary">
                {[rx.vehicle, rx.dosage].filter(Boolean).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-content-secondary">{facts.join(' · ')}</p>
      <div className="flex flex-wrap gap-2">
        {onOpenVisit && (
          <Button size="sm" variant="primary" onClick={() => onOpenVisit(visit.patientId, visit.id)}>
            Open in OPD
            <ArrowUpRight className="w-4 h-4" />
          </Button>
        )}
        {visit.prescriptions.length > 0 && (
          <Button
            size="sm"
            onClick={() =>
              printPrescription({ ...visit, fullName: visit.patientName }, visit, clinicConfig)
            }
          >
            <Printer className="w-4 h-4 text-brand-primary" />
            Print prescription
          </Button>
        )}
      </div>
    </div>
  );
};

interface VisitRowProps {
  visit: RegisterVisit;
  isOpen: boolean;
  onToggle: () => void;
  onOpenVisit?: OpenVisit;
}

const VisitRow: React.FC<VisitRowProps> = ({ visit, isOpen, onToggle, onOpenVisit }) => {
  const { currency } = useSettingsContext().clinicConfig;
  const detailsId = useId();
  const reaction = getReactionMeta(visit.reaction);
  const ReactionIcon = REACTION_ICONS[visit.reaction];
  const medicines = listMedicines(visit);
  const isDue = visit.feeStatus === 'Due';

  return (
    <li className="relative">
      {/* The same edge as a history card. It runs the full height, open or closed. */}
      <span
        aria-hidden="true"
        className={`absolute z-10 left-0 inset-y-1 w-9 rounded-lg flex justify-center pt-4 pointer-events-none ${REACTION_EDGE_CLASS[visit.reaction]}`}
      >
        <ReactionIcon className="w-4.5 h-4.5" strokeWidth={2.5} />
      </span>
      <button
        type="button"
        data-visit-row={visit.id}
        aria-expanded={isOpen}
        aria-controls={isOpen ? detailsId : undefined}
        onClick={onToggle}
        className={`w-full grid grid-cols-[2.5rem_minmax(0,1fr)_auto_1rem] md:grid-cols-[2.5rem_minmax(0,1.1fr)_7rem_minmax(0,1.4fr)_6rem_1rem] items-center gap-x-4 gap-y-1 pl-13 pr-3 py-3 text-left text-sm rounded-xl hover:bg-brand-surface transition-colors cursor-pointer ${ROW_FOCUS}`}
      >
        <span className="tabular-nums text-content-secondary">
          <span className="sr-only">Token </span>
          {visit.tokenNo}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-bold text-content-primary">
            {visit.patientName}
          </span>
          <span className="block truncate text-xs text-content-secondary">
            {visit.age} Y · {visit.relationType} {visit.relativeName}
          </span>
        </span>
        {/* Below the name on a narrow window, columns of their own on a wide one. */}
        <span className="col-start-2 col-span-3 row-start-2 min-w-0 flex flex-col gap-0.5 md:contents">
          <span
            className={`text-xs font-bold whitespace-nowrap ${reaction.labelActiveClass}`}
          >
            {reaction.label}
          </span>
          <span
            className={`truncate ${medicines ? 'text-content-primary' : 'text-content-secondary'}`}
          >
            {medicines || (visit.awaitingConsultation ? 'Waiting to be seen' : 'No medicine')}
          </span>
        </span>
        <span className="text-right whitespace-nowrap tabular-nums">
          {visit.feeStatus === 'Free' ? (
            <span className="text-content-secondary">{getFeeStatusMeta('Free').label}</span>
          ) : (
            <span className="font-semibold text-content-primary">
              {formatCurrency(visit.fee, currency)}
            </span>
          )}
          {isDue && (
            <span className={`block text-xs font-bold ${getFeeStatusMeta('Due').textClass}`}>
              {getFeeStatusMeta('Due').label}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 text-content-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <Collapse key="details">
            <div id={detailsId}>
              <VisitDetails visit={visit} onOpenVisit={onOpenVisit} />
            </div>
          </Collapse>
        )}
      </AnimatePresence>
    </li>
  );
};

interface DayListProps {
  visits: RegisterVisit[];
  /** Changes with what is listed, so a new list starts from its first days. */
  listKey: string;
  isNarrowed: boolean;
  /** Off where the page already names the one day shown. */
  hasDayHeadings: boolean;
  onOpenVisit?: OpenVisit;
}

const DayList: React.FC<DayListProps> = ({
  visits,
  listKey,
  isNarrowed,
  hasDayHeadings,
  onOpenVisit,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [openVisitId, setOpenVisitId] = useState<string | null>(null);
  const [extent, setExtent] = useState({ listKey, limit: VISITS_PER_STEP });
  const limit = extent.listKey === listKey ? extent.limit : VISITS_PER_STEP;

  const days = useMemo(() => groupByDate(visits, 10), [visits]);
  let listed = 0;
  let shownDays = 0;
  while (shownDays < days.length && listed < limit) {
    listed += days[shownDays].visits.length;
    shownDays += 1;
  }
  const nextVisit = days[shownDays]?.visits[0];

  const showEarlier = () => {
    flushSync(() => setExtent({ listKey, limit: listed + VISITS_PER_STEP }));
    // The button moves down or goes away, so the keyboard carries on from the new rows.
    listRef.current
      ?.querySelector<HTMLElement>(`[data-visit-row="${nextVisit?.id}"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    <div ref={listRef} className="flex flex-col gap-5">
      {days.slice(0, shownDays).map((day) => (
        <section key={day.key} aria-label={getDayLabel(day.key)}>
          {hasDayHeadings && (
            <div className="flex items-baseline justify-between gap-3 px-3 pb-2 border-b border-border-subtle">
              <h3 className="text-sm font-bold text-content-primary">{getDayLabel(day.key)}</h3>
              <GroupSummary visits={day.visits} isNarrowed={isNarrowed} />
            </div>
          )}
          <ul className="divide-y divide-brand-surface-subtle">
            {day.visits.map((visit) => (
              <VisitRow
                key={visit.id}
                visit={visit}
                isOpen={openVisitId === visit.id}
                onToggle={() => setOpenVisitId((id) => (id === visit.id ? null : visit.id))}
                onOpenVisit={onOpenVisit}
              />
            ))}
          </ul>
        </section>
      ))}
      {nextVisit && (
        <Button variant="quiet" className="self-center" onClick={showEarlier}>
          Show earlier days
          <span className="font-medium tabular-nums">
            ({formatCount(visits.length - listed, 'visit')} left)
          </span>
        </Button>
      )}
    </div>
  );
};

/** A year is listed as months, each opening to its days. */
const MonthList: React.FC<Omit<DayListProps, 'hasDayHeadings'>> = ({ visits, ...dayListProps }) => {
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const months = useMemo(() => groupByDate(visits, 7), [visits]);

  return (
    <ul className="divide-y divide-brand-surface-subtle">
      {months.map((month) => {
        const isOpen = openMonth === month.key;
        return (
          <li key={month.key}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenMonth(isOpen ? null : month.key)}
                className={`w-full min-h-13 flex items-center gap-4 px-3 py-3 text-left rounded-xl hover:bg-brand-surface transition-colors cursor-pointer ${ROW_FOCUS}`}
              >
                <span className="flex-1 text-sm font-bold text-content-primary">
                  {getMonthLabel(month.key)}
                </span>
                <GroupSummary visits={month.visits} isNarrowed={false} />
                <ChevronDown
                  aria-hidden="true"
                  className={`w-4 h-4 text-content-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen && (
                <Collapse key="days" className="pt-3 pb-6">
                  <DayList {...dayListProps} visits={month.visits} hasDayHeadings />
                </Collapse>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
};

interface VisitListProps {
  /** Newest first. */
  visits: RegisterVisit[];
  listKey: string;
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** True while a search or result leaves some visits out. */
  isNarrowed: boolean;
  onOpenVisit?: OpenVisit;
}

export const VisitList: React.FC<VisitListProps> = ({ period, ...props }) => {
  if (props.visits.length === 0) {
    return (
      <ReferenceEmpty>
        {props.isNarrowed ? 'No visit in this period matches.' : 'No visits in this period.'}
      </ReferenceEmpty>
    );
  }
  // Something looked for in a year should be seen at once, not month by month.
  if (period === 'yearly' && !props.isNarrowed) return <MonthList {...props} />;
  return <DayList {...props} hasDayHeadings={period !== 'daily'} />;
};
