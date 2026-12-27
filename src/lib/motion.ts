import type { Transition } from 'motion/react';

/**
 * Nuskha's motion language, for everything animated with Motion for React.
 * The same values are CSS variables at the top of globals.css, for everything
 * animated with CSS. Change both together.
 *
 * Reduced motion: MotionConfig in AppShell drops movement and keeps fades.
 * Anything it does not cover (height, numbers) checks useReducedMotion itself.
 */

/** Seconds. */
export const DURATION = {
  /** Hover, press, menus. */
  micro: 0.15,
  /** Rows, notices, anything that opens inside a page. */
  component: 0.2,
  /** Tabs, active markers and whole pieces of content. */
  content: 0.24,
  /** Numbers counting to a new value. */
  number: 0.4,
} as const;

export const EASE = {
  enter: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
  standard: [0.4, 0, 0.2, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Settles without overshooting, and follows a change of mind mid-way. */
export const SPRING = {
  indicator: { type: 'spring', bounce: 0, visualDuration: DURATION.content },
} as const satisfies Record<string, Transition>;

export const enterTransition: Transition = { duration: DURATION.component, ease: EASE.enter };
export const exitTransition: Transition = { duration: DURATION.micro, ease: EASE.exit };
export const layoutTransition: Transition = { duration: DURATION.content, ease: EASE.standard };

/** Wait between one list row and the next, and how many rows take part. */
export const STAGGER = { step: 0.02, limit: 12 } as const;

/** Spread onto a motion element: `<motion.div {...fadeSlide}>`. */
export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: enterTransition },
  exit: { opacity: 0, transition: exitTransition },
};

export const fadeSlide = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: enterTransition },
  exit: { opacity: 0, transition: exitTransition },
};

/** Menus grow slightly out of the button that opened them. */
export const menuPop = {
  initial: { opacity: 0, scale: 0.97, y: -4 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: DURATION.micro, ease: EASE.enter },
  },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.12, ease: EASE.exit } },
};
