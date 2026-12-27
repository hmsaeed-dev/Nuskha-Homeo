/** For scrolling from code. Components use Motion's useReducedMotion instead. */
export const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
