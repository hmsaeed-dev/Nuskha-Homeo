import React from 'react';

const TONE_CLASS = {
  error: 'bg-reaction-aggravated-container text-reaction-aggravated',
  warning: 'bg-reaction-stable-container text-reaction-stable',
  success: 'bg-reaction-improved-container text-reaction-improved',
} as const;

interface NoticeProps {
  tone: keyof typeof TONE_CLASS;
  children: React.ReactNode;
  /** A button that belongs to the message. */
  action?: React.ReactNode;
}

/** One line telling the user what happened. Errors are read out at once. */
export const Notice: React.FC<NoticeProps> = ({ tone, children, action }) => (
  <div
    className={`min-h-11 px-4 py-1.5 rounded-xl flex items-center justify-between gap-3 text-sm font-semibold ${TONE_CLASS[tone]}`}
  >
    <span role={tone === 'error' ? 'alert' : 'status'}>{children}</span>
    {action}
  </div>
);
