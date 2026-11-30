import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONSENT_VERSION,
  canAcceptConsent,
  consumePendingConsent,
  createConsentRecord,
  runDeleteMyRecord,
} from './consentController.ts';

test('Agree and continue stays disabled until both consent checkboxes are ticked', () => {
  assert.equal(canAcceptConsent(false, false), false);
  assert.equal(canAcceptConsent(true, false), false);
  assert.equal(canAcceptConsent(false, true), false);
  assert.equal(canAcceptConsent(true, true), true);
});

test('createConsentRecord builds consent-v1 metadata and consumes once on first parse call', () => {
  const fixedDate = new Date('2026-11-30T07:30:00.000Z');
  const record = createConsentRecord(fixedDate);
  assert.equal(record.version, CONSENT_VERSION);
  assert.equal(record.timestamp, '2026-11-30T07:30:00.000Z');

  const first = consumePendingConsent(record);
  assert.deepEqual(first.consentPayload, {
    version: CONSENT_VERSION,
    timestamp: '2026-11-30T07:30:00.000Z',
  });
  assert.equal(first.remainingConsent, null);

  const second = consumePendingConsent(first.remainingConsent);
  assert.equal(second.consentPayload, undefined);
  assert.equal(second.remainingConsent, null);
});

test('runDeleteMyRecord invokes delete API and clears local state only on confirmation', async () => {
  let cleared = 0;
  const ok = await runDeleteMyRecord(
    async () => ({ deleted: true }),
    () => {
      cleared += 1;
    }
  );
  assert.equal(ok, true);
  assert.equal(cleared, 1);

  const failed = await runDeleteMyRecord(
    async () => ({ deleted: false }),
    () => {
      cleared += 1;
    }
  );
  assert.equal(failed, false);
  assert.equal(cleared, 1);
});
