import React from 'react';

/** Keyboard focus outline shared by everything that can be pressed. */
export const FOCUS_RING =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-primary';

/** Look shared by every text input, select and text area. Size and padding are added where used. */
export const fieldClass =
  'w-full bg-white border border-border-field text-content-primary placeholder:text-content-secondary placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-brand-primary transition-shadow';

const VARIANT_CLASS = {
  primary: 'bg-brand-primary text-white shadow-xs hover:bg-brand-primary-hover',
  danger: 'bg-reaction-aggravated text-white shadow-xs hover:bg-reaction-aggravated-hover',
  secondary:
    'bg-white border border-border-field text-content-primary hover:bg-brand-surface',
  quiet: 'text-brand-primary hover:bg-brand-primary-container',
} as const;

const SIZE_CLASS = {
  sm: 'h-9 px-3.5 rounded-xl text-xs gap-1.5',
  md: 'h-11 px-5 rounded-xl text-sm gap-2',
  /** Stands beside a search bar. */
  lg: 'h-12 px-4 sm:px-5 rounded-2xl text-sm gap-2',
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT_CLASS;
  size?: keyof typeof SIZE_CLASS;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    className={`shrink-0 inline-flex items-center justify-center font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${FOCUS_RING} ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`}
    {...props}
  />
);
