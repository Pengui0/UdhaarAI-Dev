import React from 'react';
import { Check, Info, ShieldCheck, X } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { SpeakButton } from '../components/SpeakButton';

export interface ConsentScreenProps {
  lang: LanguageCode;
  onAgree: () => void;
  onNoThanks: () => void;
}

export const ConsentScreen: React.FC<ConsentScreenProps> = ({
  lang,
  onAgree,
  onNoThanks,
}) => {
  const sentence = t(lang, 'consent.sentence');

  const handleListen = () => {
    simpleSpeech.unlock();
    void simpleSpeech.speak(sentence, lang);
  };

  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-4">
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
        >
          <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
          <span>{t(lang, 'demo.notice')}</span>
        </div>

        <h1 className="simple-headline">{t(lang, 'consent.title')}</h1>

        <div className="flex flex-col items-center gap-4 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-5 text-center shadow-sm">
          <div
            aria-hidden="true"
            className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[var(--simple-primary)] bg-[var(--simple-surface-alt)] text-[var(--simple-primary)]"
          >
            <ShieldCheck className="h-14 w-14" />
          </div>

          <p className="text-[20px] font-extrabold leading-snug text-[var(--simple-ink)]">
            {sentence}
          </p>

          <SpeakButton
            label={t(lang, 'header.listenAgain')}
            spokenLabel={sentence}
            onClick={handleListen}
            className="w-full"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <BigButton
          icon={<Check className="h-6 w-6" />}
          label={t(lang, 'consent.agree')}
          spokenLabel={t(lang, 'consent.agree')}
          variant="primary"
          onClick={onAgree}
        />
        <BigButton
          icon={<X className="h-6 w-6" />}
          label={t(lang, 'consent.noThanks')}
          spokenLabel={t(lang, 'consent.noThanks')}
          variant="secondary"
          onClick={onNoThanks}
        />
      </div>
    </section>
  );
};
