import React from 'react';

/** One grey shape standing in for something on its way. */
export const SkeletonBar: React.FC<{ className: string; style?: React.CSSProperties }> = ({
  className,
  style,
}) => (
  <div
    style={style}
    className={`bg-brand-surface-subtle motion-safe:animate-pulse ${className}`}
  />
);

/** Holds a skeleton back for a moment, so quick loads never flash one. */
export const SkeletonGroup: React.FC<{
  label?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ label = 'Loading', className = '', children }) => (
  <div role="status" aria-label={label} className={`skeleton-enter ${className}`}>
    {children}
  </div>
);
