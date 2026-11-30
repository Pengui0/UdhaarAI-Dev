import React from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';

export interface SpeakButtonProps {
  label: string;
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
      className={`simple-tap-target simple-btn-press inline-flex h-[48px] items-center justify-center gap-2.5 rounded-[var(--simple-radius-btn)] border px-4 text-[17px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${
        isPlaying
          ? 'simple-gentle-pulse border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
          : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)] hover:border-[var(--simple-brand)]'
      } ${className}`}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center justify-center">
        {isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin" strokeWidth={2} />
        ) : isPlaying ? (
          <Square className="h-6 w-6 fill-current" strokeWidth={2} />
        ) : (
          <Volume2 className="h-6 w-6" strokeWidth={2} />
        )}
      </span>
      <span className="leading-snug">{label}</span>
    </button>
  );
};
