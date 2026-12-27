'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Phone,
  MapPin,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import { Patient } from '@/types';
import { formatCurrency } from '@/utils/formatters';
import { hasPrintableHistory, printHistory } from '@/utils/print';
import { prefersReducedMotion } from '@/utils/reducedMotion';
import { playUiCue } from '@/utils/sound';
import { usePatientsContext } from '@/context/PatientsContext';
import { useSettingsContext } from '@/context/SettingsContext';
import { PatientActions } from '@/components/patients/PatientActions';
import { Notice } from '@/components/ui/Notice';
import { StaggerItem } from '@/components/motion';
import { StatefulLabel } from '@/components/ui/StatefulButton';
import { useActionStatus } from '@/hooks/useActionStatus';
import { VisitCard } from './VisitCard';

interface HistoryTimelineRailProps {
  patient: Patient;
}

export const HistoryTimelineRail: React.FC<HistoryTimelineRailProps> = ({
  patient,
}) => {
  const { settlePatientDues, focusedVisitId, setFocusedVisitId } = usePatientsContext();
  const { audioChimeEnabled, clinicConfig } = useSettingsContext();
  const settling = useActionStatus();
  const [isSettledJustNow, setIsSettledJustNow] = useState(false);
  const [settleError, setSettleError] = useState<{ patientId: string; message: string } | null>(null);
  const historyScrollRef = useRef<HTMLDivElement>(null);

  // Bring a visit opened from Analytics into view.
  useEffect(() => {
    if (!focusedVisitId || !historyScrollRef.current) return;
    const card = Array.from(
      historyScrollRef.current.querySelectorAll<HTMLElement>('[data-visit-id]')
    ).find((el) => el.dataset.visitId === focusedVisitId);
    card?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    const timeout = setTimeout(() => setFocusedVisitId(null), 4000);
    return () => clearTimeout(timeout);
  }, [focusedVisitId, patient.id, setFocusedVisitId]);

  // Calculate outstanding dues for this patient
  const totalDue = useMemo(() => {
    return patient.pastVisits
      .filter((v) => v.feeStatus === 'Due')
      .reduce((sum, v) => sum + (v.fee || 0), 0);
  }, [patient.pastVisits]);

  // 1-Click Settle Dues handler
  const handleSettleDues = async () => {
    if (totalDue <= 0 || settling.status === 'loading') return;
    setSettleError(null);
    settling.start();
    try {
      await settlePatientDues(patient.id);
      playUiCue('settle', audioChimeEnabled);
      settling.succeed();
      setIsSettledJustNow(true);
      setTimeout(() => setIsSettledJustNow(false), 2500);
    } catch (err) {
      settling.fail();
      setSettleError({
        patientId: patient.id,
        message: err instanceof Error ? err.message : 'Failed to settle dues.',
      });
      playUiCue('error', audioChimeEnabled);
    }
  };

  return (
    <section className="contents lg:flex lg:flex-col lg:gap-5">
      {/* Patient Identity Banner (Unified Brand Hero Dark Green) */}
      <div
        className="rounded-2xl bg-brand-primary-dark text-white p-5 shadow-xs flex flex-col gap-4 shrink-0"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              {patient.fullName}
            </h1>

            <div
              className="text-xs text-white/90 flex items-center gap-2 flex-wrap mt-0.5"
            >
              <span className="font-semibold text-white">
                {patient.relationType} {patient.relativeName}
              </span>
              <span>·</span>
              <span
                className="px-2 py-0.5 rounded-md text-xs font-bold bg-white/20 border border-white/25 text-white"
              >
                {patient.age} Y
              </span>
            </div>
          </div>

          <PatientActions patient={patient} />
        </div>

        {/* Secondary Contact Bar */}
        <div className="flex items-center gap-4 text-xs text-white/90 font-medium pt-1 flex-wrap">
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-brand-dark-accent" />
            {patient.locality}
          </span>
          {patient.phone && (
            <span className="flex items-center gap-1.5 font-mono">
              <Phone className="w-3.5 h-3.5 text-brand-dark-accent" />
              {patient.phone}
            </span>
          )}
        </div>

        {/* 1-Click Settle Dues Action on Patient Banner */}
        {totalDue > 0 ? (
          <button
            type="button"
            onClick={() => void handleSettleDues()}
            disabled={settling.status === 'loading'}
            className="self-start inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-reaction-stable-container hover:bg-white text-reaction-stable font-bold text-xs press cursor-pointer content-enter focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            title={`Mark ${formatCurrency(totalDue, clinicConfig.currency)} as paid`}
          >
            <StatefulLabel status={settling.status} loadingLabel="Settling…">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Settle Due: {formatCurrency(totalDue, clinicConfig.currency)}
            </StatefulLabel>
          </button>
        ) : isSettledJustNow ? (
          <span
            role="status"
            className="self-start inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-reaction-improved-container text-reaction-improved font-bold text-xs content-enter"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Dues cleared</span>
          </span>
        ) : null}
      </div>

      {settleError?.patientId === patient.id && (
        <Notice tone="error">Dues were not settled. {settleError.message}</Notice>
      )}

      {/* Past visits. On a narrow screen the consultation form comes before them. */}
      <div className="order-1 lg:order-none min-w-0 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-content-primary">
            History
            {patient.pastVisits.length > 0 && (
              <span className="ml-2 font-sans text-xs font-medium tabular-nums text-content-secondary">
                {patient.pastVisits.length} {patient.pastVisits.length === 1 ? 'visit' : 'visits'}
              </span>
            )}
          </h2>
          {hasPrintableHistory(patient) && (
            <button
              type="button"
              onClick={() => printHistory(patient, clinicConfig)}
              className="-mr-2.5 inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-semibold text-brand-primary hover:bg-brand-primary-container press cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Printer className="w-3.5 h-3.5" />
              Print history
            </button>
          )}
        </div>

        <div ref={historyScrollRef}>
          {patient.pastVisits.length === 0 ? (
            <p className="rounded-2xl bg-white shadow-xs px-5 py-10 text-center text-sm text-content-secondary">
              No past visits
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {/* A visit saved just now comes in above; the others make room. */}
              <AnimatePresence initial={false}>
                {patient.pastVisits.map((visit, index) => (
                  <StaggerItem key={visit.id} index={index} layoutKey={patient.pastVisits.length}>
                    <VisitCard
                      visit={visit}
                      visitNumber={patient.pastVisits.length - index}
                      currency={clinicConfig.currency}
                      patient={patient}
                      isFocused={visit.id === focusedVisitId}
                      isLatest={index === 0}
                    />
                  </StaggerItem>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
