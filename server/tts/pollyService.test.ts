import assert from 'node:assert/strict';
import test from 'node:test';
import type { SynthesizeSpeechCommandOutput } from '@aws-sdk/client-polly';
import { PollyTtsError, PollyTtsService, type PollyClientLike } from './pollyService';
import { POLLY_VOICE_MAP } from './pollyVoices';

function mockPollyOutput(bytes: Uint8Array): SynthesizeSpeechCommandOutput {
  return {
    $metadata: { httpStatusCode: 200 },
    ContentType: 'audio/mpeg',
    RequestCharacters: 10,
    AudioStream: {
      async transformToByteArray() {
        return bytes;
      },
    } as SynthesizeSpeechCommandOutput['AudioStream'],
  };
}

test('POLLY_VOICE_MAP uses neural Kajal for en and hi, and marks ta, bn, mr as UNSUPPORTED', () => {
  assert.deepEqual(POLLY_VOICE_MAP.en, {
    status: 'SUPPORTED',
    voiceId: 'Kajal',
    engine: 'neural',
    languageCode: 'en-IN',
  });
  assert.deepEqual(POLLY_VOICE_MAP.hi, {
    status: 'SUPPORTED',
    voiceId: 'Kajal',
    engine: 'neural',
    languageCode: 'hi-IN',
  });
  assert.equal(POLLY_VOICE_MAP.ta, 'UNSUPPORTED');
  assert.equal(POLLY_VOICE_MAP.bn, 'UNSUPPORTED');
  assert.equal(POLLY_VOICE_MAP.mr, 'UNSUPPORTED');
});

test('PollyTtsService throws 422 UNSUPPORTED_LANGUAGE for ta, bn, and mr without calling Polly', async () => {
  let called = false;
  const mockClient: PollyClientLike = {
    async send() {
      called = true;
      return mockPollyOutput(new Uint8Array([1, 2, 3]));
    },
  };
  const service = new PollyTtsService({ client: mockClient, region: 'ap-south-1' });

  for (const lang of ['ta', 'bn', 'mr'] as const) {
    await assert.rejects(
      () => service.synthesize('Test explanation text', lang),
      (err: unknown) =>
        err instanceof PollyTtsError &&
        err.statusCode === 422 &&
        err.code === 'UNSUPPORTED_LANGUAGE'
    );
  }
  assert.equal(called, false);
});

test('PollyTtsService synthesizes supported languages and serves repeated calls from LRU cache', async () => {
  let pollyCalls = 0;
  const fakeMp3 = Buffer.from([0x49, 0x44, 0x33, 0x03]);
  const mockClient: PollyClientLike = {
    async send(command) {
      pollyCalls++;
      assert.equal(command.input.VoiceId, 'Kajal');
      assert.equal(command.input.Engine, 'neural');
      assert.equal(command.input.OutputFormat, 'mp3');
      return mockPollyOutput(fakeMp3);
    },
  };

  const service = new PollyTtsService({
    client: mockClient,
    region: 'ap-south-1',
    maxCacheEntries: 2,
  });

  const first = await service.synthesize('Hello merchant', 'en');
  assert.equal(first.cached, false);
  assert.equal(first.voiceId, 'Kajal');
  assert.deepEqual(first.audio, fakeMp3);
  assert.equal(pollyCalls, 1);

  const second = await service.synthesize('Hello merchant', 'en');
  assert.equal(second.cached, true);
  assert.deepEqual(second.audio, fakeMp3);
  assert.equal(pollyCalls, 1);

  // Evict oldest after inserting 2 more distinct items (maxCacheEntries = 2)
  await service.synthesize('Second text', 'hi');
  await service.synthesize('Third text', 'en');
  assert.equal(pollyCalls, 3);

  const afterEviction = await service.synthesize('Hello merchant', 'en');
  assert.equal(afterEviction.cached, false);
  assert.equal(pollyCalls, 4);
});

test('PollyTtsService throws 503 POLLY_NOT_CONFIGURED when AWS_REGION is unset and 502 on client failure', async () => {
  const unconfigured = new PollyTtsService({ region: '' });
  await assert.rejects(
    () => unconfigured.synthesize('Hello', 'en'),
    (err: unknown) =>
      err instanceof PollyTtsError &&
      err.statusCode === 503 &&
      err.code === 'POLLY_NOT_CONFIGURED'
  );

  const failingClient: PollyClientLike = {
    async send() {
      throw new Error('CredentialsProviderError: Could not load credentials');
    },
  };
  const failing = new PollyTtsService({ client: failingClient, region: 'ap-south-1' });
  await assert.rejects(
    () => failing.synthesize('Hello', 'hi'),
    (err: unknown) =>
      err instanceof PollyTtsError &&
      err.statusCode === 502 &&
      err.code === 'POLLY_SYNTHESIS_FAILED'
  );
});
