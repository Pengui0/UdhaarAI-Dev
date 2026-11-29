import { POLLY_VOICE_MAP } from '../../server/tts/pollyVoices';
import type { LanguageCode } from '../types';

const LANG_BCP47: Record<LanguageCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
};

export interface SpeechAudioElementLike {
  src: string;
  playbackRate: number;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
  currentTime: number;
}

export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  voice: SpeechSynthesisVoice | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SpeechSynthesisLike {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices(): SpeechSynthesisVoice[];
  onvoiceschanged?: (() => void) | null;
}

export interface SimpleSpeechDeps {
  fetchPolly?: (text: string, lang: LanguageCode, signal?: AbortSignal) => Promise<Response>;
  getSpeechSynthesis?: () => SpeechSynthesisLike | null;
  createUtterance?: (text: string) => SpeechUtteranceLike;
  createAudio?: () => SpeechAudioElementLike | null;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
  timeoutMs?: number;
  maxCacheEntries?: number;
}

export interface SimpleSpeechState {
  isSpeaking: boolean;
  isLoading: boolean;
  isSlow: boolean;
  audioUnlocked: boolean;
  hasNoVoiceWarning: boolean;
  lastSpokenText: string;
}

export function isPollySupportedLanguage(lang: LanguageCode): boolean {
  return POLLY_VOICE_MAP[lang] !== 'UNSUPPORTED';
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: LanguageCode
): SpeechSynthesisVoice | null {
  const bcp47 = LANG_BCP47[lang] || 'en-IN';
  const shortCode = bcp47.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(shortCode)) ||
    null
  );
}

export class SimpleSpeechService {
  private readonly fetchPolly: (text: string, lang: LanguageCode, signal?: AbortSignal) => Promise<Response>;
  private readonly getSpeechSynthesis: () => SpeechSynthesisLike | null;
  private readonly createUtterance: (text: string) => SpeechUtteranceLike;
  private readonly createAudio: () => SpeechAudioElementLike | null;
  private readonly createObjectUrl: (blob: Blob) => string;
  private readonly revokeObjectUrl: (url: string) => void;
  private readonly timeoutMs: number;
  private readonly maxCacheEntries: number;

  private readonly cache = new Map<string, Blob>();
  private readonly listeners = new Set<(state: SimpleSpeechState) => void>();

  private activeAudio: SpeechAudioElementLike | null = null;
  private activeObjectUrl: string | null = null;
  private activeAbortController: AbortController | null = null;
  private runId = 0;

  private state: SimpleSpeechState = {
    isSpeaking: false,
    isLoading: false,
    isSlow: false,
    audioUnlocked: false,
    hasNoVoiceWarning: false,
    lastSpokenText: '',
  };

