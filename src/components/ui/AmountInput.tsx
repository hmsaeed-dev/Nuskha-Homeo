import React, { useRef, useState } from 'react';

interface AmountInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
}

const AMOUNT = /^\d{0,7}(\.\d{0,2})?$/;

/**
 * A box for an amount of money. It can be emptied to type a new amount: until
 * then the amount it held before stays in use and shows faintly, so an empty
 * box is never taken as zero.
 */
export const AmountInput: React.FC<AmountInputProps> = ({ value, onValueChange, ...props }) => {
  /** What is being typed, or null when the box is not in use. */
  const [typed, setTyped] = useState<string | null>(null);
  const valueBefore = useRef(value);
  const [placeholder, setPlaceholder] = useState('');

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={typed ?? String(value)}
      placeholder={placeholder}
      onFocus={(event) => {
        valueBefore.current = value;
        setPlaceholder(String(value));
        event.currentTarget.select();
      }}
      onChange={(event) => {
        const next = event.target.value.trim().replace(/^0+(?=\d)/, '');
        if (!AMOUNT.test(next)) return;
        setTyped(next);
        onValueChange(/\d/.test(next) ? Number(next) : valueBefore.current);
      }}
      onBlur={() => setTyped(null)}
    />
  );
};
