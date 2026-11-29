import React, { useState } from 'react';
import { ArrowLeft, Check, Info, KeyRound, Shield } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';

export interface ConsentScreenProps {
  lang: LanguageCode;
  onAgree: () => void;
  onBack: () => void;
}

export const ConsentScreen: React.FC<ConsentScreenProps> = ({
  lang,
  onAgree,
  onBack,
}) => {
  const [demoCodeSent, setDemoCodeSent] = useState(false);

  const handleSendDemoCode = () => {
    setDemoCodeSent(true);
    simpleSpeech.unlock();
    void simpleSpeech.speak(t(lang, 'consent.demoCodeReady'), lang);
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

        <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Shield
              aria-hidden="true"
              className="mt-1 h-6 w-6 shrink-0 text-[var(--simple-primary)]"
            />
            <div className="space-y-1.5 text-[18px] font-bold text-[var(--simple-ink)]">
              <p>{t(lang, 'consent.subtitle')}</p>
              <p className="font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'consent.bulletRead')}
              </p>
            </div>
          </div>

          {/* Labelled demo OTP control — never asks for a real phone number */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3.5">
            <p className="text-[18px] font-bold text-[var(--simple-ink)]">
              {t(lang, 'consent.demoOtpLabel')}
            </p>
            {demoCodeSent ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border-2 border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] px-3.5 py-2.5 text-[18px] font-extrabold text-[var(--simple-green-ink)]"
              >
                <KeyRound aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>{t(lang, 'consent.demoCodeReady')}</span>
              </div>
            ) : (
              <BigButton
                icon={<KeyRound className="h-6 w-6" />}
                label={t(lang, 'consent.sendDemoCode')}
                spokenLabel={t(lang, 'consent.sendDemoCode')}
                variant="secondary"
                onClick={handleSendDemoCode}
              />
            )}
          </div>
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
          icon={<ArrowLeft className="h-6 w-6" />}
          label={t(lang, 'common.back')}
          spokenLabel={t(lang, 'common.back')}
          variant="secondary"
          onClick={onBack}
        />
      </div>
    </section>
  );
};
