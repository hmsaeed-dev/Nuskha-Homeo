"use client";

import React from "react";
import { Calendar } from "lucide-react";
import { getDurationOptions } from "@/constants/vocab";

interface CourseDurationSelectorProps {
  durationDays: number;
  availableDurations?: number[];
  onChangeDuration: (days: number) => void;
  className?: string;
}

export const CourseDurationSelector: React.FC<CourseDurationSelectorProps> = ({
  durationDays,
  availableDurations,
  onChangeDuration,
  className = "",
}) => {
  // Labels come from the shared vocabulary registry; the number of options is
  // driven by live clinic settings, not a hardcoded five-column layout. If a
  // default/custom duration is not in the configured list, keep it visible so
  // the active selection is never silently lost.
  const configuredDurations =
    availableDurations && !availableDurations.includes(durationDays)
      ? [...availableDurations, durationDays].sort((a, b) => a - b)
      : availableDurations;
  const options = getDurationOptions(configuredDurations);
  const optionCount = Math.max(options.length, 1);
  const activeIndex = options.findIndex((opt) => opt.days === durationDays);
  const safeActiveIndex = activeIndex >= 0 ? activeIndex : 0;
  const progressPercent =
    options.length > 1 ? (safeActiveIndex / (options.length - 1)) * 100 : 0;
  const trackInset = `${50 / optionCount}%`;

  return (
    <div role="group" aria-label="Course Duration" className={`flex flex-col gap-2 ${className}`}>
      <span className="font-display text-base font-bold text-content-primary">
        Course Duration
      </span>

      {/* Stepper Container with connecting line and nodes */}
      <div className="relative py-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-6 h-0.5 -translate-y-1/2 rounded-full bg-border-subtle overflow-hidden"
          style={{ left: trackInset, right: trackInset }}
        >
          <div
            className="h-full bg-brand-primary w-full origin-left transition-transform duration-(--motion-component) motion-reduce:transition-none"
            style={{ transform: `scaleX(${progressPercent / 100})` }}
          />
        </div>

        <div
          className="grid relative z-10"
          style={{ gridTemplateColumns: `repeat(${optionCount}, minmax(0, 1fr))` }}
        >
          {options.map((option) => {
            const isSelected = durationDays === option.days;

            return (
              <button
                key={option.days}
                type="button"
                onClick={() => onChangeDuration(option.days)}
                aria-pressed={isSelected}
                data-opd-focusable
                className="group flex flex-col items-center gap-2 px-1 cursor-pointer focus:outline-none select-none"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 press group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-brand-primary ${
                    isSelected
                      ? "bg-brand-primary border-brand-primary text-white ring-4 ring-brand-primary/20"
                      : "bg-white border-border-subtle text-content-secondary group-hover:border-brand-primary group-hover:text-brand-primary"
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                </div>

                <div className="flex flex-col items-center text-center">
                  <span
                    className={`text-xs transition-colors leading-tight ${
                      isSelected
                        ? "font-bold text-brand-primary"
                        : "font-semibold text-content-secondary group-hover:text-content-primary"
                    }`}
                  >
                    {option.label}
                  </span>

                  {option.subLabel && (
                    <span
                      className={`text-xs leading-tight ${
                        isSelected ? "text-brand-primary" : "text-content-secondary"
                      }`}
                    >
                      {option.subLabel}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
