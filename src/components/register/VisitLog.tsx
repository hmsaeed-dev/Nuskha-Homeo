'use client';

import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { ActiveIndicator, INDICATOR_HOST, IndicatorGroup } from '@/components/motion';
import { Button, FOCUS_RING, fieldClass } from '@/components/ui/Button';
import { ReferenceError, ReferenceLoading } from '@/components/medicines/ReferenceMessage';
import { REACTIONS } from '@/constants/vocab';
import { useSettingsContext } from '@/context/SettingsContext';
import { useDues } from '@/hooks/useDues';
import { ReactionType, RegisterVisit } from '@/types';
import { downloadCsv, toCsv } from '@/utils/csv';
import { formatCurrency } from '@/utils/formatters';
import { DuesList } from './DuesList';
import { VisitList, type OpenVisit } from './VisitList';

type ResultFilter = 'all' | ReactionType;

const RESULT_FILTERS: ReadonlyArray<{ value: ResultFilter; label: string }> = [
  { value: 'all', label: 'All' },
  ...REACTIONS.map(({ value, label }) => ({ value, label })),
];

/** True when every typed word is somewhere in the given texts. */
function matches(words: string[], texts: string[]): boolean {
  const haystack = texts.join(' ').toLowerCase();
  return words.every((word) => haystack.includes(word));
}

interface VisitLogProps {
  visits: RegisterVisit[];
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** First day of the period, YYYY-MM-DD. */
  periodStart: string;
  /** Called once the server has confirmed that a patient's dues are paid. */
  onDuesPaid: (patientId: string) => void;
  onOpenVisit?: OpenVisit;
}

