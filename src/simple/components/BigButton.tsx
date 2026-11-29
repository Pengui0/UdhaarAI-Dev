import React from 'react';
import { Loader2 } from 'lucide-react';

export type BigButtonVariant = 'primary' | 'secondary' | 'danger';

export interface BigButtonProps {
  /** Required icon (picture-word-sound: no text-only buttons). */
  icon: React.ReactNode;
  /** Short visible label in the chosen language (no icon-only buttons). */
  label: string;
  /** Spoken label used for assistive reading / voice triggers. */
  spokenLabel: string;
  onClick?: () => void;
  variant?: BigButtonVariant;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

const VARIANT_CLASSES: Record<BigButtonVariant, string> = {
  primary:
    'bg-[var(--simple-primary)] text-[var(--simple-primary-ink)] border-2 border-[var(--simple-primary)] hover:bg-[var(--simple-primary-hover)] hover:border-[var(--simple-primary-hover)]',
  secondary:
    'bg-[var(--simple-surface)] text-[var(--simple-ink)] border-2 border-[var(--simple-border-strong)] hover:bg-[var(--simple-surface-alt)]',
  danger:
    'bg-[var(--simple-red-bg)] text-[var(--simple-red-ink)] border-2 border-[var(--simple-red-border)] hover:opacity-95',
};

export const BigButton: React.FC<BigButtonProps> = ({
  icon,
  label,
  spokenLabel,
  onClick,
  variant = 'primary',
  loading = false,
  loadingLabel,
  disabled = false,
  type = 'button',
  className = '',
}) => {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={spokenLabel}
      aria-busy={loading}
      data-spoken-label={spokenLabel}
      className={`simple-tap-target flex w-full items-center justify-center gap-3 rounded-[var(--simple-radius-btn)] px-5 py-3.5 text-[18px] font-bold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center justify-center">
        {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : icon}
      </span>
      <span className="text-center leading-snug">
        {loading && loadingLabel ? loadingLabel : label}
      </span>
    </button>
  );
};
