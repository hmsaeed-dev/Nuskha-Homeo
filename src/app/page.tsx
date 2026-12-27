'use client';

import React, { useRef, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PatientSearchBar } from '@/components/patients/PatientSearchBar';
import { HistoryTimelineRail } from '@/components/history/HistoryTimelineRail';
import { UnfinishedConsultations } from '@/components/opd/UnfinishedConsultations';
import { ConsultationComposer } from '@/components/opd/ConsultationComposer';
import { usePatientsContext } from '@/context/PatientsContext';
import { PatientSkeleton } from '@/components/opd/PatientSkeleton';
import { ReferenceError } from '@/components/medicines/ReferenceMessage';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import type { PatientSummary } from '@/types';
import { isDialogOpen } from '@/utils/dialog';
import { useOpdKeyboardNavigation } from '@/hooks/useOpdKeyboardNavigation';

export default function OpdPage() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  useOpdKeyboardNavigation({ searchInputRef });

  const {
    patients,
    selectedPatient,
    selectedPatientId,
    setSelectedPatientId,
    openPatientError,
    retryOpenPatient,
    searchQuery,
    setSearchQuery,
    saveConsultation,
    isLoading,
    error,
    refreshPatients,
    openNewPatient,
    setFocusedVisitId,
  } = usePatientsContext();

  // Coming back from another page, the page itself already fades in.
  const [hasWaited] = useState(isLoading);

  // Focus search input on Alt+S or '/' when on OPD page
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isDialogOpen()) return;
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isInputFocused =
        targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select';

      if (
        (e.altKey && (e.key === 's' || e.key === 'S')) ||
        (!isInputFocused && e.key === '/')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openPatient = (patient: PatientSummary) => {
    setSelectedPatientId(patient.id);
    setFocusedVisitId(null);
    setSearchQuery('');
    window.scrollTo({ top: 0 });
  };

  // With nobody selected, the doctor can start typing straight away
  const isWaitingForPatient = !isLoading && !error && !selectedPatientId;
  useEffect(() => {
    if (isWaitingForPatient && !isDialogOpen()) searchInputRef.current?.focus();
  }, [isWaitingForPatient]);

  // Wrap save consultation to refocus search only after successful database save
  const handleSaveConsultation = async (
    data: Parameters<typeof saveConsultation>[0]
  ) => {
    const saved = await saveConsultation(data);
    if (saved) {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      window.scrollTo({ top: 0 });
    }
    return saved;
  };

  if (isLoading) {
    return <BrandedLoader label="Opening today’s OPD workspace…" />;
  }

  if (error) {
    return (
      <main className="flex-1 p-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 shadow-xs flex flex-col gap-3 text-center">
          <div className="w-11 h-11 rounded-xl bg-reaction-aggravated-container text-reaction-aggravated flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-bold text-content-primary">
            Database connection unavailable
          </h2>
          <p className="text-sm text-content-secondary leading-relaxed">{error}</p>
          <Button variant="primary" className="mt-1" onClick={() => void refreshPatients()}>
            <RefreshCw className="w-4 h-4" />
            Retry
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main
      className={`isolate flex-1 p-4 sm:p-5 lg:p-6 flex flex-col gap-5 ${hasWaited ? 'content-enter' : ''}`}
    >
      <PatientSearchBar
        patients={patients}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        onSelectPatient={openPatient}
        onRegisterNew={() => openNewPatient(searchQuery)}
        inputRef={searchInputRef}
      />

      <UnfinishedConsultations
        patients={patients}
        currentPatientId={selectedPatientId}
        onOpen={openPatient}
      />

      {selectedPatient ? (
        <div
          key={selectedPatient.id}
          className="content-enter grid grid-cols-1 lg:grid-cols-[minmax(290px,1fr)_minmax(0,2fr)] gap-5 lg:gap-6 items-start"
        >
          <div data-opd-column="history" className="contents lg:block min-w-0">
            <HistoryTimelineRail patient={selectedPatient} />
          </div>
          <div data-opd-column="editor" className="min-w-0">
            <ConsultationComposer
              patient={selectedPatient}
              onSaveConsultation={handleSaveConsultation}
            />
          </div>
        </div>
      ) : openPatientError ? (
        <div className="rounded-2xl bg-white shadow-xs">
          <ReferenceError message={openPatientError} onRetry={retryOpenPatient} />
        </div>
      ) : selectedPatientId ? (
        <PatientSkeleton />
      ) : (
        <div className="content-enter flex-1 min-h-72 flex flex-col items-center justify-center gap-3 text-center">
          <span className="w-14 h-14 rounded-full bg-brand-primary-container text-brand-primary-dark flex items-center justify-center">
            <Stethoscope className="w-7 h-7" />
          </span>
          <h1 className="font-display text-xl font-bold text-content-primary">
            Who are you seeing?
          </h1>
          <p className="text-sm text-content-secondary">
            Type a name above to open their record or register them.
          </p>
        </div>
      )}
    </main>
  );
}
