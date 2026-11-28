import crypto from 'node:crypto';
import {
  PollyClient,
  SynthesizeSpeechCommand,
  type SynthesizeSpeechCommandOutput,
} from '@aws-sdk/client-polly';
import { POLLY_VOICE_MAP, type SupportedSpeakLanguage } from './pollyVoices';

export interface PollyClientLike {
  send(
    command: SynthesizeSpeechCommand,
    options?: { abortSignal?: AbortSignal }
  ): Promise<SynthesizeSpeechCommandOutput>;
}

export interface PollyServiceOptions {
  client?: PollyClientLike;
  region?: string;
  maxCacheEntries?: number;
  timeoutMs?: number;
}

export class PollyTtsError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, statusCode: number, message: string) {
    super(message);
    this.name = 'PollyTtsError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

class LruAudioCache {
  private readonly maxEntries: number;
  private readonly store = new Map<string, Buffer>();

  constructor(maxEntries: number = 100) {
    this.maxEntries = maxEntries;
  }

  get(key: string): Buffer | undefined {
    const val = this.store.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.store.delete(key);
    this.store.set(key, val);
    return val;
  }

  set(key: string, value: Buffer): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  get size(): number {
    return this.store.size;
  }
}

async function streamToBuffer(audioStream: unknown): Promise<Buffer> {
  if (!audioStream) {
    throw new PollyTtsError('POLLY_EMPTY_AUDIO', 502, 'Amazon Polly returned an empty audio stream.');
  }
  if (Buffer.isBuffer(audioStream)) return audioStream;
  if (audioStream instanceof Uint8Array) return Buffer.from(audioStream);

  const maybeTransform = audioStream as { transformToByteArray?: () => Promise<Uint8Array> };
  if (typeof maybeTransform.transformToByteArray === 'function') {
    const bytes = await maybeTransform.transformToByteArray();
    return Buffer.from(bytes);
  }

  if (Symbol.asyncIterator in (audioStream as object)) {
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  throw new PollyTtsError('POLLY_UNREADABLE_AUDIO', 502, 'Could not read Amazon Polly audio stream.');
}

export class PollyTtsService {
  private readonly clientOverride?: PollyClientLike;
  private readonly region?: string;
  private readonly cache: LruAudioCache;
  private readonly timeoutMs: number;
  private cachedClient?: PollyClientLike;

  constructor(options: PollyServiceOptions = {}) {
    this.clientOverride = options.client;
    this.region = options.region ?? process.env.AWS_REGION?.trim();
    this.cache = new LruAudioCache(options.maxCacheEntries ?? 100);
    this.timeoutMs = options.timeoutMs ?? 15_000;
  }

  isConfigured(): boolean {
    return Boolean(this.clientOverride || this.region);
  }

  private getClient(): PollyClientLike {
    if (this.clientOverride) return this.clientOverride;
    if (!this.region) {
      throw new PollyTtsError(
        'POLLY_NOT_CONFIGURED',
        503,
        'Amazon Polly is not configured (AWS_REGION is unset).'
      );
    }
    if (!this.cachedClient) {
      // Credentials come strictly from the default AWS provider chain (EC2 IAM role / local profile)
      this.cachedClient = new PollyClient({ region: this.region });
    }
    return this.cachedClient;
  }

  async synthesize(
    text: string,
    language: SupportedSpeakLanguage
  ): Promise<{ audio: Buffer; voiceId: string; cached: boolean }> {
    const mapping = POLLY_VOICE_MAP[language];
    if (!mapping || mapping === 'UNSUPPORTED') {
      throw new PollyTtsError(
        'UNSUPPORTED_LANGUAGE',
        422,
        `Language "${language}" is not supported by Amazon Polly.`
      );
    }

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${mapping.voiceId}:${mapping.engine}:${mapping.languageCode}:${text}`)
      .digest('hex');

    const cachedAudio = this.cache.get(cacheKey);
    if (cachedAudio) {
      return { audio: cachedAudio, voiceId: mapping.voiceId, cached: true };
    }

    const client = this.getClient();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await client.send(
        new SynthesizeSpeechCommand({
          Engine: mapping.engine,
          LanguageCode: mapping.languageCode,
          OutputFormat: 'mp3',
          Text: text,
          VoiceId: mapping.voiceId,
        }),
        { abortSignal: controller.signal }
      );

      const audio = await streamToBuffer(response.AudioStream);
      if (audio.length === 0) {
        throw new PollyTtsError('POLLY_EMPTY_AUDIO', 502, 'Amazon Polly returned zero bytes.');
      }
      this.cache.set(cacheKey, audio);
      return { audio, voiceId: mapping.voiceId, cached: false };
    } catch (err) {
      if (err instanceof PollyTtsError) throw err;
      throw new PollyTtsError(
        'POLLY_SYNTHESIS_FAILED',
        502,
        'Speech synthesis via Amazon Polly failed.'
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
