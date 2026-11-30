import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export interface PictureCardProps {
  /** Visual picture or 24px icon shown prominently on the card. */
  picture: React.ReactNode;
  /** Short primary label in the chosen language. */
  title: string;
  /** Optional short supporting line. */
  subtitle?: string;
  /** Spoken label for voice-first / assistive announcement. */
  spokenLabel: string;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

export const PictureCard: React.FC<PictureCardProps> = ({
  picture,
  title,
  subtitle,
  spokenLabel,
  selected = false,
  disabled = false,
  compact = false,
  onClick,
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={spokenLabel}
      aria-pressed={selected}
      data-spoken-label={spokenLabel}
      className={`simple-tap-target simple-btn-press flex w-full items-center justify-between gap-4 rounded-[var(--simple-radius-card)] border text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${
        compact ? 'p-4' : 'p-5'
      } ${
        selected
          ? 'border-[var(--simple-brand)] bg-[var(--simple-surface-alt)] shadow-[0_6px_18px_-6px_rgba(29,63,191,0.22)] ring-2 ring-[var(--simple-brand)]'
          : 'border-[var(--simple-border)] bg-[var(--simple-surface)] shadow-[0_1px_2px_rgba(11,27,58,0.05),0_8px_20px_-8px_rgba(11,27,58,0.08)] hover:border-[var(--simple-border-strong)]'
      } ${className}`}
    >
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className={`flex shrink-0 items-center justify-center rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-brand-dark)] ${
            compact ? 'h-12 w-12' : 'h-14 w-14'
          }`}
        >
          {picture}
        </span>
        <div className="min-w-0">
          <div className="text-[18px] font-bold leading-snug text-[var(--simple-ink)] break-words">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 text-[14px] font-semibold leading-snug text-[var(--simple-ink-muted)] break-words">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <CheckCircle2
          aria-hidden="true"
          className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
          strokeWidth={2}
        />
      )}
    </button>
  );
};
