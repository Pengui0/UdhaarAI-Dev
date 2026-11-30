import React, { useEffect } from 'react';
import { CheckCircle2, Globe, Home, X } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { SIMPLE_LANGUAGES } from '../i18n';

export interface LanguageBottomSheetProps {
  open: boolean;
  selectedLanguage: LanguageCode;
  title: string;
  homeLabel: string;
  closeLabel: string;
  onSelectLanguage: (lang: LanguageCode, spokenName: string) => void;
  onGoHome: () => void;
  onClose: () => void;
}

export const LanguageBottomSheet: React.FC<LanguageBottomSheetProps> = ({
  open,
  selectedLanguage,
  title,
  homeLabel,
  closeLabel,
  onSelectLanguage,
  onGoHome,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1B3A]/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="simple-screen-enter w-full max-w-md rounded-t-[20px] border-t border-[var(--simple-border)] bg-[var(--simple-surface)] p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Globe aria-hidden="true" className="h-6 w-6 text-[var(--simple-brand)]" strokeWidth={2} />
            <h2 className="text-[20px] font-extrabold text-[var(--simple-ink)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)] hover:bg-[var(--simple-border)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          >
            <X aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
          </button>
        </div>

        <div className="space-y-2.5">
          {SIMPLE_LANGUAGES.map((option) => {
            const active = option.code === selectedLanguage;
            return (
              <button
                key={option.code}
                type="button"
                lang={option.code}
                aria-pressed={active}
                onClick={() => {
                  onSelectLanguage(option.code, option.spokenName);
                  onClose();
                }}
                className={`simple-btn-press flex min-h-[52px] w-full cursor-pointer items-center justify-between rounded-2xl border px-4 py-3 text-left text-[17px] font-bold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                  active
                    ? 'border-[var(--simple-brand)] bg-[var(--simple-surface-alt)] text-[var(--simple-brand-dark)]'
                    : 'border-[var(--simple-border)] bg-[var(--simple-surface)] text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]'
                }`}
              >
                <span>{option.nativeName}</span>
                {active && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-6 w-6 text-[var(--simple-brand)]"
                    strokeWidth={2}
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onGoHome();
            onClose();
          }}
          className="simple-btn-press mt-4 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-4 py-3 text-[17px] font-bold text-[var(--simple-ink)] hover:bg-[var(--simple-border)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        >
          <Home aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
          <span>{homeLabel}</span>
        </button>
      </div>
    </div>
  );
};
