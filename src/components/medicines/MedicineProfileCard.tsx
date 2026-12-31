'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useReference } from '@/hooks/useReference';
import { Medicine, MedicineProfile } from '@/types/medicines';
import { fieldClass } from '@/components/ui/Button';
import { useMedicineReference } from './ReferenceContext';
import { GradeSelect } from './GradeSelect';
import { profileSections, type ProfileView } from '@/utils/profileSections';
import { SearchTerm } from '@/utils/bookSearch';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import { splitModalities, splitRelationship } from '@/utils/materiaMedica';
import { BookText, MarkedText } from './BookText';
import { ReferenceEmpty, ReferenceError, ReferenceLoading } from './ReferenceMessage';
import { pendingIdentity } from '@/utils/medicineDirectory';
import { MedicineSymptomsSection } from './MedicineSymptomsSection';

/** Clears the header that stays at the top of the page. */
const sectionClass = 'mt-6 scroll-mt-60';
const headingClass = 'text-base font-bold leading-5 border-l-[3px] border-brand-primary pl-2';

interface PageSection {
  id: string;
  title: string;
}

interface MedicineProfileCardProps {
  medicine: Medicine;
  isBookLoaded: boolean;
  timesPrescribed: number;
  previous: Medicine | undefined;
  next: Medicine | undefined;
  onStep: (code: string) => void;
  /** Words to pick out, when the medicine was found by its text. */
  terms: readonly SearchTerm[];
  /** The section to open at, or null for the top of the page. */
  startAt: string | null;
}

