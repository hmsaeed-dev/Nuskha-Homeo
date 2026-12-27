import { useState, useEffect, useCallback, useRef } from 'react';
import { Patient, PatientSummary, PastVisit, ReactionType, PrescriptionItem } from '@/types';
import { useSettingsContext } from '@/context/SettingsContext';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (payload as { error?: string })?.error ||
      `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return payload as T;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** The part of an open record that the patient list keeps. */
function toSummary(patient: Patient): PatientSummary {
  const summary: PatientSummary & { pastVisits?: PastVisit[] } = { ...patient };
  delete summary.pastVisits;
  return summary;
}

/** What is known of the chosen patient's record. Null while it is being read. */
type OpenRecord = { patient: Patient; error: null } | { patient: null; error: string } | null;

export function usePatients() {
  const { clinicConfig } = useSettingsContext();

  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [selectedPatientId, setSelectedId] = useState<string>('');
  // Only the chosen patient's history is held. The consultation form tells a
  // first visit from a follow-up by it, so it must never open without it.
  const [openRecord, setOpenRecord] = useState<OpenRecord>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [todayCount, setTodayCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  // Load failures only: pages replace themselves with an error screen when this
  // is set. Failed writes are thrown to the calling form so typed work survives.
  const [error, setError] = useState<string | null>(null);

  // The same choice as selectedPatientId, readable once a request has finished.
  const selectedIdRef = useRef('');
  // Numbers each read of the open record, so an older answer never replaces a newer one.
  const readNumberRef = useRef(0);

  /** Puts a patient confirmed by the server in the list and, if chosen, on screen. */
  const showPatient = useCallback((patient: Patient) => {
    setPatients((prev) =>
      prev.map((item) => (item.id === patient.id ? toSummary(patient) : item))
    );
    if (selectedIdRef.current === patient.id) setOpenRecord({ patient, error: null });
  }, []);

  /** Reads a record afresh. If that fails, one already on screen stays there. */
  const readPatient = useCallback(
    async (patientId: string) => {
      const readNumber = ++readNumberRef.current;
      const isCurrent = () => readNumber === readNumberRef.current;
      try {
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`, {
          cache: 'no-store',
        });
        const { patient } = await parseJsonOrThrow<{ patient: Patient }>(res);
        if (isCurrent()) showPatient(patient);
      } catch (err) {
        console.error('Reading the patient failed:', err);
        if (!isCurrent() || selectedIdRef.current !== patientId) return;
        const error = errorMessage(err, 'Failed to open this patient.');
        setOpenRecord((prev) => (prev?.patient ? prev : { patient: null, error }));
      }
    },
    [showPatient]
  );

  /** After a write. Someone else may have been opened since; they are left alone. */
  const revalidateInBackground = useCallback(
    (patientId: string) => {
      if (selectedIdRef.current === patientId) void readPatient(patientId);
    },
    [readPatient]
  );

  const setSelectedPatientId = useCallback(
    (patientId: string) => {
      if (patientId === selectedIdRef.current) return;
      selectedIdRef.current = patientId;
      readNumberRef.current++; // Whatever is still on its way is for someone else.
      setSelectedId(patientId);
      setOpenRecord(null);
      if (patientId) void readPatient(patientId);
    },
    [readPatient]
  );

  const retryOpenPatient = useCallback(() => {
    if (!selectedIdRef.current) return;
    setOpenRecord(null);
    void readPatient(selectedIdRef.current);
  }, [readPatient]);

  const applyFetchedData = useCallback(
    (data: { patients: PatientSummary[]; todayCount: number }) => {
      setPatients(data.patients);
      setTodayCount(data.todayCount);
      const selectedId = selectedIdRef.current;
      if (selectedId && !data.patients.some((p) => p.id === selectedId)) {
        setSelectedPatientId('');
      }
    },
    [setSelectedPatientId]
  );

  const refreshPatients = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await fetch('/api/patients', { cache: 'no-store' });
      const data = await parseJsonOrThrow<{
        patients: PatientSummary[];
        todayCount: number;
      }>(res);
      applyFetchedData(data);
    } catch (err) {
      if (!silent) {
        setError(errorMessage(err, 'Failed to load patients from database.'));
      }
      throw err;
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [applyFetchedData]);

  useEffect(() => {
    let active = true;

    fetch('/api/patients', { cache: 'no-store' })
      .then((res) =>
        parseJsonOrThrow<{ patients: PatientSummary[]; todayCount: number }>(res)
      )
      .then((data) => {
        if (!active) return;
        setError(null);
        applyFetchedData(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorMessage(err, 'Failed to load patients from database.'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyFetchedData]);

  // No fallback: OPD stays empty until the doctor chooses a patient.
  const selectedPatient = openRecord?.patient ?? null;
  const openPatientError = openRecord?.error ?? null;

  const registerPatient = useCallback(
    async (
      newPatientData: Omit<Patient, 'id' | 'pastVisits'> & { initialFee: number }
    ): Promise<Patient> => {
      setIsSaving(true);
      try {
        const res = await fetch('/api/patients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: newPatientData.fullName,
            relationType: newPatientData.relationType,
            relativeName: newPatientData.relativeName,
            age: newPatientData.age,
            gender: newPatientData.gender,
            phone: newPatientData.phone,
            locality: newPatientData.locality,
            initialFee: newPatientData.initialFee,
          }),
        });

        const { patient, todayCount: nextTodayCount } = await parseJsonOrThrow<{
          patient: Patient;
          todayCount?: number;
        }>(res);

        setPatients((prev) => [toSummary(patient), ...prev.filter((p) => p.id !== patient.id)]);
        // Chosen here without reading the record: the server has just sent it.
        selectedIdRef.current = patient.id;
        readNumberRef.current++;
        setSelectedId(patient.id);
        setOpenRecord({ patient, error: null });
        if (typeof nextTodayCount === 'number') {
          setTodayCount(nextTodayCount);
        }
        // The POST returns a canonical patient, but revalidate to pick up any
        // server-derived labels/derived fields without hand-maintaining them.
        revalidateInBackground(patient.id);
        return patient;
      } finally {
        setIsSaving(false);
      }
    },
    [revalidateInBackground]
  );

  const saveConsultation = useCallback(
    async (data: {
      reaction: ReactionType;
      symptoms: string;
      prescriptions: PrescriptionItem[];
      durationDays?: number;
      fee: number;
      feeStatus: 'Paid' | 'Free' | 'Due';
      idempotencyKey?: string;
    }): Promise<PastVisit | undefined> => {
      if (!selectedPatient) return undefined;

      const targetId = selectedPatient.id;
      setIsSaving(true);
      try {
        const idempotencyKey =
          data.idempotencyKey ||
          (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`);

        const res = await fetch(`/api/patients/${encodeURIComponent(targetId)}/visits`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            reaction: data.reaction,
            symptoms: data.symptoms,
            prescriptions: data.prescriptions,
            durationDays: data.durationDays ?? clinicConfig.defaultCourseDays,
            fee: data.fee,
            feeStatus: data.feeStatus,
            idempotencyKey,
          }),
        });

        const { visit, todayCount: nextTodayCount } = await parseJsonOrThrow<{
          visit: PastVisit;
          todayCount: number;
        }>(res);

        // Patch with the server's visit. It may be today's registration visit,
        // now completed, in which case it replaces the existing entry.
        const isNewVisit = !selectedPatient.pastVisits.some((v) => v.id === visit.id);
        const withVisit = <T extends PatientSummary>(patient: T): T =>
          isNewVisit
            ? {
                ...patient,
                totalVisits: patient.totalVisits + 1,
                lastVisitDate: visit.date,
                lastVisitClinicDate: visit.clinicDate ?? patient.lastVisitClinicDate,
              }
            : patient;
        setPatients((prev) =>
          prev.map((patient) => (patient.id === targetId ? withVisit(patient) : patient))
        );
        setOpenRecord((prev) => {
          // Closed, or opened again since and perhaps read with this visit in it.
          if (prev?.patient !== selectedPatient) return prev;
          const { pastVisits } = selectedPatient;
          return {
            error: null,
            patient: {
              ...withVisit(selectedPatient),
              pastVisits: isNewVisit
                ? [visit, ...pastVisits]
                : pastVisits.map((v) => (v.id === visit.id ? visit : v)),
            },
          };
        });
        setTodayCount(nextTodayCount);
        revalidateInBackground(targetId);
        return visit;
      } finally {
        setIsSaving(false);
      }
    },
    [clinicConfig.defaultCourseDays, revalidateInBackground, selectedPatient]
  );

  const updatePatient = useCallback(
    async (updatedPatient: Patient): Promise<Patient> => {
      setIsSaving(true);
      try {
        const res = await fetch(`/api/patients/${encodeURIComponent(updatedPatient.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: updatedPatient.fullName,
            relationType: updatedPatient.relationType,
            relativeName: updatedPatient.relativeName,
            age: updatedPatient.age,
            gender: updatedPatient.gender,
            phone: updatedPatient.phone,
            locality: updatedPatient.locality,
          }),
        });

        const { patient } = await parseJsonOrThrow<{ patient: Patient }>(res);
        showPatient(patient);
        revalidateInBackground(patient.id);
        return patient;
      } finally {
        setIsSaving(false);
      }
    },
    [revalidateInBackground, showPatient]
  );

  const settlePatientDues = useCallback(
    async (patientId: string): Promise<void> => {
      setIsSaving(true);
      try {
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/settle-dues`, {
          method: 'POST',
        });
        const { patient } = await parseJsonOrThrow<{ patient: Patient }>(res);

        // The server returns the canonical patient so editedAt and feeStatus
        // cannot drift between client and database.
        showPatient(patient);
        revalidateInBackground(patient.id);
      } finally {
        setIsSaving(false);
      }
    },
    [revalidateInBackground, showPatient]
  );

  const deletePatient = useCallback(
    async (patientId: string): Promise<void> => {
      setIsSaving(true);
      try {
        const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`, {
          method: 'DELETE',
        });
        await parseJsonOrThrow<{ archived: boolean }>(res);

        setPatients((prev) => prev.filter((p) => p.id !== patientId));
        if (selectedIdRef.current === patientId) setSelectedPatientId('');
        void refreshPatients(true).catch((err) => {
          console.error('Post-delete revalidation failed:', err);
        });
      } finally {
        setIsSaving(false);
      }
    },
    [refreshPatients, setSelectedPatientId]
  );

  return {
    patients,
    selectedPatient,
    selectedPatientId,
    setSelectedPatientId,
    openPatientError,
    retryOpenPatient,
    searchQuery,
    setSearchQuery,
    todayCount,
    isLoading,
    isSaving,
    error,
    refreshPatients,
    registerPatient,
    saveConsultation,
    updatePatient,
    settlePatientDues,
    deletePatient,
  };
}
