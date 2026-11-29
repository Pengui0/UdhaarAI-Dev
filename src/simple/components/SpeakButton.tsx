import React from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';

export interface SpeakButtonProps {
  /** Visible short label (e.g. "Listen again" or "Stop"). */
  label: string;
  /** Spoken label for assistive reading. */
  spokenLabel: string;
  isPlaying?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({
  label,
  spokenLabel,
  isPlaying = false,
  isLoading = false,
  disabled = false,
  onClick,
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      aria-label={spokenLabel}
      aria-pressed={isPlaying}
      aria-busy={isLoading}
      data-spoken-label={spokenLabel}
      className={`simple-tap-target inline-flex items-center justify-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 px-4 py-3 text-[18px] font-bold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${
        isPlaying
          ? 'simple-gentle-pulse border-[var(--simple-primary)] bg-[var(--simple-primary)] text-[var(--simple-primary-ink)]'
          : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]'
      } ${className}`}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center justify-center">
        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : isPlaying ? (
          <Square className="h-5 w-5 fill-current" />
        ) : (
          <Volume2 className="h-6 w-6" />
        )}
      </span>
      <span className="leading-snug">{label}</span>
    </button>
  );
};
