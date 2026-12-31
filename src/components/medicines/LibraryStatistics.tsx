'use client';

import { useState } from 'react';
import { ChartColumn, ChevronDown } from 'lucide-react';
import { Modal, ModalBody } from '@/components/ui/modal/Modal';
import { useReference } from '@/hooks/useReference';
import type { Medicine } from '@/types/medicines';
import { libraryStatistics, type BookCounts, type LibraryStatistics } from '@/utils/libraryStatistics';
import { ReferenceError, ReferenceLoading } from './ReferenceMessage';

const number = new Intl.NumberFormat('en');
const heading = 'font-display font-bold text-base text-content-primary';

export function LibraryStatisticsButton({ medicines }: { medicines: Medicine[] }) {
  const [open, setOpen] = useState(false);
  const { data, error, retry } = useReference<BookCounts>(open ? '/api/medicines/statistics' : null);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="Library statistics"
        title="Library statistics" onClick={() => setOpen(true)}
        className="flex items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-white px-4 h-12 text-sm font-semibold text-brand-primary hover:bg-brand-surface-subtle cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-primary">
        <ChartColumn className="size-5" aria-hidden />
        <span className="sm:hidden lg:inline">Library statistics</span>
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} icon={ChartColumn}
        title="Library statistics" subtitle="Reference books available on this computer">
        <ModalBody>
          {error ? <ReferenceError message={error} onRetry={retry} /> :
            data ? <LibraryReport stats={libraryStatistics(medicines, data)} /> : <ReferenceLoading />}
        </ModalBody>
      </Modal>
    </>
  );
}

function Bar({ label, count, total }: { label: string; count: number; total: number }) {
  const percentage = total ? 100 * count / total : 0;
  return (
    <li className="grid grid-cols-[minmax(6rem,1fr)_1fr_auto] gap-3 items-center text-sm">
      <span>{label}</span>
      <span aria-hidden className="h-2 rounded-full bg-brand-surface-subtle overflow-hidden">
        <span className="block h-full rounded-full bg-brand-primary" style={{width: percentage + '%'}} />
      </span>
      <span className="tabular-nums font-semibold text-right min-w-16">{number.format(count)}</span>
    </li>
  );
}

export function LibraryReport({ stats: s }: { stats: LibraryStatistics }) {
  const [expanded, setExpanded] = useState(false);
  const metrics = [
    ['Directory entries', s.entries], ['Profiles with text', s.profiles],
    ['Symptom rubrics', s.rubrics], ['Medicine links', s.links],
  ] as const;
  const chapters = s.chapters.map(row => (
    <Bar key={row.chapter} label={row.chapter} count={row.rubrics} total={s.chapters[0].rubrics} />
  ));
  return (
    <div className="space-y-6">
      {!s.profiles && !s.rubrics && (
        <p role="status" className="text-sm">No book text or symptom rubrics are installed. The directory can still contain names and index entries.</p>
      )}
      {!s.consistent && (
        <p role="alert" className="text-sm">Link totals differ from the open directory. Restart Nuskha after a book update.</p>
      )}
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {metrics.map(([label, count]) => (
          <div key={label} className="rounded-xl bg-brand-surface px-4 py-3">
            <dt className="text-xs font-medium text-content-secondary">{label}</dt>
            <dd className="mt-1 font-display text-xl sm:text-2xl font-bold text-brand-primary-dark tabular-nums">{number.format(count)}</dd>
          </div>
        ))}
      </dl>
      <div className="grid sm:grid-cols-2 gap-6 sm:gap-8">
        <section className="space-y-3">
          <h3 className={heading}>Directory by source</h3>
          <ul className="space-y-2">
            <Bar label="Boericke" count={s.boericke} total={s.entries} />
            <Bar label="Kent only" count={s.kentOnly} total={s.entries} />
            <Bar label="Clarke index only" count={s.clarkeOnly} total={s.entries} />
          </ul>
          <p className="text-xs leading-relaxed text-content-secondary">
            Entries include index references. {number.format(s.extraCitations)} existing entries also cite Clarke and are counted once.
          </p>
        </section>
        <section className="space-y-3">
          <h3 className={heading}>Links by Kent grade</h3>
          <ul className="space-y-2">
            {s.grades.map(g => <Bar key={g.grade} label={'Grade ' + g.grade} count={g.links} total={s.links} />)}
          </ul>
          <p className="text-xs leading-relaxed text-content-secondary">
            Each link pairs one medicine with one rubric. Grades follow Kent’s historical text.
          </p>
        </section>
      </div>
      <section className="border-t border-border-subtle pt-5 space-y-3">
        <h3 className={heading}>Reference coverage</h3>
        <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
          {([
            ['Boericke entries with text', number.format(s.profiles) + ' / ' + number.format(s.boericke)],
            ['Entries with symptom links', s.linked],
            ['Boericke text sections', s.sections],
            ['Rubric cross-references', s.crossReferences],
            ['Boericke entries without Kent links', s.unlinked],
            ['Kent identities under review', s.pending],
            ['Entries with aliases', s.withAliases],
            ['Searchable aliases', s.aliases],
          ] as const).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-content-secondary">{label}</dt>
              <dd className="font-semibold tabular-nums whitespace-nowrap">{typeof value === 'number' ? number.format(value) : value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="border-t border-border-subtle pt-5 space-y-3">
        <h3 className={heading}>Rubrics by chapter ({chapters.length})</h3>
        {chapters.length ? <ul className="space-y-2">{chapters.slice(0,6)}</ul> :
          <p className="text-sm text-content-secondary">No Kent chapters are loaded.</p>}
        {chapters.length > 6 && (
          <>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}
              className="flex items-center gap-1 cursor-pointer text-sm font-semibold text-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary">
              <ChevronDown className={expanded ? 'size-4 rotate-180' : 'size-4'} aria-hidden />
              {expanded ? 'Show fewer chapters' : 'Show all ' + chapters.length + ' chapters'}
            </button>
            {expanded && <ul className="space-y-2">{chapters.slice(6)}</ul>}
          </>
        )}
      </section>
    </div>
  );
}
