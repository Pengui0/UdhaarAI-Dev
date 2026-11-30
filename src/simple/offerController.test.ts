import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampOfferAmount,
  computeSlowWeekComparison,
  formatEligibilityMetric,
  resolveLoanDecision,
} from './offerController.ts';

test('resolveLoanDecision keeps a positive legacy offer eligible when decision is missing', () => {
  assert.equal(resolveLoanDecision({ eligibleAmount: 25000 }), 'ELIGIBLE');
});

test('resolveLoanDecision honors an explicit underwriting decision', () => {
  assert.equal(
    resolveLoanDecision({ decision: 'NOT_YET', eligibleAmount: 150000 }),
    'NOT_YET'
  );
  assert.equal(
    resolveLoanDecision({ decision: 'NEEDS_MORE_DATA', eligibleAmount: 150000 }),
    'NEEDS_MORE_DATA'
  );
});

test('resolveLoanDecision rejects a report without a decision or positive offer', () => {
  assert.equal(resolveLoanDecision({ eligibleAmount: 0 }), 'NOT_YET');
});

test('clampOfferAmount keeps amount inside [min, max] as multiples of 5000', () => {
  assert.equal(clampOfferAmount(10000, 25000, 70000), 25000);
  assert.equal(clampOfferAmount(95000, 25000, 70000), 70000);
  assert.equal(clampOfferAmount(47600, 25000, 70000), 50000);
  assert.equal(clampOfferAmount(42400, 25000, 70000), 40000);
  assert.equal(clampOfferAmount(Number.NaN, 25000, 70000), 70000);
});

test('computeSlowWeekComparison derives illustrative half-week sales vs fixed EMI', () => {
  const cmp = computeSlowWeekComparison(85000, 6, 77245, 9);
  assert.ok(cmp.avgWeeklySales > 0);
  assert.equal(cmp.slowWeekSales, Math.round(cmp.avgWeeklySales * 0.5));
  assert.ok(cmp.fixedWeeklyEmi > cmp.planSlowWeekPayment);
});

test('formatEligibilityMetric formats all 6 gate units consistently', () => {
  assert.equal(formatEligibilityMetric('TOO_FEW_MONTHS', 4), '4 mo');
  assert.equal(formatEligibilityMetric('TOO_FEW_CREDITS', 40), '40');
  assert.equal(formatEligibilityMetric('LOW_INFLOW', 15000), '₹15,000');
  assert.equal(formatEligibilityMetric('NEGATIVE_CASHFLOW', -1200), '-₹1,200');
  assert.equal(formatEligibilityMetric('TOO_MANY_LOW_BALANCE_DAYS', 1.5), '1.5/mo');
  assert.equal(formatEligibilityMetric('CUSTOMER_CONCENTRATION', 31.2), '31.2%');
});
