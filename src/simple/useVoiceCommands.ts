import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types';
import { t } from './i18n';
import { simpleSpeech } from './speech';

export type VoiceCommandAction =
  | 'next'
  | 'back'
  | 'repeat'
  | 'yes'
  | 'no'
  | 'help'
  | 'tea'
  | 'vegetable'
  | 'mobile';

export type VoiceCommandStatus =
  | 'idle'
  | 'listening'
  | 'heard'
  | 'not_understood'
  | 'error';

export const VOICE_SILENCE_TIMEOUT_MS = 6_000;

const RECOGNITION_LANG_MAP: Record<LanguageCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
};

const COMMAND_KEYS: ReadonlyArray<{
  action: VoiceCommandAction;
  vocabKey:
    | 'voice.vocab.next'
    | 'voice.vocab.back'
    | 'voice.vocab.repeat'
    | 'voice.vocab.yes'
    | 'voice.vocab.no'
    | 'voice.vocab.help'
    | 'voice.vocab.tea'
    | 'voice.vocab.vegetable'
    | 'voice.vocab.mobile';
}> = [
  { action: 'tea', vocabKey: 'voice.vocab.tea' },
  { action: 'vegetable', vocabKey: 'voice.vocab.vegetable' },
  { action: 'mobile', vocabKey: 'voice.vocab.mobile' },
  { action: 'next', vocabKey: 'voice.vocab.next' },
  { action: 'back', vocabKey: 'voice.vocab.back' },
  { action: 'repeat', vocabKey: 'voice.vocab.repeat' },
  { action: 'yes', vocabKey: 'voice.vocab.yes' },
  { action: 'no', vocabKey: 'voice.vocab.no' },
  { action: 'help', vocabKey: 'voice.vocab.help' },
];

export interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous?: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function normalizeTranscript(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?।|"'`~@#$%^&*()_+=\[\]{};:<>\/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches a spoken transcript leniently against the chosen language's fixed
 * vocabulary (with English synonyms also checked).
 */
export function matchVoiceCommand(
  transcript: string,
  lang: LanguageCode,
  includeShopNames: boolean = true
): VoiceCommandAction | null {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;

  const words = normalized.split(' ');

  for (const { action, vocabKey } of COMMAND_KEYS) {
    if (!includeShopNames && (action === 'tea' || action === 'vegetable' || action === 'mobile')) {
      continue;
    }

    const localizedList = t(lang, vocabKey)
      .split(',')
      .map((s) => normalizeTranscript(s))
      .filter(Boolean);
    const englishList =
      lang === 'en'
        ? []
        : t('en', vocabKey)
            .split(',')
            .map((s) => normalizeTranscript(s))
            .filter(Boolean);

    const candidates = [...localizedList, ...englishList];
    for (const phrase of candidates) {
      if (normalized === phrase) return action;
      if (phrase.includes(' ')) {
        if (normalized.includes(phrase)) return action;
      } else if (words.includes(phrase)) {
        return action;
      }
    }
  }

  return null;
}

export interface VoiceControllerDeps {
  getConstructor?: () => SpeechRecognitionConstructor | null;
  isOnline?: () => boolean;
  speakCue?: (text: string, lang: LanguageCode) => Promise<void>;
  stopSpeech?: () => void;
  silenceTimeoutMs?: number;
}

export interface VoiceSessionCallbacks {
  lang: LanguageCode;
  includeShopNames: boolean;
  onStatusChange: (status: VoiceCommandStatus, detail?: { heard?: string; errorMessage?: string }) => void;
  onAction: (action: VoiceCommandAction, rawTranscript: string) => void;
}

/**
 * Framework-agnostic controller around browser SpeechRecognition so both the
 * React hook and unit tests share identical state transitions and guards.
 */
export function createVoiceCommandController(deps: VoiceControllerDeps = {}) {
  const getCtor = deps.getConstructor || getSpeechRecognitionConstructor;
  const checkOnline =
    deps.isOnline ||
    (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const speakCue = deps.speakCue || ((text, lang) => simpleSpeech.speak(text, lang));
  const stopSpeech = deps.stopSpeech || (() => simpleSpeech.stop());
  const silenceTimeoutMs = deps.silenceTimeoutMs ?? VOICE_SILENCE_TIMEOUT_MS;

  let activeRec: SpeechRecognitionLike | null = null;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let sessionId = 0;

  const clearSilenceTimer = () => {
    if (silenceTimer !== null) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const stop = () => {
    sessionId += 1;
    clearSilenceTimer();
    if (activeRec) {
      const rec = activeRec;
      activeRec = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors on unstarted recognition
      }
    }
  };

  const start = async (callbacks: VoiceSessionCallbacks): Promise<void> => {
    const Ctor = getCtor();
    if (!Ctor) return;

    stop();
    const mySession = sessionId;

    if (!checkOnline()) {
      const msg = t(callbacks.lang, 'voice.offline');
      callbacks.onStatusChange('error', { errorMessage: msg });
      void speakCue(msg, callbacks.lang);
      return;
    }

    stopSpeech();
    callbacks.onStatusChange('listening');

    // Start recognition immediately. The speech cue uses async TTS and can still
    // be playing when its promise resolves, causing the microphone to hear the
    // app's own prompt (or delaying mic startup when Polly is unavailable).
    if (mySession !== sessionId) return;

    const rec = new Ctor();
    activeRec = rec;
    rec.lang = RECOGNITION_LANG_MAP[callbacks.lang] || 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.continuous = false;

    let handled = false;

    const armTimeout = () => {
      clearSilenceTimer();
      silenceTimer = setTimeout(() => {
        if (mySession !== sessionId || handled) return;
        handled = true;
        stop();
        const hint = t(callbacks.lang, 'voice.notUnderstood');
        callbacks.onStatusChange('not_understood', { errorMessage: hint });
        void speakCue(hint, callbacks.lang);
      }, silenceTimeoutMs);
    };

    rec.onresult = (event) => {
      if (mySession !== sessionId || handled) return;
      handled = true;
      clearSilenceTimer();
      activeRec = null;

      const firstResult = event.results?.[0];
      let matchedAction: VoiceCommandAction | null = null;
      let bestTranscript = '';

      if (firstResult) {
        for (let i = 0; i < firstResult.length; i += 1) {
          const candidate = firstResult[i]?.transcript || '';
          if (!bestTranscript && candidate.trim()) {
            bestTranscript = candidate.trim();
          }
          const action = matchVoiceCommand(
            candidate,
            callbacks.lang,
            callbacks.includeShopNames
          );
          if (action) {
            matchedAction = action;
            bestTranscript = candidate.trim();
            break;
          }
        }
      }

      if (matchedAction) {
        callbacks.onStatusChange('heard', { heard: bestTranscript });
        callbacks.onAction(matchedAction, bestTranscript);
      } else {
        const hint = t(callbacks.lang, 'voice.notUnderstood');
        callbacks.onStatusChange('not_understood', {
          heard: bestTranscript || undefined,
          errorMessage: hint,
        });
        void speakCue(hint, callbacks.lang);
      }
    };

    rec.onerror = (event) => {
      if (mySession !== sessionId || handled) return;
      handled = true;
      clearSilenceTimer();
      activeRec = null;

      const errCode = event?.error || '';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        const msg = t(callbacks.lang, 'voice.permissionDenied');
        callbacks.onStatusChange('error', { errorMessage: msg });
        void speakCue(msg, callbacks.lang);
      } else if (errCode === 'network') {
        const msg = t(callbacks.lang, 'voice.offline');
        callbacks.onStatusChange('error', { errorMessage: msg });
        void speakCue(msg, callbacks.lang);
      } else {
        const hint = t(callbacks.lang, 'voice.notUnderstood');
        callbacks.onStatusChange('not_understood', { errorMessage: hint });
        void speakCue(hint, callbacks.lang);
      }
    };

    rec.onend = () => {
      if (mySession !== sessionId || handled) return;
      handled = true;
      clearSilenceTimer();
      activeRec = null;
      const hint = t(callbacks.lang, 'voice.notUnderstood');
      callbacks.onStatusChange('not_understood', { errorMessage: hint });
      void speakCue(hint, callbacks.lang);
    };

    armTimeout();
    try {
      rec.start();
    } catch {
      handled = true;
      clearSilenceTimer();
      activeRec = null;
      const hint = t(callbacks.lang, 'voice.notUnderstood');
      callbacks.onStatusChange('not_understood', { errorMessage: hint });
      void speakCue(hint, callbacks.lang);
    }
  };

  return {
    isSupported: () => Boolean(getCtor()),
    start,
    stop,
  };
}

export interface UseVoiceCommandsOptions {
  lang: LanguageCode;
  includeShopNames?: boolean;
  onCommand: (action: VoiceCommandAction) => void;
}

export function useVoiceCommands({
  lang,
  includeShopNames = false,
  onCommand,
}: UseVoiceCommandsOptions) {
  const [status, setStatus] = useState<VoiceCommandStatus>('idle');
  const [heardText, setHeardText] = useState<string>('');
  const [message, setMessage] = useState<string>('');

  const controllerRef = useRef<ReturnType<typeof createVoiceCommandController> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createVoiceCommandController();
  }

  const isSupported = controllerRef.current.isSupported();
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  const stopListening = useCallback(() => {
    controllerRef.current?.stop();
    setStatus('idle');
  }, []);

  const resetFeedback = useCallback(() => {
    controllerRef.current?.stop();
    setStatus('idle');
    setHeardText('');
    setMessage('');
  }, []);

  const startListening = useCallback(() => {
    if (!controllerRef.current?.isSupported()) return;
    setHeardText('');
    setMessage('');
    void controllerRef.current.start({
      lang,
      includeShopNames,
      onStatusChange: (nextStatus, detail) => {
        setStatus(nextStatus);
        if (detail?.heard) setHeardText(detail.heard);
        if (detail?.errorMessage) setMessage(detail.errorMessage);
      },
      onAction: (action) => {
        onCommandRef.current(action);
      },
    });
  }, [includeShopNames, lang]);

  useEffect(() => {
    return () => {
      controllerRef.current?.stop();
    };
  }, []);

  return {
    isSupported,
    status,
    heardText,
    message,
    startListening,
    stopListening,
    resetFeedback,
  };
}
