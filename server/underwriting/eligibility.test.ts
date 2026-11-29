import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ELIGIBILITY_THRESHOLDS,
  ReasonCode,
  computeEligibility,
  type EligibilityAnalyticsInput,
  type EligibilityTxnCountsInput,
} from './eligibility.ts';

function passingInputs(): {
  analytics: EligibilityAnalyticsInput;
  txnCounts: EligibilityTxnCountsInput;
} {
  return {
    analytics: {
      monthsCovered: 4,
      avgMonthlyIncome: 30_000,
      avgMonthlyExpenses: 20_000,
      lowBalanceDays: 8, // 2/month across 4 months
      topCustomerConcentration: 25,
    },
    txnCounts: {
      creditCount: 40,
    },
  };
}

test('passes when all 6 gates meet or exceed thresholds', () => {
  const { analytics, txnCounts } = passingInputs();
  const res = computeEligibility(analytics, txnCounts);
  assert.equal(res.decision, 'ELIGIBLE');
  assert.deepEqual(res.reasons, []);
  assert.equal(res.checks.length, 6);
  assert.ok(res.checks.every((c) => c.passed));
});

test('monthsCovered gate: 2 fails with NEEDS_MORE_DATA, exact boundary 3 passes', () => {
  const { analytics, txnCounts } = passingInputs();

  const fail = computeEligibility({ ...analytics, monthsCovered: 2 }, txnCounts);
  assert.equal(fail.decision, 'NEEDS_MORE_DATA');
  assert.deepEqual(fail.reasons, [ReasonCode.TOO_FEW_MONTHS]);

  const boundary = computeEligibility(
    { ...analytics, monthsCovered: ELIGIBILITY_THRESHOLDS.MIN_MONTHS_COVERED, lowBalanceDays: 24 },
    txnCounts
  );
  assert.equal(boundary.decision, 'ELIGIBLE');
  assert.deepEqual(boundary.reasons, []);
});

test('creditCount gate: 29 fails with NEEDS_MORE_DATA, exact boundary 30 passes', () => {
  const { analytics } = passingInputs();

  const fail = computeEligibility(analytics, { creditCount: 29 });
  assert.equal(fail.decision, 'NEEDS_MORE_DATA');
  assert.deepEqual(fail.reasons, [ReasonCode.TOO_FEW_CREDITS]);

  const boundary = computeEligibility(analytics, {
    creditCount: ELIGIBILITY_THRESHOLDS.MIN_CREDIT_COUNT,
  });
  assert.equal(boundary.decision, 'ELIGIBLE');
});

test('avgMonthlyIncome gate: 14999 fails with NOT_YET, exact boundary 15000 passes', () => {
  const { analytics, txnCounts } = passingInputs();

  const fail = computeEligibility(
    { ...analytics, avgMonthlyIncome: 14_999, avgMonthlyExpenses: 10_000 },
    txnCounts
  );
  assert.equal(fail.decision, 'NOT_YET');
  assert.deepEqual(fail.reasons, [ReasonCode.LOW_INFLOW]);

  const boundary = computeEligibility(
    { ...analytics, avgMonthlyIncome: ELIGIBILITY_THRESHOLDS.MIN_AVG_MONTHLY_INFLOW, avgMonthlyExpenses: 10_000 },
    txnCounts
  );
  assert.equal(boundary.decision, 'ELIGIBLE');
});

test('net monthly cashflow gate: 0 fails with NOT_YET, 1 passes', () => {
  const { analytics, txnCounts } = passingInputs();

  const zeroNet = computeEligibility(
    { ...analytics, avgMonthlyIncome: 20_000, avgMonthlyExpenses: 20_000 },
    txnCounts
  );
  assert.equal(zeroNet.decision, 'NOT_YET');
  assert.deepEqual(zeroNet.reasons, [ReasonCode.NEGATIVE_CASHFLOW]);

  const negNet = computeEligibility(
    { ...analytics, avgMonthlyIncome: 20_000, avgMonthlyExpenses: 25_000 },
    txnCounts
  );
  assert.equal(negNet.decision, 'NOT_YET');
  assert.deepEqual(negNet.reasons, [ReasonCode.NEGATIVE_CASHFLOW]);

  const posNet = computeEligibility(
    { ...analytics, avgMonthlyIncome: 20_000, avgMonthlyExpenses: 19_999 },
    txnCounts
  );
  assert.equal(posNet.decision, 'ELIGIBLE');
});

test('low-balance days per month gate: normalises over monthsCovered; >8/mo fails, 8.0/mo passes', () => {
  const { analytics, txnCounts } = passingInputs();

  // 4 months * 8 = 32 -> 8.0/month passes; 33 -> 8.3/month fails
  const boundary = computeEligibility(
    { ...analytics, monthsCovered: 4, lowBalanceDays: 32 },
    txnCounts
  );
  assert.equal(boundary.decision, 'ELIGIBLE');
  const checkPass = boundary.checks.find((c) => c.code === ReasonCode.TOO_MANY_LOW_BALANCE_DAYS);
  assert.equal(checkPass?.actual, 8);

  const fail = computeEligibility(
    { ...analytics, monthsCovered: 4, lowBalanceDays: 33 },
    txnCounts
  );
  assert.equal(fail.decision, 'NOT_YET');
  assert.deepEqual(fail.reasons, [ReasonCode.TOO_MANY_LOW_BALANCE_DAYS]);
});

test('top customer concentration gate: 60.1 fails with NOT_YET, exact boundary 60 passes', () => {
  const { analytics, txnCounts } = passingInputs();

  const fail = computeEligibility(
    { ...analytics, topCustomerConcentration: 60.1 },
    txnCounts
  );
  assert.equal(fail.decision, 'NOT_YET');
  assert.deepEqual(fail.reasons, [ReasonCode.CUSTOMER_CONCENTRATION]);

  const boundary = computeEligibility(
    { ...analytics, topCustomerConcentration: ELIGIBILITY_THRESHOLDS.MAX_TOP_CUSTOMER_SHARE_PERCENT },
    txnCounts
  );
  assert.equal(boundary.decision, 'ELIGIBLE');
});

test('when both data gates and financial gates fail, NEEDS_MORE_DATA wins and all failed reasons are returned', () => {
  const res = computeEligibility(
    {
      monthsCovered: 1,
      avgMonthlyIncome: 8_000,
      avgMonthlyExpenses: 12_000,
      lowBalanceDays: 20,
      topCustomerConcentration: 75,
    },
    { creditCount: 12 }
  );

  assert.equal(res.decision, 'NEEDS_MORE_DATA');
  assert.deepEqual(res.reasons, [
    ReasonCode.TOO_FEW_MONTHS,
    ReasonCode.TOO_FEW_CREDITS,
    ReasonCode.LOW_INFLOW,
    ReasonCode.NEGATIVE_CASHFLOW,
    ReasonCode.TOO_MANY_LOW_BALANCE_DAYS,
    ReasonCode.CUSTOMER_CONCENTRATION,
  ]);
});
