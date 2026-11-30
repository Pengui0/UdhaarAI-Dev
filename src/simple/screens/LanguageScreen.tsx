import React from 'react';
import { ArrowRight, CheckCircle2, Globe } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { SIMPLE_LANGUAGES, t } from '../i18n';
import { BottomActionBar } from '../components/BottomActionBar';
import { ScreenHeroBand } from '../components/ScreenHeroBand';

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
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(selectedLanguage, 'lang.title')}
        subtitle={t(selectedLanguage, 'lang.subtitle')}
        icon={<Globe className="h-6 w-6" strokeWidth={2} />}
      />

      {/* Five big language buttons overlapping hero edge */}
      <div className="simple-card relative z-10 -mt-6">
        <div className="grid grid-cols-1 gap-3 min-[350px]:grid-cols-2">
          {SIMPLE_LANGUAGES.map((langOption, index) => {
            const isSelected = selectedLanguage === langOption.code;
            const spanFull =
              index === SIMPLE_LANGUAGES.length - 1 ? 'min-[350px]:col-span-2' : '';

            return (
              <button
                key={langOption.code}
                type="button"
                lang={langOption.code}
                onClick={() => onSelectLanguage(langOption.code, langOption.spokenName)}
                aria-label={langOption.spokenName}
                aria-pressed={isSelected}
                data-spoken-label={langOption.spokenName}
                className={`simple-tap-target simple-btn-press flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--simple-radius-btn)] border px-3.5 py-3.5 text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${spanFull} ${
                  isSelected
                    ? 'border-[var(--simple-brand)] bg-[var(--simple-surface-alt)] ring-2 ring-[var(--simple-brand)]'
                    : 'border-[var(--simple-border)] bg-[var(--simple-surface)] hover:border-[var(--simple-border-strong)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Globe
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
                    strokeWidth={2}
                  />
                  <span className="text-[19px] font-bold leading-snug text-[var(--simple-ink)] break-words">
                    {langOption.nativeName}
                  </span>
                </span>

                {isSelected && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
                    strokeWidth={2}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {showFirstRunGuide && (
        <p
          role="status"
          className="simple-card border-[var(--simple-brand)] text-[17px] font-bold text-[var(--simple-ink)]"
        >
          {t(selectedLanguage, 'guide.welcome')}
        </p>
      )}

      <BottomActionBar
        primary={{
          icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
          label: t(selectedLanguage, 'common.next'),
          spokenLabel: t(selectedLanguage, 'common.next'),
          onClick: onNext,
          className: showFirstRunGuide ? 'simple-guide-pulse' : '',
        }}
      />
    </section>
  );
};
