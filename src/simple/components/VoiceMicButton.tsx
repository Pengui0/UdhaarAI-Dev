import React from 'react';
import { Mic, MicOff } from 'lucide-react';
import type { LanguageCode } from '../../types';
import { t } from '../i18n';
import type { VoiceCommandStatus } from '../useVoiceCommands';

export interface VoiceMicButtonProps {
  lang: LanguageCode;
  status: VoiceCommandStatus;
  heardText?: string;
  message?: string;
  onStart: () => void;
  onStop: () => void;
}

export const VoiceMicButton: React.FC<VoiceMicButtonProps> = ({
  lang,
  status,
  heardText,
  message,
  onStart,
  onStop,
}) => {
  const isListening = status === 'listening';
  const label = isListening
    ? t(lang, 'voice.micListening')
    : t(lang, 'voice.micIdle');

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={isListening ? onStop : onStart}
        aria-pressed={isListening}
        aria-label={label}
        data-spoken-label={label}
        className={`simple-tap-target flex w-full items-center justify-center gap-3 rounded-[var(--simple-radius-btn)] border-2 px-5 py-3 text-[18px] font-bold transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer ${
          isListening
            ? 'simple-gentle-pulse border-[var(--simple-primary)] bg-[var(--simple-primary)] text-[var(--simple-primary-ink)] ring-4 ring-[var(--simple-primary)]/35'
            : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]'
        }`}
      >
        {isListening ? (
          <MicOff aria-hidden="true" className="h-6 w-6 shrink-0" />
        ) : (
          <Mic aria-hidden="true" className="h-6 w-6 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {status === 'heard' && heardText && (
        <p
          role="status"
          className="rounded-xl border border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] px-3 py-2 text-center text-[18px] font-bold text-[var(--simple-green-ink)]"
        >
          {t(lang, 'voice.heardPrefix', { text: heardText })}
        </p>
      )}

      {(status === 'not_understood' || status === 'error') && message && (
        <p
          role="status"
          className="rounded-xl border border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-3 py-2 text-center text-[18px] font-bold text-[var(--simple-amber-ink)]"
        >
          {message}
        </p>
      )}
    </div>
  );
};
