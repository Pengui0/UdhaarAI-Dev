import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  loadUiMode,
  parseStepFromHash,
  saveUiMode,
} from './stepMachine.ts';

test('step machine advances and steps back across all 5 Simple screens', () => {
  assert.equal(getNextStep('language'), 'shop');
  assert.equal(getNextStep('shop'), 'health');
  assert.equal(getNextStep('health'), 'offer');
  assert.equal(getNextStep('offer'), 'repayment');
  assert.equal(getNextStep('repayment'), null);

  assert.equal(getPrevStep('language'), null);
  assert.equal(getPrevStep('shop'), 'language');
  assert.equal(getPrevStep('health'), 'shop');
  assert.equal(getPrevStep('offer'), 'health');
  assert.equal(getPrevStep('repayment'), 'offer');

  assert.equal(getStepNumber('language'), 1);
  assert.equal(getStepNumber('repayment'), 5);
});

test('parseStepFromHash parses plain hashes and rejects invalid values', () => {
  assert.equal(parseStepFromHash('#language'), 'language');
  assert.equal(parseStepFromHash('#health'), 'health');
  assert.equal(parseStepFromHash('repayment'), 'repayment');
  assert.equal(parseStepFromHash('#unknown'), null);
  assert.equal(parseStepFromHash(''), null);
});

test('ui_mode defaults to simple and persists in memory even without window.localStorage', () => {
  assert.equal(loadUiMode(), 'simple');
  saveUiMode('advanced');
  assert.equal(loadUiMode(), 'advanced');
  saveUiMode('simple');
  assert.equal(loadUiMode(), 'simple');
});
