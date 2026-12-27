import { useCallback, useEffect, useState } from 'react';
import { RegisterVisit } from '@/types';

export interface VisitRange {
  /** Clinic dates (YYYY-MM-DD), both included. */
  from: string;
  to: string;
}

/** Everyone's visits in a period, or every visit ever recorded without one. */
export async function fetchVisits(
  range?: VisitRange,
  signal?: AbortSignal
): Promise<RegisterVisit[]> {
  const query = range ? `?${new URLSearchParams({ from: range.from, to: range.to })}` : '';
  const res = await fetch(`/api/visits${query}`, { cache: 'no-store', signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed with status ${res.status}`);
  return (body as { visits: RegisterVisit[] }).visits;
}

const NO_VISITS: RegisterVisit[] = [];

export function useVisits({ from, to }: VisitRange) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    visits: RegisterVisit[];
    error: string | null;
  } | null>(null);
  // An answer counts only for the period and attempt it was asked for.
  const key = `${from}|${to}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchVisits({ from, to }, controller.signal)
      .then((visits) => setResult({ key, visits, error: null }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        const error = err instanceof Error ? err.message : 'Failed to load visits.';
        setResult({ key, visits: NO_VISITS, error });
      });
    return () => controller.abort();
  }, [from, to, key]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  /** Shows a patient's dues as paid, once the server has confirmed it. */
  const markPaid = useCallback((patientId: string) => {
    setResult(
      (prev) =>
        prev && {
          ...prev,
          visits: prev.visits.map((visit) =>
            visit.patientId === patientId && visit.feeStatus === 'Due'
              ? { ...visit, feeStatus: 'Paid' }
              : visit
          ),
        }
    );
  }, []);
  const current = result?.key === key ? result : null;
  return {
    visits: current?.visits ?? NO_VISITS,
    error: current?.error ?? null,
    isLoading: current === null,
    retry,
    markPaid,
  };
}
