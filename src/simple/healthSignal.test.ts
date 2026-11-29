import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeHealthTrafficLight, getCheckCopyKeys } from './healthSignal.ts';
import { computeAnalytics, parseRawStatement } from '../../statementParser.ts';
import { computeEligibility } from '../../server/underwriting/eligibility.ts';

test('traffic light maps ELIGIBLE -> green, NOT_YET -> amber, NEEDS_MORE_DATA -> grey', () => {
  const base = {
    avgMonthlyIncome: 45_000,
    avgMonthlyExpenses: 30_000,
    volatilityScore: 10,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 2,
    topCustomerConcentration: 20,
    monthsCovered: 4,
  };

  const green = computeHealthTrafficLight({ ...base, decision: 'ELIGIBLE' });
  assert.equal(green.status, 'green');
  assert.equal(green.wordKey, 'health.readyWord');

  const amber = computeHealthTrafficLight({ ...base, decision: 'NOT_YET' });
  assert.equal(amber.status, 'amber');
  assert.equal(amber.wordKey, 'health.carefulWord');

  const grey = computeHealthTrafficLight({ ...base, decision: 'NEEDS_MORE_DATA' });
  assert.equal(grey.status, 'grey');
  assert.equal(grey.wordKey, 'health.needsMoreWord');
});

test('getCheckCopyKeys returns plain-word label and improvement keys for all 6 gates', () => {
  for (const code of [
    'TOO_FEW_MONTHS',
    'TOO_FEW_CREDITS',
    'LOW_INFLOW',
    'NEGATIVE_CASHFLOW',
    'TOO_MANY_LOW_BALANCE_DAYS',
    'CUSTOMER_CONCENTRATION',
  ]) {
    const copy = getCheckCopyKeys(code);
    assert.ok(copy, `Missing check copy for ${code}`);
  }
});

test('the three extended demo CSV presets resolve to ELIGIBLE (tea), ELIGIBLE higher (veg), NEEDS_MORE_DATA (mobile)', () => {
  const evalPreset = (file: string) => {
    const raw = fs.readFileSync(`d:/UdhaarAi/src/data/${file}`, 'utf8');
    const txns = parseRawStatement(raw);
    const analytics = computeAnalytics(txns);
    const creditCount = txns.filter(
      (t) => t.direction === 'CREDIT' && t.category !== 'PERSONAL_TRANSFER'
    ).length;
    const eligibility = computeEligibility(analytics, { creditCount });
    const light = computeHealthTrafficLight({
      ...analytics,
      decision: eligibility.decision,
    });
    return { analytics, eligibility, light };
  };

  const tea = evalPreset('demo-tea-stall.csv');
  const veg = evalPreset('demo-vegetable-vendor.csv');
  const mobile = evalPreset('demo-mobile-repair.csv');

  assert.equal(tea.eligibility.decision, 'ELIGIBLE');
  assert.equal(tea.light.status, 'green');

  assert.equal(veg.eligibility.decision, 'ELIGIBLE');
  assert.equal(veg.light.status, 'green');
  assert.ok(veg.analytics.avgMonthlyIncome > tea.analytics.avgMonthlyIncome);

  assert.equal(mobile.eligibility.decision, 'NEEDS_MORE_DATA');
  assert.equal(mobile.analytics.monthsCovered, 2);
  assert.equal(mobile.light.status, 'grey');
});
