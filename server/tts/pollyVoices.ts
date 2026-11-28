export type SupportedSpeakLanguage = 'en' | 'hi' | 'ta' | 'bn' | 'mr';

export interface PollyVoiceSpec {
  status: 'SUPPORTED';
  voiceId: 'Kajal';
  engine: 'neural';
  languageCode: 'en-IN' | 'hi-IN';
}

export type PollyLanguageMapping = PollyVoiceSpec | 'UNSUPPORTED';

/**
 * Verified against AWS Polly (@aws-sdk/client-polly SynthesizeSpeechCommand):
 * - en (en-IN): Kajal (neural) — AWS Polly's neural Indian English voice.
 * - hi (hi-IN): Kajal (neural) — AWS Polly's neural bilingual Hindi/Indian English voice.
 * - ta, bn, mr: UNSUPPORTED — Amazon Polly does not natively support Tamil, Bengali, or Marathi.
 *   /api/speak returns HTTP 422 (UNSUPPORTED_LANGUAGE) so the client falls back to browser speechSynthesis.
 */
export const POLLY_VOICE_MAP: Record<SupportedSpeakLanguage, PollyLanguageMapping> = {
  en: {
    status: 'SUPPORTED',
    voiceId: 'Kajal',
    engine: 'neural',
    languageCode: 'en-IN',
  },
  hi: {
    status: 'SUPPORTED',
    voiceId: 'Kajal',
    engine: 'neural',
    languageCode: 'hi-IN',
  },
  ta: 'UNSUPPORTED',
  bn: 'UNSUPPORTED',
  mr: 'UNSUPPORTED',
};
