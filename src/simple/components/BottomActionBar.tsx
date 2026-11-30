import React, { useRef } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { BigButton } from './BigButton';
import { useListenDock } from './ListenDockContext';

export interface BottomActionBarProps {
  compact?: boolean;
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
  compact = false,
  primary,
  customPrimary,
  secondary,
}) => {
  const listenDock = useListenDock();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressedRef = useRef(false);

  if (!primary && !customPrimary && !secondary && !listenDock) return null;

  const clearLongPress = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const activeListenLabel = listenDock
    ? listenDock.isSpeaking
      ? listenDock.stopLabel
      : listenDock.listenLabel
    : '';

  return (
    <div
      data-simple-bottom-bar="true"
      className={`no-print fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(10px,env(safe-area-inset-bottom))] ${compact ? 'pt-2' : 'border-t border-[var(--simple-border)] bg-[var(--simple-surface)]/95 pt-2.5 shadow-[0_-4px_20px_rgba(11,27,58,0.08)] backdrop-blur-sm'} sm:px-4`}
    >
      <div className={`mx-auto flex w-full flex-col gap-2 md:flex-row md:items-center ${compact ? 'max-w-xl rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface)]/95 p-2 shadow-[0_4px_18px_rgba(11,27,58,0.14)] backdrop-blur-sm' : 'max-w-md md:max-w-2xl'}`}>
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
            className={`md:flex-1 ${primary.className || ''}`}
          />
        )}
        {(secondary || listenDock) && (
          <div className="flex items-center justify-between gap-2 md:w-auto md:shrink-0">
            {secondary ? (
              <button
                type="button"
                disabled={secondary.disabled}
                onClick={secondary.onClick}
                aria-label={secondary.spokenLabel || secondary.label}
                data-spoken-label={secondary.spokenLabel || secondary.label}
                className="simple-btn-press inline-flex min-h-[48px] min-w-[48px] flex-1 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-[17px] font-bold text-[var(--simple-ink-muted)] hover:bg-[var(--simple-surface-alt)] hover:text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {secondary.label}
              </button>
            ) : (
              <span className="flex-1" />
            )}

            {listenDock && (
              <button
                type="button"
                onPointerDown={() => {
                  longPressedRef.current = false;
                  clearLongPress();
                  timerRef.current = setTimeout(() => {
                    longPressedRef.current = true;
                    listenDock.onLongPressSlow();
                  }, 600);
                }}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onPointerCancel={clearLongPress}
                onClick={() => {
                  if (longPressedRef.current) {
                    longPressedRef.current = false;
                    return;
                  }
                  listenDock.onToggleSpeak();
                }}
                aria-label={
                  listenDock.hintLabel
                    ? `${activeListenLabel}. ${listenDock.hintLabel}`
                    : activeListenLabel
                }
                aria-pressed={listenDock.isSpeaking}
                title={listenDock.hintLabel || activeListenLabel}
                data-spoken-label={activeListenLabel}
                className={`simple-btn-press inline-flex min-h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border px-4 text-[16px] font-bold shadow-sm focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                  listenDock.isSpeaking
                    ? 'simple-gentle-pulse border-[var(--simple-danger)] bg-[var(--simple-danger)] text-white'
                    : 'border-[var(--simple-brand-dark)] bg-[var(--simple-brand-dark)] text-white hover:bg-[var(--simple-brand)]'
                }`}
              >
                {listenDock.isSpeaking ? (
                  <Square aria-hidden="true" className="h-5 w-5 shrink-0 fill-current" strokeWidth={2} />
                ) : (
                  <Volume2 aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={2} />
                )}
                <span>{activeListenLabel}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
