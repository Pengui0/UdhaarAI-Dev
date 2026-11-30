import React from 'react';
import { SIMPLE_STEPS } from '../types';

export interface StepBarProps {
  /** 1-based current step number (1..totalSteps). */
  currentStep: number;
  /** Total number of steps (defaults to 8). */
  totalSteps?: number;
  /** Small right-aligned label such as "Step 3 of 8". */
  stepLabel?: string;
}

export const StepBar: React.FC<StepBarProps> = ({
  currentStep,
  totalSteps = SIMPLE_STEPS.length,
  stepLabel,
}) => {
  const safeCurrent = Math.max(1, Math.min(totalSteps, currentStep));
  const label = stepLabel || `Step ${safeCurrent} of ${totalSteps}`;

  return (
    <div
      aria-label={label}
      className="flex items-center gap-3 bg-[var(--simple-surface)] px-3 py-2 border-b border-[var(--simple-border)]"
    >
      <div
        aria-hidden="true"
        className="flex flex-1 items-center gap-1"
      >
        {Array.from({ length: totalSteps }, (_, index) => {
          const isFilled = index + 1 <= safeCurrent;
          return (
            <span
              key={index}
              className={`h-1 flex-1 rounded-full transition-colors duration-200 ease-out ${
                isFilled
                  ? 'bg-[var(--simple-brand)]'
                  : 'bg-[var(--simple-border)]'
              }`}
            />
          );
        })}
      </div>

      <span className="shrink-0 text-[14px] font-semibold tabular-nums text-[var(--simple-ink-muted)]">
        {label}
      </span>
    </div>
  );
};
