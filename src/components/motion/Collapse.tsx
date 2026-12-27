'use client';

import React from 'react';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { enterTransition, exitTransition } from '@/lib/motion';

interface CollapseProps {
  /** Put spacing here as padding, never as a gap or margin, so it closes too. */
  className?: string;
  children: React.ReactNode;
}

/**
 * Opens and closes space for something that comes and goes. Use it directly
 * inside AnimatePresence. While closing it can no longer be used or focused,
 * and `data-present` is gone, so look-ups can skip it.
 */
export const Collapse: React.FC<CollapseProps> = ({ className, children }) => {
  const isPresent = useIsPresent();
  const shouldReduceMotion = useReducedMotion();
  const height = shouldReduceMotion ? { height: { duration: 0 } } : {};

  return (
    <motion.div
      data-present={isPresent || undefined}
      inert={!isPresent}
      initial={{ height: 0, opacity: 0 }}
      // Not clipped while opening: a list may already be hanging out of it.
      animate={{ height: 'auto', opacity: 1, transition: { ...enterTransition, ...height } }}
      exit={{
        height: 0,
        opacity: 0,
        overflow: 'hidden',
        transition: { ...exitTransition, ...height, overflow: { duration: 0 } },
      }}
    >
      <div className={className}>{children}</div>
    </motion.div>
  );
};
