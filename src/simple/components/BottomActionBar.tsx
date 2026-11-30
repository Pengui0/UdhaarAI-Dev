import React from 'react';
import { BigButton } from './BigButton';

export interface BottomActionBarProps {
  primary?: {
    icon: React.ReactNode;
    label: string;
    spokenLabel?: string;
    onClick: () => void;
    disabled?: boolean;
    loading?: boolean;
    loadingLabel?: string;
    className?: string;
  };
  /** Optional custom primary slot (e.g., 3-second hold button on Review screen). */
  customPrimary?: React.ReactNode;
  secondary?: {
    label: string;
    spokenLabel?: string;
    onClick: () => void;
    disabled?: boolean;
  };
}

export const BottomActionBar: React.FC<BottomActionBarProps> = ({
  primary,
  customPrimary,
  secondary,
}) => {
  if (!primary && !customPrimary && !secondary) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--simple-border)] bg-[var(--simple-surface)]/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-sm shadow-[0_-4px_20px_rgba(11,27,58,0.08)]">
      <div className="mx-auto flex w-full max-w-md flex-col gap-2 md:max-w-2xl">
        {customPrimary}
        {primary && (
          <BigButton
            icon={primary.icon}
            label={primary.label}
            spokenLabel={primary.spokenLabel || primary.label}
            onClick={primary.onClick}
            disabled={primary.disabled}
            loading={primary.loading}
            loadingLabel={primary.loadingLabel}
            variant="primary"
            className={primary.className}
          />
        )}
        {secondary && (
          <button
            type="button"
            disabled={secondary.disabled}
            onClick={secondary.onClick}
            aria-label={secondary.spokenLabel || secondary.label}
            data-spoken-label={secondary.spokenLabel || secondary.label}
            className="simple-btn-press inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-[17px] font-bold text-[var(--simple-ink-muted)] hover:bg-[var(--simple-surface-alt)] hover:text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {secondary.label}
          </button>
        )}
      </div>
    </div>
  );
};
