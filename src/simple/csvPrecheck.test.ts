import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { precheckPaymentCsv } from './csvPrecheck.ts';

test('validates well-formed CSV including test-kirana-4months.csv', () => {
  const kirana = fs.readFileSync('d:/UdhaarAi/samples/test-kirana-4months.csv', 'utf8');
  const res = precheckPaymentCsv(kirana);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.ok(res.rowCount >= 40);
  }
});

test('flags missing header on line 1', () => {
  const res = precheckPaymentCsv('2026-01-02,CREDIT,500,chai\n');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.line, 1);
    assert.equal(res.messageKey, 'record.errBadHeader');
  }
});

test('flags fewer than 5 data rows', () => {
  const res = precheckPaymentCsv(
    'date,direction,amount,memo\n2026-01-01,CREDIT,500,a\n2026-01-02,DEBIT,100,b\n'
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.messageKey, 'record.errTooFewRows');
  }
});

test('names exact bad line number for bad date, bad direction, and non-numeric amount', () => {
  const badDate = precheckPaymentCsv(
    [
      'date,direction,amount,memo',
      '2026-01-01,CREDIT,500,a',
      '01-02-2026,CREDIT,500,b',
      '2026-01-03,CREDIT,500,c',
      '2026-01-04,CREDIT,500,d',
      '2026-01-05,CREDIT,500,e',
    ].join('\n')
  );
  assert.deepEqual(badDate, {
    ok: false,
    line: 3,
    messageKey: 'record.errBadDate',
    fixKey: 'record.fixBadDate',
  });

  const badDir = precheckPaymentCsv(
    [
      'date,direction,amount,memo',
      '2026-01-01,CREDIT,500,a',
      '2026-01-02,CREDIT,500,b',
      '2026-01-03,INFLOW,500,c',
      '2026-01-04,CREDIT,500,d',
      '2026-01-05,CREDIT,500,e',
    ].join('\n')
  );
  assert.deepEqual(badDir, {
    ok: false,
    line: 4,
    messageKey: 'record.errBadDirection',
    fixKey: 'record.fixBadDirection',
  });

  const badAmt = precheckPaymentCsv(
    [
      'date,direction,amount,memo',
      '2026-01-01,CREDIT,500,a',
      '2026-01-02,CREDIT,500,b',
      '2026-01-03,CREDIT,500,c',
      '2026-01-04,CREDIT,abc,d',
      '2026-01-05,CREDIT,500,e',
    ].join('\n')
  );
  assert.deepEqual(badAmt, {
    ok: false,
    line: 5,
    messageKey: 'record.errBadAmount',
    fixKey: 'record.fixBadAmount',
  });
});
