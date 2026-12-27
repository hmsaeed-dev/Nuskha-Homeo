import { useCallback, useEffect, useState } from 'react';
import { PatientDues } from '@/types';

/** Everyone who owes money. A list already read stays while it is read again. */
export function useDues() {
  const [attempt, setAttempt] = useState(0);
  const [dues, setDues] = useState<PatientDues[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/dues', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || `Request failed with status ${res.status}`);
        setDues((body as { dues: PatientDues[] }).dues);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Failed to load dues.');
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  /** Takes a patient off the list, once the server has confirmed they paid. */
  const removePatient = useCallback((patientId: string) => {
    setDues((prev) => prev?.filter((item) => item.patientId !== patientId) ?? null);
  }, []);

  return { dues, error, reload, removePatient };
}
