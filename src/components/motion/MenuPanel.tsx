'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { menuPop } from '@/lib/motion';

interface MenuPanelProps {
  isOpen: boolean;
  label: string;
  /** Width. */
  className: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

/** The small menu that opens under a button. Its parent must be `relative`. */
export const MenuPanel: React.FC<MenuPanelProps> = ({
  isOpen,
  label,
  className,
  onKeyDown,
  children,
}) => (
  <AnimatePresence>
    {isOpen && (
      <motion.div
        {...menuPop}
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={`absolute right-0 top-full mt-1 z-30 origin-top-right rounded-xl border border-border-subtle bg-white p-1 shadow-lg ${className}`}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);
