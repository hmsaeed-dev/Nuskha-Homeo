'use client';

import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { DURATION, EASE } from '@/lib/motion';

const plain = (value: number) => value.toLocaleString('en-US');

interface RollingNumberProps {
  /** A whole number. */
  value: number;
  format?: (value: number) => string;
  /** Count up from zero when first shown. Otherwise only changes are animated. */
  animateOnMount?: boolean;
  /** Seconds. */
  duration?: number;
}

/**
 * A number that counts to its new value. It writes straight to the page, so
 * counting renders nothing, and rendering again with the same value does not
 * replay it. Screen readers are only given the real value.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  format = plain,
  animateOnMount = false,
  duration = DURATION.number,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const textRef = useRef<HTMLSpanElement>(null);
  const shownRef = useRef(animateOnMount ? 0 : value);
  // Never changes, so React leaves the text to the effect below.
  const [firstText] = useState(() => format(animateOnMount ? 0 : value));
  const target = format(value);

  const show = useEffectEvent((next: number) => {
    shownRef.current = next;
    if (textRef.current) textRef.current.textContent = format(Math.round(next));
  });

  useEffect(() => {
    if (shouldReduceMotion || shownRef.current === value) {
      show(value);
      return;
    }
    const controls = animate(shownRef.current, value, {
      duration,
      ease: EASE.enter,
      onUpdate: (next) => show(next),
      onComplete: () => show(value),
    });
    return () => controls.stop();
  }, [value, target, duration, shouldReduceMotion]);

  return (
    <span className="relative tabular-nums">
      <span className="sr-only">{target}</span>
      <span ref={textRef} aria-hidden="true">
        {firstText}
      </span>
    </span>
  );
};
