import React from 'react';
import { Check, Info, ShieldCheck } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BottomActionBar } from '../components/BottomActionBar';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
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
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'consent.title')}
        subtitle={t(lang, 'consent.subtitle')}
        icon={<ShieldCheck className="h-6 w-6" strokeWidth={2} />}
      />

      <div className="simple-card relative z-10 -mt-6 flex flex-col items-center gap-4 text-center">
        <div
          aria-hidden="true"
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--simple-surface-alt)] text-[var(--simple-brand)]"
        >
          <ShieldCheck className="h-6 w-6" strokeWidth={2} />
        </div>

        <p className="text-[19px] font-bold leading-snug text-[var(--simple-ink)]">
          {sentence}
        </p>

        <SpeakButton
          label={t(lang, 'header.listenAgain')}
          spokenLabel={sentence}
          onClick={handleListen}
          className="w-full"
        />
      </div>

      <div
        role="note"
        className="simple-card flex items-center gap-3 border-[var(--simple-warn)] bg-[var(--simple-surface)] text-[17px] font-bold text-[var(--simple-warn)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
        <span>{t(lang, 'demo.notice')}</span>
      </div>

      <BottomActionBar
        primary={{
          icon: <Check className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'consent.agree'),
          spokenLabel: t(lang, 'consent.agree'),
          onClick: onAgree,
        }}
        secondary={{
          label: t(lang, 'consent.noThanks'),
          spokenLabel: t(lang, 'consent.noThanks'),
          onClick: onNoThanks,
        }}
      />
    </section>
  );
};