/** What happened in the period, and who still owes money from any period. */
export const VisitLog: React.FC<VisitLogProps> = ({
  visits,
  period,
  periodStart,
  onDuesPaid,
  onOpenVisit,
}) => {
  const { currency } = useSettingsContext().clinicConfig;
  const { dues, error: duesError, reload: reloadDues, removePatient } = useDues();
  const [view, setView] = useState<'visits' | 'dues'>('visits');
  const [searchText, setSearchText] = useState('');
  const [result, setResult] = useState<ResultFilter>('all');

  const words = useMemo(
    () => searchText.toLowerCase().split(/\s+/).filter(Boolean),
    [searchText]
  );

  const listedVisits = useMemo(
    () =>
      visits
        .filter(
          (visit) =>
            (result === 'all' || visit.reaction === result) &&
            matches(words, [
              visit.patientName,
              visit.relationType,
              visit.relativeName,
              visit.locality,
              visit.phone,
              visit.symptoms,
              ...visit.prescriptions.map((rx) => `${rx.remedy} ${rx.potency}`),
            ])
        )
        .sort((a, b) => b.clinicDate.localeCompare(a.clinicDate) || b.tokenNo - a.tokenNo),
    [visits, result, words]
  );

  const listedDues = useMemo(
    () =>
      (dues ?? []).filter((item) =>
        matches(words, [
          item.patientName,
          item.relationType,
          item.relativeName,
          item.locality,
          item.phone,
        ])
      ),
    [dues, words]
  );

  const views = [
    { id: 'visits', label: 'Visits', figure: visits.length.toLocaleString('en-US') },
    {
      id: 'dues',
      label: 'Dues',
      figure: dues && formatCurrency(dues.reduce((sum, item) => sum + item.total, 0), currency),
    },
  ] as const;

  const exportVisits = () =>
    downloadCsv(
      `nuskha-${period}-visits-${periodStart}.csv`,
      toCsv([
        [
          'Token No', 'Date', 'Patient Name', 'Relation', 'Age', 'Gender', 'Locality', 'Phone',
          'Reaction', 'Observations', 'Prescriptions', 'Course Days', 'Fee', 'Fee Status',
        ],
        ...listedVisits.map((visit) => [
          visit.tokenNo,
          visit.date,
          visit.patientName,
          `${visit.relationType} ${visit.relativeName}`,
          visit.age,
          visit.gender,
          visit.locality,
          visit.phone,
          visit.reaction,
          visit.symptoms,
          visit.prescriptions.map((rx) => `${rx.remedy} ${rx.potency}`).join('; '),
          visit.durationDays ?? '',
          visit.fee,
          visit.feeStatus,
        ]),
      ])
    );

  const exportDues = () =>
    downloadCsv(
      'nuskha-dues.csv',
      toCsv([
        ['Patient Name', 'Relation', 'Locality', 'Phone', 'Unpaid Visits', 'Oldest', 'Total Due'],
        ...listedDues.map((item) => [
          item.patientName,
          `${item.relationType} ${item.relativeName}`,
          item.locality,
          item.phone,
          item.visitCount,
          item.oldestDate,
          item.total,
        ]),
      ])
    );

  const isVisits = view === 'visits';

  return (
    <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs flex flex-col gap-5">
      <h2 className="sr-only">Visits and dues</h2>
      <div className="flex flex-col lg:flex-row gap-3">
        <IndicatorGroup
          role="group"
          aria-label="List"
          className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-brand-surface-subtle border border-border-subtle"
        >
          {views.map(({ id, label, figure }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={`h-10 px-5 rounded-xl text-sm font-bold whitespace-nowrap press cursor-pointer ${INDICATOR_HOST} ${FOCUS_RING} ${
                view === id ? 'text-white' : 'text-content-secondary hover:bg-white/70'
              }`}
            >
              {view === id && <ActiveIndicator className="bg-brand-primary shadow-xs" />}
              {label} {figure && <span className="ml-1 font-medium tabular-nums">{figure}</span>}
            </button>
          ))}
        </IndicatorGroup>
        <div className="relative flex-1 min-w-0">
          <Search className="w-5 h-5 text-brand-primary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            aria-label={isVisits ? 'Search visits' : 'Search dues'}
            placeholder={
              isVisits ? 'Search by patient, complaint or medicine' : 'Search by patient, phone or area'
            }
            className={`${fieldClass} h-12 pl-12 pr-4 rounded-2xl text-sm`}
          />
        </div>
        <Button
          size="lg"
          onClick={isVisits ? exportVisits : exportDues}
          title="Download everything in this list as CSV"
        >
          <Download className="w-4 h-4 text-brand-primary" />
          Export CSV
        </Button>
      </div>

      {isVisits ? (
        <div key="visits" className="content-enter flex flex-col gap-4">
          <IndicatorGroup
            role="group"
            aria-label="Filter by result"
            className="flex flex-wrap items-center gap-1.5"
          >
            {RESULT_FILTERS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={result === value}
                onClick={() => setResult(value)}
                className={`h-9 px-3 rounded-xl text-xs font-semibold press cursor-pointer ${INDICATOR_HOST} ${FOCUS_RING} ${
                  result === value
                    ? 'text-brand-primary-dark'
                    : 'text-content-secondary hover:bg-brand-surface'
                }`}
              >
                {result === value && <ActiveIndicator className="bg-brand-primary-container" />}
                {label}
              </button>
            ))}
          </IndicatorGroup>
          <VisitList
            visits={listedVisits}
            listKey={`${period} ${periodStart} ${result} ${words.join(' ')}`}
            period={period}
            isNarrowed={result !== 'all' || words.length > 0}
            onOpenVisit={onOpenVisit}
          />
        </div>
      ) : (
        <div key="dues" className="content-enter">
          {dues ? (
            <DuesList
              dues={listedDues}
              isNarrowed={words.length > 0}
              onPaid={(patientId) => {
                removePatient(patientId);
                onDuesPaid(patientId);
              }}
              onOpenVisit={onOpenVisit}
            />
          ) : duesError ? (
            <ReferenceError message={duesError} onRetry={reloadDues} />
          ) : (
            <ReferenceLoading />
          )}
        </div>
      )}
    </section>
  );
};
