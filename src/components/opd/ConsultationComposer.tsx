'use client';

import React, { useEffect, useCallback, useState, useRef } from 'react';
import { AnimatePresence } from 'motion/react';
import { RotateCcw, Plus, CheckCircle2, Printer, Trash2 } from 'lucide-react';
import { Button, fieldClass } from '@/components/ui/Button';
import { AmountInput } from '@/components/ui/AmountInput';
import { Notice } from '@/components/ui/Notice';
import { FeeStatus, PastVisit, Patient, ReactionType, PrescriptionItem } from '@/types';
import { useSettingsContext } from '@/context/SettingsContext';
import { printPrescription } from '@/utils/print';
import { playUiCue } from '@/utils/sound';
import { isUnusedPrescription } from '@/context/ConsultationDraftsContext';
import { useConsultationForm } from '@/hooks/useConsultationForm';
import { useRemedies } from '@/hooks/useRemedies';
import { ConfirmDialog } from '@/components/ui/modal';
import { FEE_STATUSES, FOLLOW_UP_REACTIONS } from '@/constants/vocab';
import { Collapse } from '@/components/motion';
import { StatefulButton } from '@/components/ui/StatefulButton';
import { useActionStatus } from '@/hooks/useActionStatus';
import { isDialogOpen } from '@/utils/dialog';
import { ReactionSelector } from './ReactionSelector';
import { PrescriptionRow } from './PrescriptionRow';
import { CourseDurationSelector } from './CourseDurationSelector';

/** Returns what still needs attention before saving, or null when complete. */
function findProblem(input: {
  reaction: ReactionType | null;
  symptoms: string;
  prescriptions: PrescriptionItem[];
  fee: number;
}): string | null {
  if (!input.reaction) return "Choose the patient's reaction (keys 1–3).";
  if (!input.symptoms.trim() && input.prescriptions.length === 0) {
    return 'Enter observations or at least one medicine.';
  }
  if (!Number.isFinite(input.fee) || input.fee < 0) return 'Enter a valid fee.';
  return null;
}

/** The name field of a row. A row just removed is still closing, and is skipped. */
const remedyFieldSelector = (index: number) =>
  `[data-present] [data-prescription-index="${index}"][data-prescription-field="remedy"]`;

interface ConsultationComposerProps {
  patient: Patient;
  onSaveConsultation: (consultationData: {
    reaction: ReactionType;
    symptoms: string;
    prescriptions: PrescriptionItem[];
    durationDays: number;
    fee: number;
    feeStatus: FeeStatus;
    idempotencyKey?: string;
  }) => Promise<PastVisit | undefined>;
}

