'use client';

import React from 'react';
import { motion } from 'motion/react';
import { fadeSlide, enterTransition, layoutTransition, STAGGER } from '@/lib/motion';

const MOTION_TAGS = { div: motion.div, li: motion.li, tr: motion.tr };

interface StaggerItemProps extends React.HTMLAttributes<HTMLElement> {
  as?: keyof typeof MOTION_TAGS;
  /** Place in the list. */
  index: number;
  /** When this changes, rows slide to their new places. Leave typed text out of it. */
  layoutKey?: string | number;
  /** Rows after this many are drawn plainly, so a long list costs nothing. */
  limit?: number;
  /** Seconds between rows. */
  step?: number;
}

/**
 * One row of a list. Rows near the top fade in one after another when they
 * first appear; rendering again does not replay it. Inside
 * `<AnimatePresence initial={false}>` only rows added later are animated.
 */
export const StaggerItem: React.FC<StaggerItemProps> = ({
  as = 'div',
  index,
  layoutKey,
  limit = STAGGER.limit,
  step = STAGGER.step,
  ...props
}) => {
  if (index >= limit) {
    const Plain = as as React.ElementType;
    return <Plain {...props} />;
  }
  const Moving = MOTION_TAGS[as] as React.ElementType;
  return (
    <Moving
      initial={fadeSlide.initial}
      animate={{
        ...fadeSlide.animate,
        transition: { ...enterTransition, delay: index * step },
      }}
      layout={layoutKey === undefined ? false : 'position'}
      layoutDependency={layoutKey}
      transition={{ layout: layoutTransition }}
      {...props}
    />
  );
};