  constructor(deps: SimpleSpeechDeps = {}) {
    this.fetchPolly =
      deps.fetchPolly ||
      ((text, lang, signal) =>
        fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.slice(0, 1500), language: lang }),
          signal,
        }));

    this.getSpeechSynthesis =
      deps.getSpeechSynthesis ||
      (() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          return window.speechSynthesis as unknown as SpeechSynthesisLike;
        }
        return null;
      });

    this.createUtterance =
      deps.createUtterance ||
      ((text) => new SpeechSynthesisUtterance(text) as unknown as SpeechUtteranceLike);

    this.createAudio =
      deps.createAudio ||
      (() => (typeof Audio !== 'undefined' ? (new Audio() as unknown as SpeechAudioElementLike) : null));

    this.createObjectUrl = deps.createObjectUrl || ((blob) => URL.createObjectURL(blob));
    this.revokeObjectUrl = deps.revokeObjectUrl || ((url) => URL.revokeObjectURL(url));
    this.timeoutMs = deps.timeoutMs ?? 8_000;
    this.maxCacheEntries = deps.maxCacheEntries ?? 50;
  }

  getState(): SimpleSpeechState {
    return { ...this.state };
  }

  get isSpeaking(): boolean {
    return this.state.isSpeaking;
  }

  get isSlow(): boolean {
    return this.state.isSlow;
  }

  get audioUnlocked(): boolean {
    return this.state.audioUnlocked;
  }

  subscribe(listener: (state: SimpleSpeechState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateState(patch: Partial<SimpleSpeechState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.getState());
    }
  }

  unlock(): void {
    if (!this.state.audioUnlocked) {
      this.updateState({ audioUnlocked: true });
    }
  }

  setSlowMode(slow: boolean): void {
    if (this.state.isSlow !== slow) {
      this.updateState({ isSlow: slow });
      if (this.activeAudio) {
        this.activeAudio.playbackRate = slow ? 0.5 : 1.0;
      }
    }
  }

  toggleSlowMode(): boolean {
    const next = !this.state.isSlow;
    this.setSlowMode(next);
    return next;
  }

  stop(): void {
    this.runId += 1;

    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }

    if (this.activeAudio) {
      this.activeAudio.onended = null;
      this.activeAudio.onerror = null;
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore media reset errors
      }
      this.activeAudio = null;
    }

    if (this.activeObjectUrl) {
      try {
        this.revokeObjectUrl(this.activeObjectUrl);
      } catch {
        // Ignore URL revoke errors
      }
      this.activeObjectUrl = null;
    }

    const synth = this.getSpeechSynthesis();
    if (synth) {
      try {
        synth.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors
      }
    }

    if (this.state.isSpeaking || this.state.isLoading) {
      this.updateState({ isSpeaking: false, isLoading: false });
    }
  }

  clearNoVoiceWarning(): void {
    if (this.state.hasNoVoiceWarning) {
      this.updateState({ hasNoVoiceWarning: false });
    }
  }

  private cacheBlob(key: string, blob: Blob): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) {
        this.cache.delete(oldest);
      }
    }
    this.cache.set(key, blob);
  }

  private async playBlob(blob: Blob, currentRun: number): Promise<boolean> {
    if (currentRun !== this.runId) return false;
    const audio = this.createAudio();
    if (!audio) return false;

    const url = this.createObjectUrl(blob);
    this.activeAudio = audio;
    this.activeObjectUrl = url;
    audio.src = url;
    audio.playbackRate = this.state.isSlow ? 0.5 : 1.0;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (currentRun === this.runId) {
          this.updateState({ isSpeaking: false, isLoading: false });
        }
        resolve(ok);
      };

      audio.onended = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        if (this.activeObjectUrl === url) {
          try {
            this.revokeObjectUrl(url);
          } catch {
            // Ignore
          }
          this.activeObjectUrl = null;
        }
        finish(true);
      };

      audio.onerror = () => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        if (this.activeObjectUrl === url) {
          try {
            this.revokeObjectUrl(url);
          } catch {
            // Ignore
          }
          this.activeObjectUrl = null;
        }
        finish(false);
      };

      this.updateState({ isLoading: false, isSpeaking: true, hasNoVoiceWarning: false });
      Promise.resolve(audio.play()).catch(() => {
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        finish(false);
      });
    });
  }

  private speakViaBrowser(text: string, lang: LanguageCode, currentRun: number): void {
    if (currentRun !== this.runId) return;

    const synth = this.getSpeechSynthesis();
    if (!synth) {
      this.updateState({ isSpeaking: false, isLoading: false, hasNoVoiceWarning: true });
      return;
    }

    try {
      synth.cancel();
    } catch {
      // Ignore
    }

    const voices = synth.getVoices();
    const matchedVoice = pickBestVoice(voices, lang);
    const missingVoice = voices.length === 0 || !matchedVoice;

    this.updateState({
      isLoading: false,
      hasNoVoiceWarning: missingVoice,
    });

    if (voices.length === 0) {
      // Nothing to speak cleanly if browser reports zero voices, or try speaking once
      // and let onvoiceschanged update if voices appear later.
      if (!matchedVoice) {
        try {
          const utterance = this.createUtterance(text);
          utterance.lang = LANG_BCP47[lang] || 'en-IN';
          utterance.rate = this.state.isSlow ? 0.5 : 1.0;
          utterance.pitch = 1.0;
          utterance.onstart = () => {
            if (currentRun === this.runId) this.updateState({ isSpeaking: true });
          };
          utterance.onend = () => {
            if (currentRun === this.runId) this.updateState({ isSpeaking: false });
          };
          utterance.onerror = () => {
            if (currentRun === this.runId) this.updateState({ isSpeaking: false });
          };
          this.updateState({ isSpeaking: true });
          synth.speak(utterance as unknown as SpeechSynthesisUtterance);
        } catch {
          if (currentRun === this.runId) this.updateState({ isSpeaking: false });
        }
        return;
      }
    }

    const utterance = this.createUtterance(text);
    utterance.lang = LANG_BCP47[lang] || 'en-IN';
    utterance.rate = this.state.isSlow ? 0.5 : 1.0;
    utterance.pitch = 1.0;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onstart = () => {
      if (currentRun === this.runId) {
        this.updateState({ isSpeaking: true });
      }
    };
    utterance.onend = () => {
      if (currentRun === this.runId) {
        this.updateState({ isSpeaking: false });
      }
    };
    utterance.onerror = () => {
      if (currentRun === this.runId) {
        this.updateState({ isSpeaking: false });
      }
    };

    try {
      this.updateState({ isSpeaking: true });
      synth.speak(utterance as unknown as SpeechSynthesisUtterance);
    } catch {
      if (currentRun === this.runId) {
        this.updateState({ isSpeaking: false, hasNoVoiceWarning: true });
      }
    }
  }

  /**
   * Speaks text in the given language.
   * Uses Amazon Polly (/api/speak) when supported, with in-memory caching,
   * and falls back to browser speechSynthesis on 422/error/timeout or unsupported languages.
   */
  async speak(text: string, lang: LanguageCode): Promise<void> {
    const trimmed = text.trim().slice(0, 1500);
    if (!trimmed) return;

    this.stop();
    const currentRun = this.runId;
    this.updateState({ isLoading: true, hasNoVoiceWarning: false, lastSpokenText: trimmed });

    const cacheKey = `${lang}::${trimmed}`;

    if (isPollySupportedLanguage(lang)) {
      const cached = this.cache.get(cacheKey);
      if (cached) {
        const played = await this.playBlob(cached, currentRun);
        if (played || currentRun !== this.runId) return;
      }

      const controller = new AbortController();
      this.activeAbortController = controller;
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await this.fetchPolly(trimmed, lang, controller.signal);
        clearTimeout(timer);
        if (this.activeAbortController === controller) {
          this.activeAbortController = null;
        }
        if (currentRun !== this.runId) return;

        if (response.ok) {
          const blob = await response.blob();
          if (currentRun !== this.runId) return;
          this.cacheBlob(cacheKey, blob);
          const played = await this.playBlob(blob, currentRun);
          if (played || currentRun !== this.runId) return;
        }
      } catch {
        clearTimeout(timer);
        if (this.activeAbortController === controller) {
          this.activeAbortController = null;
        }
      }
    }

    if (currentRun !== this.runId) return;
    this.speakViaBrowser(trimmed, lang, currentRun);
  }
}

export const simpleSpeech = new SimpleSpeechService();

export const speak = (text: string, lang: LanguageCode) => simpleSpeech.speak(text, lang);
export const stop = () => simpleSpeech.stop();
export const isSpeaking = () => simpleSpeech.isSpeaking;