export const ConsultationComposer: React.FC<ConsultationComposerProps> = ({
  patient,
  onSaveConsultation,
}) => {
  const { clinicConfig, audioChimeEnabled, singleKeyShortcutsEnabled } = useSettingsContext();
  const { remedies, hasFailed: isRemedyListUnavailable } = useRemedies();
  const { status: saveStatus, start, succeed, fail } = useActionStatus();
  const [saveError, setSaveError] = useState<{
    message: string;
    /** What the form held when it was refused. The message goes once that changes. */
    form?: readonly unknown[];
  } | null>(null);
  const [savedVisit, setSavedVisit] = useState<PastVisit | null>(null);
  const inFlightRef = useRef(false);

  const {
    openVisit,
    isFirstVisit,
    hasContent,
    reaction,
    setReaction,
    symptoms,
    setSymptoms,
    durationDays,
    setDurationDays,
    prescriptions,
    fee,
    setFee,
    feeStatus,
    setFeeStatus,
    activeRemedySearchIndex,
    setActiveRemedySearchIndex,
    handleRepeatLastRx,
    handleAddRemedy,
    handleRemoveRemedy,
    handleUpdateRemedy,
    resetForm,
    getIdempotencyKey,
  } = useConsultationForm({ patient });

  // Say so when the form opens with earlier unsaved work already in it.
  const [isRestored, setIsRestored] = useState(hasContent);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);

  const handleDiscard = () => {
    resetForm();
    setSaveError(null);
    setIsRestored(false);
    setIsDiscardOpen(false);
  };

  // The form mounts when a patient is opened. A first visit starts at
  // observations; a follow-up starts on the form so keys 1-3 set the reaction.
  const sectionRef = useRef<HTMLElement>(null);
  const symptomsRef = useRef<HTMLTextAreaElement>(null);
  const focusOnOpenRef = useRef(isFirstVisit);
  useEffect(() => {
    const target = focusOnOpenRef.current ? symptomsRef.current : sectionRef.current;
    target?.focus({ preventScroll: true });
  }, []);

  const handleSave = useCallback(async () => {
    if (inFlightRef.current) return;

    // Rows the doctor never filled in are not part of the prescription.
    const filledPrescriptions = prescriptions.filter((rx) => !isUnusedPrescription(rx));
    const problem = findProblem({
      reaction,
      symptoms,
      prescriptions: filledPrescriptions,
      fee,
    });
    if (problem || !reaction) {
      setSavedVisit(null);
      setSaveError(
        problem ? { message: problem, form: [reaction, symptoms, prescriptions, fee] } : null
      );
      playUiCue('error', audioChimeEnabled);
      return;
    }

    inFlightRef.current = true;
    start();
    setSaveError(null);

    try {
      const visit = await onSaveConsultation({
        reaction,
        symptoms,
        prescriptions: filledPrescriptions,
        durationDays,
        fee,
        feeStatus,
        idempotencyKey: getIdempotencyKey(),
      });

      resetForm();
      setIsRestored(false);
      setSavedVisit(visit ?? null);
      succeed();
      playUiCue('save', audioChimeEnabled);
    } catch (err) {
      fail();
      setSaveError({
        message: err instanceof Error ? err.message : 'Failed to save consultation.',
      });
      playUiCue('error', audioChimeEnabled);
    } finally {
      inFlightRef.current = false;
    }
  }, [
    onSaveConsultation,
    audioChimeEnabled,
    reaction,
    symptoms,
    prescriptions,
    durationDays,
    fee,
    feeStatus,
    resetForm,
    getIdempotencyKey,
    start,
    succeed,
    fail,
  ]);

  const handleAddRemedyWithFocus = useCallback(() => {
    const nextIndex = prescriptions.length;
    handleAddRemedy();
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(
          remedyFieldSelector(nextIndex)
        )
        ?.focus();
    });
  }, [handleAddRemedy, prescriptions.length]);

  const handleRemoveRemedyWithFocus = useCallback(
    (index: number) => {
      handleRemoveRemedy(index);
      const nextIndex = index < prescriptions.length - 1 ? index : index - 1;
      requestAnimationFrame(() => {
        if (nextIndex >= 0) {
          document
            .querySelector<HTMLElement>(
              remedyFieldSelector(nextIndex)
            )
            ?.focus();
        } else {
          document
            .querySelector<HTMLElement>(
              '[data-opd-focusable][title*="Add Medicine"]'
            )
            ?.focus();
        }
      });
    },
    [handleRemoveRemedy, prescriptions.length]
  );

  // Global & OPD Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isDialogOpen()) return;
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isInputFocused =
        targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select';

      // 1. Ctrl + Enter (or Cmd + Enter): Save & Next
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSave();
        return;
      }

      // 2. Alt + R: Repeat Previous Prescription
      if (e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleRepeatLastRx();
        return;
      }

      // 3. Alt + A: Add Medicine Row
      if (e.altKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        handleAddRemedyWithFocus();
        return;
      }

      // 4. Reactions: Keys [1] to [3] strictly matching the visible UI order
      const reactionKeys: Record<string, ReactionType> = Object.fromEntries(
        FOLLOW_UP_REACTIONS.map((reaction) => [reaction.shortcut, reaction.value])
      ) as Record<string, ReactionType>;

      if (!isFirstVisit && e.key in reactionKeys) {
        const isAllowed = singleKeyShortcutsEnabled ? (!isInputFocused || e.altKey) : e.altKey;
        if (isAllowed) {
          e.preventDefault();
          setReaction(reactionKeys[e.key]);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const handleCustomSave = () => {
      void handleSave();
    };
    window.addEventListener('nuskha:save-consultation', handleCustomSave);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('nuskha:save-consultation', handleCustomSave);
    };
  }, [handleSave, handleRepeatLastRx, handleAddRemedyWithFocus, setReaction, isFirstVisit, singleKeyShortcutsEnabled]);

  const canRepeat = (patient.pastVisits[0]?.prescriptions.length ?? 0) > 0;
  const currentForm = [reaction, symptoms, prescriptions, fee];
  const visibleError =
    saveError && (saveError.form?.every((value, i) => value === currentForm[i]) ?? true)
      ? saveError.message
      : null;

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={`Consultation for ${patient.fullName}`}
      className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs flex flex-col gap-5 sm:gap-6 focus:outline-none"
    >
      {/* Top Consultation Header */}
      <div>
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex flex-col">
            <h2 className="font-display text-xl font-bold text-content-primary">
              Consultation
            </h2>
            <span className="text-sm font-bold text-brand-primary">
              {isFirstVisit
                ? 'First visit'
                : `Visit ${openVisit ? patient.totalVisits : patient.totalVisits + 1}`}
            </span>
          </div>

          {/* Repeat Last Button */}
          {canRepeat && (
            <Button
              variant="quiet"
              size="sm"
              className="-mr-3.5"
              onClick={handleRepeatLastRx}
              data-opd-focusable
              title="Copy the last visit's medicines (Alt+R)"
            >
              <RotateCcw className="w-4 h-4" />
              Repeat last
            </Button>
          )}
        </div>

        <AnimatePresence initial={false}>
          {isRestored && hasContent && (
            <Collapse key="restored" className="pt-5">
              <Notice
                tone="warning"
                action={
                  <Button size="sm" onClick={() => setIsDiscardOpen(true)} data-opd-focusable>
                    Discard
                  </Button>
                }
              >
                Continuing an unfinished consultation
              </Notice>
            </Collapse>
          )}
        </AnimatePresence>
      </div>

      {/* 1. Reaction to the previous remedy (keys 1-3). A first visit has none. */}
      {!isFirstVisit && (
        <ReactionSelector
          currentReaction={reaction}
          onSelectReaction={setReaction}
        />
      )}

      {/* 2. Symptoms */}
      <div className="flex flex-col gap-2">
        <label htmlFor="complaints" className="font-display text-base font-bold text-content-primary">
          Observations
        </label>
        <textarea
          id="complaints"
          ref={symptomsRef}
          data-opd-focusable
          rows={3}
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder="Symptoms, modalities and complaints (Ctrl+Enter to save)"
          className={`${fieldClass} px-3.5 py-2.5 rounded-xl text-sm leading-relaxed font-medium resize-none`}
        />
      </div>

      {/* 3. Prescription: medicine, potency and form */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-display text-base font-bold text-content-primary">
            Prescriptions
          </span>
          <Button
            variant="quiet"
            size="sm"
            className="-mr-3.5"
            onClick={handleAddRemedyWithFocus}
            data-opd-focusable
            title="Add a medicine (Alt+A)"
          >
            <Plus className="w-4 h-4" />
            Add medicine
          </Button>
        </div>

        {/* Each row carries its own space below, so it closes along with the row. */}
        <div className="-mb-3">
          <AnimatePresence initial={false}>
            {prescriptions.map((prescriptionItem, idx) => (
              <Collapse key={prescriptionItem.id} className="pb-3">
                <PrescriptionRow
                  index={idx}
                  prescription={prescriptionItem}
                  remedies={remedies}
                  isRemedyListUnavailable={isRemedyListUnavailable}
                  isSearchActive={activeRemedySearchIndex === idx}
                  onOpenSearch={() => setActiveRemedySearchIndex(idx)}
                  onCloseSearch={() => setActiveRemedySearchIndex(null)}
                  onUpdateField={(field, value) => handleUpdateRemedy(idx, field, value)}
                  onRemove={() => handleRemoveRemedyWithFocus(idx)}
                />
              </Collapse>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* 4. Course duration beside the fee */}
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px] gap-x-8 gap-y-5">
        <CourseDurationSelector
          durationDays={durationDays}
          availableDurations={clinicConfig.availableCourseDurations}
          onChangeDuration={setDurationDays}
        />

        <div className="flex flex-col gap-2">
          <label htmlFor="fee" className="font-display text-base font-bold text-content-primary">
            Fee ({clinicConfig.currency})
          </label>
          <AmountInput
            id="fee"
            data-opd-focusable
            value={fee}
            onValueChange={setFee}
            className={`${fieldClass} h-11 px-3.5 rounded-xl text-base font-bold tabular-nums`}
          />
          <div
            role="group"
            aria-label="Fee status"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-brand-surface-subtle border border-border-subtle"
          >
            {FEE_STATUSES.map((status) => {
              const isSelected = feeStatus === status.value;
              return (
                <button
                  key={status.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setFeeStatus(status.value)}
                  data-opd-focusable
                  className={`h-9 rounded-lg text-xs font-bold press cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                    isSelected
                      ? status.badgeClass
                      : 'border border-transparent text-content-secondary hover:bg-white'
                  }`}
                >
                  {status.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Save */}
      <div>
        <AnimatePresence initial={false}>
          {visibleError && (
            <Collapse key="error" className="pb-3">
              <Notice tone="error">{visibleError}</Notice>
            </Collapse>
          )}
          {/* Stays until the next consultation is started, so there is time to print. */}
          {savedVisit && !visibleError && !hasContent && (
            <Collapse key="saved" className="pb-3">
              <Notice
                tone="success"
                action={
                  savedVisit.prescriptions.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => printPrescription(patient, savedVisit, clinicConfig)}
                      data-opd-focusable
                    >
                      <Printer className="w-4 h-4" />
                      Print prescription
                    </Button>
                  )
                }
              >
                Consultation saved for {patient.fullName}.
              </Notice>
            </Collapse>
          )}
        </AnimatePresence>
        <StatefulButton
          variant="primary"
          size="lg"
          status={saveStatus}
          loadingLabel="Saving…"
          successLabel="Saved"
          errorLabel="Not saved"
          onClick={() => void handleSave()}
          data-opd-focusable
          className="w-full [--press-scale:0.99]"
          title="Save and go to the next patient (Ctrl+Enter)"
        >
          Save
          <CheckCircle2 className="w-5 h-5" />
        </StatefulButton>
      </div>

      <ConfirmDialog
        isOpen={isDiscardOpen}
        onClose={() => setIsDiscardOpen(false)}
        onConfirm={handleDiscard}
        icon={Trash2}
        title="Discard this consultation?"
        subtitle={patient.fullName}
        message="Everything entered here and not saved will be cleared. Saved visits are not affected."
        confirmLabel="Discard"
      />
    </section>
  );
};
