import React from 'react';
import { ArrowRight, CheckCircle2, Globe } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { SIMPLE_LANGUAGES, t } from '../i18n';
import { BigButton } from '../components/BigButton';

export interface LanguageScreenProps {
  selectedLanguage: LanguageCode;
  showFirstRunGuide?: boolean;
  onSelectLanguage: (lang: LanguageCode, spokenName: string) => void;
  onNext: () => void;
}

export const LanguageScreen: React.FC<LanguageScreenProps> = ({
  selectedLanguage,
  showFirstRunGuide = false,
  onSelectLanguage,
  onNext,
}) => {
  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-2">
        <h1 className="simple-headline">{t(selectedLanguage, 'lang.title')}</h1>
        <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
          {t(selectedLanguage, 'lang.subtitle')}
        </p>
      </div>

      {/* Five big buttons, each written in its own script */}
      <div className="grid grid-cols-1 min-[350px]:grid-cols-2 gap-3">
        {SIMPLE_LANGUAGES.map((langOption, index) => {
          const isSelected = selectedLanguage === langOption.code;
          const spanFull = index === SIMPLE_LANGUAGES.length - 1 ? 'min-[350px]:col-span-2' : '';

          return (
            <button
              key={langOption.code}
              type="button"
              lang={langOption.code}
              onClick={() => onSelectLanguage(langOption.code, langOption.spokenName)}
              aria-label={langOption.spokenName}
              aria-pressed={isSelected}
              data-spoken-label={langOption.spokenName}
              className={`simple-tap-target flex items-center justify-between gap-2 rounded-[var(--simple-radius-card)] border-2 px-3 py-3 text-left transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer ${spanFull} ${
                isSelected
                  ? 'border-[var(--simple-primary)] bg-[var(--simple-surface-alt)] ring-2 ring-[var(--simple-primary)]'
                  : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] hover:bg-[var(--simple-surface-alt)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Globe
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-[var(--simple-primary)]"
                />
                <span className="text-[20px] font-extrabold leading-snug text-[var(--simple-ink)] break-words">
                  {langOption.nativeName}
                </span>
              </span>

              {isSelected && (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 text-[var(--simple-primary)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {showFirstRunGuide && (
        <p
          role="status"
          className="rounded-2xl border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] px-4 py-3 text-[18px] font-bold text-[var(--simple-ink)]"
        >
          {t(selectedLanguage, 'guide.welcome')}
        </p>
      )}

      <BigButton
        icon={<ArrowRight className="h-6 w-6" />}
        label={t(selectedLanguage, 'common.next')}
        spokenLabel={t(selectedLanguage, 'common.next')}
        onClick={onNext}
        variant="primary"
        className={showFirstRunGuide ? 'simple-guide-pulse' : ''}
      />
    </section>
  );
};
