import React from 'react';
import { SIMPLE_STEPS } from '../types';

export interface StepBarProps {
  /** 1-based current step number (1..totalSteps). */
  currentStep: number;
  /** Total number of steps (defaults to 8). */
  totalSteps?: number;
  /** Text label such as "Step 2 of 8". */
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--simple-radius-btn)] border border-[var(--simple-border)] bg-[var(--simple-surface)] px-4 py-2.5"
    >
      <div className="flex items-center gap-2.5" aria-hidden="true">
        {Array.from({ length: totalSteps }, (_, index) => {
          const stepNum = index + 1;
          const isCurrent = stepNum === safeCurrent;
          const isDone = stepNum < safeCurrent;

          return (
            <span
              key={stepNum}
              className={
                isCurrent
                  ? 'h-4 w-8 rounded-full border-2 border-[var(--simple-primary)] bg-[var(--simple-primary)]'
                  : isDone
                    ? 'h-3.5 w-3.5 rounded-full border-2 border-[var(--simple-ink)] bg-[var(--simple-ink)]'
                    : 'h-3.5 w-3.5 rounded-full border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)]'
              }
            />
          );
        })}
      </div>

      <span className="text-[18px] font-bold text-[var(--simple-ink)]">
        {label}
      </span>
    </div>
  );
};