export const MedicineProfileCard: React.FC<MedicineProfileCardProps> = ({
  medicine,
  isBookLoaded,
  timesPrescribed,
  previous,
  next,
  onStep,
  terms: globalTerms,
  startAt,
}) => {
  const kentOnly = medicine.source === 'kent';
  const { data, error, isLoading, retry } = useReference<MedicineProfile>(
    medicine.source !== 'boericke' ? null : `/api/medicines/${encodeURIComponent(medicine.code)}`
  );
  // Read before, it is simply there: stepping through medicines stays instant.
  const [hasWaited] = useState(isLoading);
  const contentRef = useRef<HTMLDivElement>(null);

  const { profile, changeProfile } = useMedicineReference();
  const { source, query } = profile;
  const filtering = !!query.trim();
  const hasBook = medicine.source === 'boericke';
  const hasClarke = !!medicine.clarkePage || medicine.source === 'clarke';
  const showClarke = hasClarke && !filtering && (source === 'all' || source === 'clarke');
  const showBook = hasBook && (source === 'all' || source === 'boericke');
  const showKent = !filtering && (source === 'all' || source === 'kent') &&
    (kentOnly || (hasBook && medicine.symptomCount > 0));
  const result = profileSections(data?.sections ?? [], query);
  const all = showBook ? result.matches : [];
  const terms = filtering ? result.terms : globalTerms;
  const sources: Array<[ProfileView['source'], string]> = [['all', 'All sources']];
  if (hasBook) sources.push(['boericke', 'Boericke']);
  if (kentOnly || medicine.symptomCount > 0) sources.push(['kent', 'Kent']);
  if (hasClarke) sources.push(['clarke', 'Clarke']);
  const introduction = all.find((section) => section.title === 'Introduction');
  const modalitiesSection = all.find((section) => section.title === 'Modalities');
  const modalities = modalitiesSection ? splitModalities(modalitiesSection.body) : null;
  const others = all.filter(
    (section) => section !== introduction && !(modalities && section === modalitiesSection)
  );
  const contents: PageSection[] = [
    ...(showClarke ? [{ id: 'section-clarke', title: 'Clarke index' }] : []),
    ...(introduction ? [{ id: introduction.id, title: 'Introduction' }] : []),
    ...(modalities ? [{ id: 'section-modalities', title: 'Modalities' }] : []),
    ...others.map(({ id, label }) => ({ id, title: label })),
    ...(showKent ? [{ id: 'section-kent', title: 'Kent references' }] : []),
  ];

  // Opened from words found in one section: start there.
  const hasText = all.length > 0;
  useEffect(() => {
    if (!hasText || !startAt || startAt === 'Introduction') return;
    [...(contentRef.current?.querySelectorAll('section[id]') ?? [])]
      .find((section) => section.getAttribute('data-title') === startAt)
      ?.scrollIntoView({ block: 'start' });
  }, [hasText, startAt]);

  return (
    <article className="rounded-2xl bg-white shadow-xs min-w-0 scroll-mt-22 max-lg:min-h-screen">
      {/* The page's colour behind the rounded corners hides the text passing under them. */}
      <header className="lg:sticky lg:top-22 z-10 lg:before:absolute lg:before:inset-x-0 lg:before:-top-9 lg:before:h-9 lg:before:bg-brand-surface bg-brand-surface">
        <div className="rounded-t-2xl bg-brand-primary-dark text-white px-5 py-4 sm:px-6 flex items-start justify-between gap-4">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex items-baseline flex-wrap gap-x-3">
              <h1 className="font-display text-2xl font-bold tracking-tight">{medicine.name}</h1>
              <span className="font-mono text-sm text-white/80">{medicine.abbreviation}</span>
            </div>
            {medicine.commonName && <p className="text-sm font-semibold">{medicine.commonName}</p>}
            <p className="text-xs text-white/80 empty:hidden">
              {[
                medicine.source === 'clarke' && 'Clarke index only',
                kentOnly && 'Kent’s Repertory',
                pendingIdentity(medicine) && 'Identity under review',
                medicine.source !== 'clarke' && medicine.symptomCount + (medicine.symptomCount === 1 ? ' symptom reference' : ' symptom references'),
                medicine.aliases.length > 0 && `Also called ${medicine.aliases.join(', ')}`,
                timesPrescribed > 0 &&
                  `Prescribed ${timesPrescribed} ${timesPrescribed === 1 ? 'time' : 'times'} here`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="shrink-0 flex gap-1 -mr-2">
            {[
              { to: previous, label: 'Previous medicine', Icon: ChevronLeft },
              { to: next, label: 'Next medicine', Icon: ChevronRight },
            ].map(({ to, label, Icon }) => (
              <button
                key={label}
                type="button"
                disabled={!to}
                onClick={() => to && onStep(to.code)}
                aria-label={to ? `${label}: ${to.name}` : label}
                title={to?.name}
                className="w-9 h-9 grid place-items-center rounded-lg hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent press cursor-pointer disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Icon className="w-5 h-5" />
              </button>
            ))}
          </div>
        </div>
      </header>

      {sources.length > 2 && (
        <div role="group" aria-label="Reference source" className="flex flex-wrap gap-1 px-5 pt-4 sm:px-6">
          {sources.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={source === value}
              onClick={() => changeProfile({ source: value, query: '' })}
              className={'rounded-full px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-brand-primary cursor-pointer ' +
                (source === value ? 'bg-brand-primary text-white' : 'text-brand-primary hover:bg-brand-surface')}>
              {label}
            </button>
          ))}
        </div>
      )}
      {showBook && !!data?.sections.length && (
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4 sm:px-6">
          <input type="search" dir="auto" aria-label="Find in Boericke profile"
            placeholder="Find a section or words in Boericke" value={query}
            onChange={event => changeProfile({ query: event.target.value })}
            onKeyDown={event => { if (event.key === 'Escape') changeProfile({ query: '' }); }}
            className={fieldClass + ' min-w-0 flex-[1_1_14rem] rounded-lg px-3 py-2 text-sm'} />
          {contents.length > 1 && (
            <select aria-label="Jump to profile section" value=""
              className="min-w-0 max-w-full rounded-lg border border-border-field bg-white p-2 text-sm sm:max-w-48"
              onChange={event => jumpToSection(event.target.value)}>
              <option value="" disabled>Jump to section</option>
              {contents.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          )}
          {filtering && (
            <>
              <button type="button" className="text-sm font-semibold text-brand-primary" onClick={() => changeProfile({query: ''})}>Clear</button>
              <p role="status" className="w-full text-xs text-content-secondary">
                {result.problem ?? (all.length ? all.length + ' of ' + data.sections.length + ' sections' : 'No matching sections. Try a heading or fewer words.')}
              </p>
            </>
          )}
        </div>
      )}
      <div className="p-5 sm:p-6 xl:grid xl:grid-cols-[minmax(0,1fr)_132px] xl:gap-8">
        <div
          ref={contentRef}
          key={String(isLoading)}
          className={`min-w-0 ${hasWaited && !isLoading ? 'content-enter' : ''}`}
        >
          {showClarke && (
            <section id="section-clarke" className="scroll-mt-60 mb-5 rounded-lg bg-brand-surface p-4 text-sm">
              <h2 className="font-semibold">J. H. Clarke{medicine.clarkePage ? ', volume I, p. ' + medicine.clarkePage : ', 1925 edition index'}</h2>
              <p className="mt-1 italic">A Dictionary of Practical Materia Medica {medicine.clarkePage && '(1900)'}</p>
              {medicine.source === 'clarke' && (
                <p className="mt-2 text-content-secondary">
                  Index entry only. The abbreviation is from the 1904 Clinical Repertory.
                  No description or symptom references are linked here.
                </p>
              )}
            </section>
          )}
          {showBook && isLoading && <ReferenceLoading rows={9} />}
          {showBook && error && <ReferenceError message={error} onRetry={retry} />}
          {showBook && data && data.sections.length === 0 && (
            <ReferenceEmpty>
              {isBookLoaded
                ? 'No description is available for this medicine.'
                : 'Boericke’s text has not been loaded on this computer yet.'}
            </ReferenceEmpty>
          )}

          {introduction && (
            <p id={introduction.id} className="scroll-mt-60 max-w-[75ch] text-base leading-relaxed">
              <BookText body={introduction.body} terms={terms} />
            </p>
          )}

          {modalities && (
            <section
              id="section-modalities"
              data-title="Modalities"
              aria-label="Worse and better"
              className="mt-5 scroll-mt-60 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {modalities.worse && (
                <div className="rounded-xl bg-reaction-aggravated-container p-4">
                  <h2 className="text-sm font-bold text-reaction-aggravated">Worse from</h2>
                  <p className="mt-1 text-sm leading-relaxed">
                    <MarkedText text={modalities.worse} terms={terms} />
                  </p>
                </div>
              )}
              {modalities.better && (
                <div className="rounded-xl bg-reaction-improved-container p-4">
                  <h2 className="text-sm font-bold text-reaction-improved">Better from</h2>
                  <p className="mt-1 text-sm leading-relaxed">
                    <MarkedText text={modalities.better} terms={terms} />
                  </p>
                </div>
              )}
            </section>
          )}

          {others.map((section) => (
            <section
              key={section.id}
              id={section.id}
              data-title={section.title}
              className={`${sectionClass} max-w-[80ch]`}
            >
              <h2 className={headingClass}>
                <MarkedText text={section.label} terms={terms} />
                {section.label !== section.title && (
                  <span className="ml-2 text-xs font-normal text-content-secondary">Original heading: {section.title}</span>
                )}
              </h2>
              {section.title === 'Relationship' ? (
                <Relationship body={section.body} terms={terms} />
              ) : (
                <p className="mt-1.5 pl-[11px] text-sm leading-relaxed">
                  <BookText body={section.body} terms={terms} />
                </p>
              )}
            </section>
          ))}

          {all.length > 0 && <p className="mt-6 text-xs text-content-secondary">William Boericke, Materia Medica</p>}
          {showKent && (
            <section id="section-kent" className={sectionClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={headingClass}>Kent references</h2>
                <GradeSelect value={profile.grade ?? (kentOnly ? 'all' : '3')}
                  onChange={grade => changeProfile({ grade })} />
              </div>
              <p className="mt-1 pl-[11px] text-xs text-content-secondary">
                J. T. Kent, Repertory. Grades reflect the historical text.
              </p>
              <MedicineSymptomsSection code={medicine.code} allGrades={kentOnly} />
            </section>
          )}
        </div>

        {contents.length > 2 && <PageContents key={contents.length} sections={contents} />}
      </div>
    </article>
  );
};

