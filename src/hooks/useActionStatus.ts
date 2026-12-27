'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type ActionStatus = 'idle' | 'loading' | 'success' | 'error';

/** How long an outcome stays on the button. */
const OUTCOME_MS = 1600;

/**
 * Follows one action for a StatefulButton. Call `succeed` only once the work is
 * confirmed. Outcomes clear by themselves.
 */
export function useActionStatus() {
  const [status, setStatus] = useState<ActionStatus>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const change = useCallback((next: ActionStatus) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current =
      next === 'success' || next === 'error'
        ? setTimeout(() => setStatus('idle'), OUTCOME_MS)
        : null;
    setStatus(next);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  return {
    status,
    start: useCallback(() => change('loading'), [change]),
    succeed: useCallback(() => change('success'), [change]),
    fail: useCallback(() => change('error'), [change]),
  };
}
