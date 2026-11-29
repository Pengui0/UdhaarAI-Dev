import type { LanguageCode } from '../../types';
import { en, SimpleStringKey, SimpleStrings } from './en';
import { hi } from './hi';
import { ta } from './ta';
import { bn } from './bn';
import { mr } from './mr';

export type { SimpleStringKey, SimpleStrings };

export interface SimpleLanguageOption {
  code: LanguageCode;
  /** Language name written in its own script. */
  nativeName: string;
  /** Short spoken label in that language when tapped. */
  spokenName: string;
  /** Whether the translation set is machine-written pending native review. */
  machineTranslated: boolean;
}

export const SIMPLE_LANGUAGES: readonly SimpleLanguageOption[] = [
  { code: 'hi', nativeName: 'हिन्दी', spokenName: 'हिन्दी', machineTranslated: true },
  { code: 'ta', nativeName: 'தமிழ்', spokenName: 'தமிழ்', machineTranslated: true },
  { code: 'bn', nativeName: 'বাংলা', spokenName: 'বাংলা', machineTranslated: true },
  { code: 'mr', nativeName: 'मराठी', spokenName: 'मराठी', machineTranslated: true },
  { code: 'en', nativeName: 'English', spokenName: 'English', machineTranslated: false },
] as const;

/**
 * English is human-authored; hi, ta, bn, and mr are machine-written
 * and tracked for native review in docs/STRINGS_REVIEW.csv.
 */
export const TRANSLATIONS: Record<LanguageCode, SimpleStrings> = {
  en,
  hi,
  ta,
  bn,
  mr,
};

const LANG_STORAGE_KEY = 'simple_lang';
let memoryLanguageFallback: LanguageCode = 'hi';

export function isLanguageCode(value: unknown): value is LanguageCode {
  return value === 'en' || value === 'hi' || value === 'ta' || value === 'bn' || value === 'mr';
}

export function loadSavedLanguage(): LanguageCode {
  if (typeof window === 'undefined') return memoryLanguageFallback;
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isLanguageCode(raw)) {
      memoryLanguageFallback = raw;
      return raw;
    }
  } catch {
    // Ignore storage read error
  }
  return memoryLanguageFallback;
}

export function saveLanguage(lang: LanguageCode): void {
  memoryLanguageFallback = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write error
  }
}

export function applyDocumentLanguage(lang: LanguageCode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

/**
 * Single rupee formatter for Simple mode using Indian digit grouping (e.g. ₹1,50,000).
 */
export function formatSimpleRupees(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = Math.abs(safe).toLocaleString('en-IN');
  return safe < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

function interpolate(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    return key in params ? String(params[key]) : `{${key}}`;
  });
}

function isDevEnv(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

/**
 * Resolves a localized string key with automatic English fallback.
 * Logs a console warning in dev mode only when a key is missing.
 */
export function t(
  lang: LanguageCode,
  key: SimpleStringKey,
  params?: Record<string, string | number>,
  dictionaries: Partial<Record<LanguageCode, Partial<SimpleStrings>>> = TRANSLATIONS,
  devMode: boolean = isDevEnv()
): string {
  const activeDict = dictionaries[lang];
  const candidate = activeDict?.[key];

  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    return interpolate(candidate, params);
  }

  if (devMode && lang !== 'en') {
    console.warn(`[i18n] Missing translation for "${lang}.${key}", falling back to English.`);
  }

  return interpolate(en[key], params);
}