/** "Compare", "Antidotes" and so on, each beside the medicines it lists. */
const Relationship: React.FC<{ body: string; terms: readonly SearchTerm[] }> = ({
  body,
  terms,
}) => (
  <div className="mt-1.5 pl-[11px] flex flex-col gap-1.5 text-sm leading-relaxed">
    {splitRelationship(body).map((part, index) => (
      <p key={index}>
        {part.label && <span className="font-bold">{part.label}: </span>}
        <BookText body={part.body} terms={terms} isRelationship />
      </p>
    ))}
  </div>
);

function jumpToSection(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  section.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/** The sections of the page, marking the one being read. */
const PageContents: React.FC<{ sections: PageSection[] }> = ({ sections }) => {
  const [current, setCurrent] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Keeps the marker in view on a low screen, without moving the page itself.
  useEffect(() => {
    const nav = navRef.current;
    const marked = nav?.querySelector<HTMLElement>('[aria-current]');
    if (!nav || !marked) return;
    const above = marked.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (above < 0 || above + marked.offsetHeight > nav.clientHeight) {
      nav.scrollTop += above - nav.clientHeight / 2;
    }
  }, [current]);

  const ids = sections.map(({ id }) => id).join(' ');
  useEffect(() => {
    // The strip of the page just under the fixed header.
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        if (entered) setCurrent(entered.target.id);
      },
      { rootMargin: '-240px 0px -55% 0px' }
    );
    for (const id of ids.split(' ')) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [ids]);

  return (
    <nav
      aria-label="On this page"
      ref={navRef}
      className="hidden xl:block sticky top-60 self-start max-h-[calc(100vh-16rem)] overflow-y-auto [scrollbar-width:none]"
    >
      <ul className="flex flex-col">
        {sections.map(({ id, title }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={current === id ? 'location' : undefined}
              onClick={() => jumpToSection(id)}
              className={`w-full text-left px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary ${
                current === id
                  ? 'bg-brand-primary-container text-brand-primary-dark font-bold'
                  : 'text-content-secondary font-medium hover:bg-brand-surface'
              }`}
            >
              {title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};
