'use client';

import React from 'react';
import { useReference } from '@/hooks/useReference';
import { MedicineSymptoms } from '@/types/medicines';
import { moveThroughList } from '@/utils/listKeys';
import { useMedicineReference } from './ReferenceContext';
import { ReferenceError, ReferenceLoading, referenceRowClass } from './ReferenceMessage';

/** The way from a medicine back to Kent: its symptom references, by body part. */
export const MedicineSymptomsSection: React.FC<{ code: string; allGrades: boolean }> = ({ code, allGrades }) => {
  const { followToSymptom, kentChapter, onKentChapterChange, profile } = useMedicineReference();
  const grade = profile.grade ?? (allGrades ? 'all' : '3');
  const { data, error, isLoading, retry } = useReference<MedicineSymptoms[]>(
    `/api/medicines/${encodeURIComponent(code)}/symptoms?grade=${grade}`
  );

  if (isLoading) return <ReferenceLoading rows={2} />;
  if (error) return <ReferenceError message={error} onRetry={retry} />;
  if (!data || data.length === 0) {
    return (
      <p className="mt-1.5 pl-[11px] text-sm text-content-secondary">
        {grade === 'all' ? 'No linked symptoms are loaded.' : `No grade ${grade} references. Try all grades.`}
      </p>
    );
  }

  const open = data.find(({ chapter }) => chapter === kentChapter);
  return (
    <div className="mt-3 pl-[11px]">
      <div role="group" aria-label="Body part" className="flex flex-wrap gap-1.5">
        {data.map(({ chapter, symptoms }) => {
          const isOpen = chapter === kentChapter;
          return (
            <button
              key={chapter}
              type="button"
              aria-expanded={isOpen}
              onClick={() => onKentChapterChange(isOpen ? null : chapter)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold press cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                isOpen
                  ? 'bg-brand-primary text-white'
                  : 'bg-brand-surface text-content-primary hover:bg-brand-surface-subtle'
              }`}
            >
              {chapter} <span className="font-mono opacity-80">{symptoms.length}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <ul
          key={open.chapter}
          data-list
          onKeyDown={moveThroughList}
          className="scroll-fade mt-3 max-h-80 overflow-y-auto"
        >
          {open.symptoms.map((symptom) => (
            <li key={symptom.id}>
              <button
                type="button"
                data-row
                onClick={() => followToSymptom(symptom)}
                className={`${referenceRowClass(false)} text-sm`}
              >
                {grade === 'all' && <span className="mr-2 text-xs font-semibold">Grade {symptom.grade}</span>}
                {symptom.path.slice(open.chapter.length + 3)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
