import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export interface PictureCardProps {
  /** Visual picture or icon shown prominently on the card. */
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
      className={`simple-tap-target flex w-full items-center justify-between gap-4 rounded-[var(--simple-radius-card)] border-2 text-left transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${
        compact ? 'p-3.5' : 'p-4'
      } ${
        selected
          ? 'border-[var(--simple-primary)] bg-[var(--simple-surface-alt)] shadow-sm ring-2 ring-[var(--simple-primary)]'
          : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] hover:bg-[var(--simple-surface-alt)]'
      } ${className}`}
    >
      <div className="flex items-center gap-4 min-w-0">
        <span
          aria-hidden="true"
          className={`flex shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--simple-border)] bg-[var(--simple-bg)] ${
            compact ? 'h-12 w-12 text-2xl' : 'h-16 w-16 text-3xl'
          }`}
        >
          {picture}
        </span>
        <div className="min-w-0">
          <div className="text-[20px] font-extrabold leading-snug text-[var(--simple-ink)] break-words">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 text-[18px] font-medium leading-snug text-[var(--simple-ink-muted)] break-words">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <CheckCircle2
          aria-hidden="true"
          className="h-7 w-7 shrink-0 text-[var(--simple-primary)]"
        />
      )}
    </button>
  );
};
