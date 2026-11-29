import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  guardStep,
  loadUiMode,
  parseStepFromHash,
  saveUiMode,
} from './stepMachine.ts';
import { SIMPLE_STEPS } from './types.ts';

test('step machine advances and steps back across all 8 Simple screens', () => {
  assert.deepEqual(SIMPLE_STEPS, [
    'language',
    'consent',
    'about',
    'record',
    'health',
    'offer',
    'review',
    'repayment',
  ]);
  assert.equal(getNextStep('language'), 'consent');
  assert.equal(getNextStep('consent'), 'about');
  assert.equal(getNextStep('about'), 'record');
  assert.equal(getNextStep('record'), 'health');
  assert.equal(getNextStep('health'), 'offer');
  assert.equal(getNextStep('offer'), 'review');
  assert.equal(getNextStep('review'), 'repayment');
  assert.equal(getNextStep('repayment'), null);

  assert.equal(getPrevStep('language'), null);
  assert.equal(getPrevStep('consent'), 'language');
  assert.equal(getPrevStep('about'), 'consent');
  assert.equal(getPrevStep('record'), 'about');
  assert.equal(getPrevStep('health'), 'record');
  assert.equal(getPrevStep('offer'), 'health');
  assert.equal(getPrevStep('review'), 'offer');
  assert.equal(getPrevStep('repayment'), 'review');

  assert.equal(getStepNumber('language'), 1);
  assert.equal(getStepNumber('record'), 4);
  assert.equal(getStepNumber('repayment'), 8);
});

test('parseStepFromHash parses plain hashes and maps legacy #shop to record', () => {
  assert.equal(parseStepFromHash('#language'), 'language');
  assert.equal(parseStepFromHash('#consent'), 'consent');
  assert.equal(parseStepFromHash('#about'), 'about');
  assert.equal(parseStepFromHash('#record'), 'record');
  assert.equal(parseStepFromHash('#shop'), 'record');
  assert.equal(parseStepFromHash('#health'), 'health');
  assert.equal(parseStepFromHash('#offer'), 'offer');
  assert.equal(parseStepFromHash('#review'), 'review');
  assert.equal(parseStepFromHash('repayment'), 'repayment');
  assert.equal(parseStepFromHash('#unknown'), null);
  assert.equal(parseStepFromHash(''), null);
});

test('guardStep redirects any step after consent back to consent when unconsented', () => {
  assert.equal(guardStep('language', false), 'language');
  assert.equal(guardStep('consent', false), 'consent');

  for (const protectedStep of ['about', 'record', 'health', 'offer', 'review', 'repayment'] as const) {
    assert.equal(guardStep(protectedStep, false), 'consent');
    assert.equal(guardStep(protectedStep, true), protectedStep);
  }

  // Deep-linked hash without consent resolves to consent
  const parsedHash = parseStepFromHash('#offer') ?? 'language';
  assert.equal(guardStep(parsedHash, false), 'consent');
});

test('ui_mode defaults to simple and persists in memory even without window.localStorage', () => {
  assert.equal(loadUiMode(), 'simple');
  saveUiMode('advanced');
  assert.equal(loadUiMode(), 'advanced');
  saveUiMode('simple');
  assert.equal(loadUiMode(), 'simple');
});
