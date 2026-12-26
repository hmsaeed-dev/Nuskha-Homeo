import React from 'react';
import { type LucideIcon } from 'lucide-react';
import { FOCUS_RING, fieldClass } from '@/components/ui/Button';

/** Shared look for text inputs and selects inside popups. */
export const modalInputClass = `${fieldClass} h-12 pl-12 pr-4 rounded-xl text-base`;

const labelClass = 'text-sm font-semibold leading-5 text-content-primary';

interface ModalFieldProps {
  label: string;
  htmlFor: string;
  icon: LucideIcon;
  required?: boolean;
  hint?: string;
  className?: string;
  /** An input or select styled with `modalInputClass`. */
  children: React.ReactNode;
}

export const ModalField: React.FC<ModalFieldProps> = ({
  label,
  htmlFor,
  icon: Icon,
  required = false,
  hint,
  className = '',
  children,
}) => (
  <div className={`flex min-w-0 flex-col gap-2 ${className}`}>
    <label htmlFor={htmlFor} className={labelClass}>
      {label} {required && <span className="text-reaction-aggravated">*</span>}
    </label>
    <div className="relative">
      <Icon className="w-5 h-5 text-brand-primary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
      {children}
    </div>
    {hint && <p className="text-xs text-content-secondary">{hint}</p>}
  </div>
);

interface ModalChoiceProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon: LucideIcon }>;
  onChange: (value: T) => void;
}

/** One-of-a-few picker shown as large buttons. */
export function ModalChoice<T extends string>({
  label,
  value,
  options,
  onChange,
}: ModalChoiceProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className={`${labelClass} mb-2`}>{label}</legend>
      <div className="grid grid-cols-3 gap-1.5">
        {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => (
          <button
            key={optionValue}
            type="button"
            aria-pressed={value === optionValue}
            onClick={() => onChange(optionValue)}
            className={`h-16 rounded-xl border flex flex-col items-center justify-center gap-1 text-sm font-semibold transition-colors cursor-pointer ${FOCUS_RING} ${
              value === optionValue
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-white text-content-primary border-border-field hover:bg-brand-surface'
            }`}
          >
            <Icon className="w-5 h-5" strokeWidth={2.2} />
            {optionLabel}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
