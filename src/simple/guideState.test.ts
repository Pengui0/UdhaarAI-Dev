import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasSeenFirstRunGuide,
  markFirstRunGuideSeen,
  resetFirstRunGuideForTest,
} from './guideState.ts';
import { getHelpSpokenText } from './components/HelpSheet.tsx';
import { SIMPLE_STEPS } from './types.ts';

test('first-run guide remembers seen state with safe memory fallback', () => {
  resetFirstRunGuideForTest();
  assert.equal(hasSeenFirstRunGuide(), false);
  markFirstRunGuideSeen();
  assert.equal(hasSeenFirstRunGuide(), true);
  resetFirstRunGuideForTest();
});

test('HelpSheet provides three short spoken lines for every Simple screen', () => {
  for (const step of SIMPLE_STEPS) {
    const enHelp = getHelpSpokenText('en', step);
    const hiHelp = getHelpSpokenText('hi', step);
    assert.ok(enHelp.split('.').filter((s) => s.trim()).length >= 3);
    assert.ok(hiHelp.trim().length > 0);
  }
});
