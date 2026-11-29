import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SimpleSpeechService,
  type SpeechAudioElementLike,
  type SpeechSynthesisLike,
  type SpeechUtteranceLike,
} from './speech.ts';

function createMockUtterance(text: string): SpeechUtteranceLike {
  return {
    text,
    lang: '',
    rate: 1,
    pitch: 1,
    voice: null,
    onstart: null,
    onend: null,
    onerror: null,
  };
}

test('Polly success plays cached audio and avoids repeat fetches on replay', async () => {
  let fetchCalls = 0;
  let playCalls = 0;
  let lastPlaybackRate = 1;

  const service = new SimpleSpeechService({
    fetchPolly: async () => {
      fetchCalls += 1;
      return new Response(new Blob(['fake-mp3'], { type: 'audio/mpeg' }), { status: 200 });
    },
    createAudio: () => {
      const audio: SpeechAudioElementLike = {
        src: '',
        playbackRate: 1,
        currentTime: 0,
        onended: null,
        onerror: null,
        async play() {
          playCalls += 1;
          lastPlaybackRate = audio.playbackRate;
          audio.onended?.();
        },
        pause() {},
      };
      return audio;
    },
    createObjectUrl: () => 'blob:mock-1',
    revokeObjectUrl: () => {},
    getSpeechSynthesis: () => null,
  });

  await service.speak('Namaste', 'hi');
  assert.equal(fetchCalls, 1);
  assert.equal(playCalls, 1);
  assert.equal(lastPlaybackRate, 1);
  assert.equal(service.isSpeaking, false);

  // Slow mode halves playbackRate and hits memory cache (no extra fetch)
  service.setSlowMode(true);
  await service.speak('Namaste', 'hi');
  assert.equal(fetchCalls, 1);
  assert.equal(playCalls, 2);
  assert.equal(lastPlaybackRate, 0.5);
});

test('422 from Polly falls back to browser speechSynthesis with best matching voice', async () => {
  const spoken: SpeechUtteranceLike[] = [];
  const hiVoice = { lang: 'hi-IN', name: 'Hindi India' } as SpeechSynthesisVoice;

  const synth: SpeechSynthesisLike = {
    getVoices: () => [hiVoice],
    cancel() {},
    speak(u) {
      const utt = u as unknown as SpeechUtteranceLike;
      spoken.push(utt);
      utt.onend?.();
    },
  };

  const service = new SimpleSpeechService({
    fetchPolly: async () => new Response('Unsupported', { status: 422 }),
    getSpeechSynthesis: () => synth,
    createUtterance: createMockUtterance,
  });

  await service.speak('नमस्ते', 'hi');
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, 'hi-IN');
  assert.equal(spoken[0].voice, hiVoice);
  assert.equal(service.getState().hasNoVoiceWarning, false);
});

test('no voices sets hasNoVoiceWarning without throwing', async () => {
  const spoken: SpeechUtteranceLike[] = [];
  const synth: SpeechSynthesisLike = {
    getVoices: () => [{ lang: 'en-US', name: 'US English' } as SpeechSynthesisVoice],
    cancel() {},
    speak(u) {
      const utt = u as unknown as SpeechUtteranceLike;
      spoken.push(utt);
      utt.onend?.();
    },
  };

  const service = new SimpleSpeechService({
    fetchPolly: async () => {
      throw new Error('Should not call Polly for Tamil');
    },
    getSpeechSynthesis: () => synth,
    createUtterance: createMockUtterance,
  });

  await service.speak('வணக்கம்', 'ta');
  assert.equal(service.getState().hasNoVoiceWarning, true);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].lang, 'ta-IN');
});

test('stop cancels both in-flight Polly speech and active speechSynthesis on navigation', async () => {
  let cancelCalls = 0;
  let playCalled = false;
  let resolveFetch!: (res: Response) => void;

  const synth: SpeechSynthesisLike = {
    getVoices: () => [],
    cancel() {
      cancelCalls += 1;
    },
    speak() {},
  };

  const service = new SimpleSpeechService({
    fetchPolly: () =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    createAudio: () => ({
      src: '',
      playbackRate: 1,
      currentTime: 0,
      onended: null,
      onerror: null,
      async play() {
        playCalled = true;
      },
      pause() {},
    }),
    createObjectUrl: () => 'blob:mock-cancel',
    revokeObjectUrl: () => {},
    getSpeechSynthesis: () => synth,
  });

  const pending = service.speak('Welcome', 'en');
  // Simulate user navigating away before Polly fetch settles
  service.stop();
  resolveFetch(new Response(new Blob(['late-mp3']), { status: 200 }));
  await pending;

  assert.equal(playCalled, false);
  assert.ok(cancelCalls >= 1);
  assert.equal(service.isSpeaking, false);
});
