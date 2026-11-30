import test from 'node:test';
import assert from 'node:assert/strict';
import { t } from './i18n/index.ts';
import {
  createVoiceCommandController,
  matchVoiceCommand,
  type SpeechRecognitionLike,
  type VoiceCommandAction,
  type VoiceCommandStatus,
} from './useVoiceCommands.ts';

test('matchVoiceCommand handles lowercase, punctuation, and all 5 languages', () => {
  assert.equal(matchVoiceCommand('  Next! ', 'en'), 'next');
  assert.equal(matchVoiceCommand('Go Back.', 'en'), 'back');
  assert.equal(matchVoiceCommand('आगे', 'hi'), 'next');
  assert.equal(matchVoiceCommand('चाय दुकान', 'hi', true), 'tea');
  assert.equal(matchVoiceCommand('चाय', 'hi', false), null);
  assert.equal(matchVoiceCommand('அடுத்து', 'ta'), 'next');
  assert.equal(matchVoiceCommand('হ্যাঁ', 'bn'), 'yes');
  assert.equal(matchVoiceCommand('मदत', 'mr'), 'help');
});

test('feature detection returns unsupported cleanly when SpeechRecognition is missing', () => {
  const controller = createVoiceCommandController({
    getConstructor: () => null,
  });
  assert.equal(controller.isSupported(), false);
});

test('mocked SpeechRecognition recognizes command and updates heard state', async () => {
  let instance!: SpeechRecognitionLike;
  const statuses: VoiceCommandStatus[] = [];
  const actions: VoiceCommandAction[] = [];
  const spokenCues: string[] = [];

  class MockRec implements SpeechRecognitionLike {
    lang = '';
    interimResults = false;
    maxAlternatives = 1;
    onresult = null;
    onerror = null;
    onend = null;
    constructor() {
      instance = this;
    }
    start() {}
    stop() {}
  }

  const controller = createVoiceCommandController({
    getConstructor: () => MockRec,
    isOnline: () => true,
    speakCue: async (text) => {
      spokenCues.push(text);
    },
    stopSpeech: () => {},
    silenceTimeoutMs: 500,
  });

  await controller.start({
    lang: 'hi',
    includeShopNames: true,
    onStatusChange: (status) => statuses.push(status),
    onAction: (action) => actions.push(action),
  });

  assert.equal(instance.lang, 'hi-IN');
  assert.deepEqual(spokenCues, []);
  assert.equal(statuses[0], 'listening');

  instance.onresult?.({
    results: [[{ transcript: 'चाय!' }]],
  });

  assert.deepEqual(actions, ['tea']);
  assert.equal(statuses[statuses.length - 1], 'heard');
});

test('permission denied and offline errors trigger plain spoken messages', async () => {
  let instance!: SpeechRecognitionLike;
  const spoken: string[] = [];
  let lastMsg = '';
  let lastStatus: VoiceCommandStatus = 'idle';

  class MockRec implements SpeechRecognitionLike {
    lang = '';
    interimResults = false;
    maxAlternatives = 1;
    onresult = null;
    onerror = null;
    onend = null;
    constructor() {
      instance = this;
    }
    start() {}
    stop() {}
  }

  // 1. Offline check
  const offlineController = createVoiceCommandController({
    getConstructor: () => MockRec,
    isOnline: () => false,
    speakCue: async (text) => {
      spoken.push(text);
    },
    stopSpeech: () => {},
  });

  await offlineController.start({
    lang: 'en',
    includeShopNames: false,
    onStatusChange: (s, d) => {
      lastStatus = s;
      lastMsg = d?.errorMessage || '';
    },
    onAction: () => {},
  });

  assert.equal(lastStatus, 'error');
  assert.equal(lastMsg, t('en', 'voice.offline'));
  assert.equal(spoken[0], t('en', 'voice.offline'));

  // 2. Permission denied error event
  const permController = createVoiceCommandController({
    getConstructor: () => MockRec,
    isOnline: () => true,
    speakCue: async (text) => {
      spoken.push(text);
    },
    stopSpeech: () => {},
  });

  await permController.start({
    lang: 'en',
    includeShopNames: false,
    onStatusChange: (s, d) => {
      lastStatus = s;
      lastMsg = d?.errorMessage || '';
    },
    onAction: () => {},
  });

  instance.onerror?.({ error: 'not-allowed' });
  assert.equal(lastStatus, 'error');
  assert.equal(lastMsg, 'Mic is blocked. Use the buttons on screen.');
  assert.equal(spoken[spoken.length - 1], 'Mic is blocked. Use the buttons on screen.');
});

test('silence timeout stops listening and speaks retry hint', async () => {
  let stopCalled = 0;
  let lastStatus: VoiceCommandStatus = 'idle';
  const spoken: string[] = [];

  class MockRec implements SpeechRecognitionLike {
    lang = '';
    interimResults = false;
    maxAlternatives = 1;
    onresult = null;
    onerror = null;
    onend = null;
    start() {}
    stop() {
      stopCalled += 1;
    }
  }

  const controller = createVoiceCommandController({
    getConstructor: () => MockRec,
    isOnline: () => true,
    speakCue: async (text) => {
      spoken.push(text);
    },
    stopSpeech: () => {},
    silenceTimeoutMs: 25,
  });

  await controller.start({
    lang: 'en',
    includeShopNames: false,
    onStatusChange: (s) => {
      lastStatus = s;
    },
    onAction: () => {},
  });

  await new Promise((r) => setTimeout(r, 50));
  assert.equal(stopCalled, 1);
  assert.equal(lastStatus, 'not_understood');
  assert.equal(
    spoken[spoken.length - 1],
    'I did not hear a command. Press Speak, then say one short command like “next” or “help”.'
  );
});
