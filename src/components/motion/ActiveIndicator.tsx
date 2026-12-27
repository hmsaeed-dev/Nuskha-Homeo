'use client';

import React, { useLayoutEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { SPRING } from '@/lib/motion';

/** Put on every button that holds an ActiveIndicator, so the marker sits behind its label. */
export const INDICATOR_HOST = 'relative isolate';

const GROUP_ATTRIBUTE = 'data-indicator-group';

interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the marker of each group was last seen, measured from the group itself. */
const lastPlaces = new WeakMap<Element, Place>();

function getPlace(marker: Element, group: Element): Place {
  const from = group.getBoundingClientRect();
  const { x, y, width, height } = marker.getBoundingClientRect();
  return { x: x - from.x, y: y - from.y, width, height };
}

/**
 * The marker behind the chosen option of a switch. Render it inside the chosen
 * option only, within an IndicatorGroup: it slides there from the previous one,
 * also when that one was still on its way.
 *
 * Motion's own `layoutId` is not used because it measures from the page. In the
 * header, which stays put while the page scrolls, the marker would fly in from
 * wherever the page had been scrolled to.
 */
export const ActiveIndicator: React.FC<{ className: string }> = ({ className }) => {
  const markerRef = useRef<HTMLSpanElement>(null);
  const shouldReduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const marker = markerRef.current;
    const group = marker?.closest(`[${GROUP_ATTRIBUTE}]`);
    if (!marker || !group) return;

    const previous = lastPlaces.get(group);
    const place = getPlace(marker, group);
    const controls =
      previous && !shouldReduceMotion
        ? animate(
            marker,
            {
              x: [previous.x - place.x, 0],
              y: [previous.y - place.y, 0],
              width: [previous.width, place.width],
              height: [previous.height, place.height],
            },
            {
              ...SPRING.indicator,
              // Back to following the button, whatever size it becomes.
              onComplete: () => marker.removeAttribute('style'),
            }
          )
        : null;

    return () => {
      lastPlaces.set(group, getPlace(marker, group));
      controls?.stop();
    };
  }, [shouldReduceMotion]);

  return (
    <span
      ref={markerRef}
      aria-hidden="true"
      className={`absolute inset-0 -z-10 rounded-xl ${className}`}
    />
  );
};

interface IndicatorGroupProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'nav';
}

/** Holds the options of one switch. */
export const IndicatorGroup: React.FC<IndicatorGroupProps> = ({ as: Tag = 'div', ...props }) => (
  <Tag {...{ [GROUP_ATTRIBUTE]: '' }} {...props} />
);
