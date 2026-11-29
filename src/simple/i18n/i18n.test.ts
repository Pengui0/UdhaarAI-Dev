import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSLATIONS,
  formatSimpleRupees,
  loadSavedLanguage,
  saveLanguage,
  t,
} from './index.ts';
import type { LanguageCode } from '../../types.ts';

test('all 5 language files have identical keys to English', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const langs: LanguageCode[] = ['hi', 'ta', 'bn', 'mr'];

  for (const lang of langs) {
    const keys = Object.keys(TRANSLATIONS[lang]).sort();
    assert.deepEqual(keys, enKeys, `Key mismatch in ${lang}.ts`);
    for (const key of enKeys) {
      const val = TRANSLATIONS[lang][key as keyof typeof TRANSLATIONS.en];
      assert.ok(val.trim().length > 0, `Empty string for ${lang}.${key}`);
    }
  }
});

test('all English sentences stay under 12 words', () => {
  for (const [key, text] of Object.entries(TRANSLATIONS.en)) {
    const sentences = text
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).filter(Boolean);
      assert.ok(
        words.length < 12,
        `Sentence too long (${words.length} words) in en.${key}: "${sentence}"`
      );
    }
  }
});

test('missing translation falls back to English and warns in dev only', () => {
  const warnings: string[] = [];
  const origWarn = console.warn;
  console.warn = (msg?: unknown) => {
    warnings.push(String(msg ?? ''));
  };

  try {
    const partialDicts = {
      en: TRANSLATIONS.en,
      hi: {},
    };

    const devResult = t('hi', 'common.tryAgain', undefined, partialDicts, true);
    assert.equal(devResult, 'Try again');
    assert.equal(warnings.length, 1);

    const prodResult = t('hi', 'common.tryAgain', undefined, partialDicts, false);
    assert.equal(prodResult, 'Try again');
    assert.equal(warnings.length, 1);
  } finally {
    console.warn = origWarn;
  }
});

test('formatSimpleRupees applies Indian digit grouping', () => {
  assert.equal(formatSimpleRupees(150000), '₹1,50,000');
  assert.equal(formatSimpleRupees(100), '₹100');
  assert.equal(formatSimpleRupees(-2500), '-₹2,500');
});

test('language preference falls back safely in memory without localStorage', () => {
  saveLanguage('ta');
  assert.equal(loadSavedLanguage(), 'ta');
  saveLanguage('hi');
  assert.equal(loadSavedLanguage(), 'hi');
});
