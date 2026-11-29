import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeHealthTrafficLight } from './healthSignal.ts';
import { computeAnalytics, parseRawStatement } from '../../statementParser.ts';

test('deterministic traffic light classifies steady, careful, and low readiness accurately', () => {
  const green = computeHealthTrafficLight({
    avgMonthlyIncome: 100000,
    avgMonthlyExpenses: 75000,
    volatilityScore: 10,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 1,
    topCustomerConcentration: 20,
  });
  assert.equal(green.status, 'green');
  assert.equal(green.wordKey, 'health.readyWord');
  assert.equal(green.safeDays, 29);

  const amberMargin = computeHealthTrafficLight({
    avgMonthlyIncome: 100000,
    avgMonthlyExpenses: 92000,
    volatilityScore: 12,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 0,
    topCustomerConcentration: 18,
  });
  assert.equal(amberMargin.status, 'amber');
  assert.equal(amberMargin.wordKey, 'health.carefulWord');

  const amberConcentration = computeHealthTrafficLight({
    avgMonthlyIncome: 100000,
    avgMonthlyExpenses: 70000,
    volatilityScore: 12,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 0,
    topCustomerConcentration: 40,
  });
  assert.equal(amberConcentration.status, 'amber');

  const redNegativeMargin = computeHealthTrafficLight({
    avgMonthlyIncome: 17000,
    avgMonthlyExpenses: 18800,
    volatilityScore: 20,
    volatilityLabel: 'Moderate Risk',
    lowBalanceDays: 13,
    topCustomerConcentration: 10,
  });
  assert.equal(redNegativeMargin.status, 'red');
  assert.equal(redNegativeMargin.wordKey, 'health.lowWord');
  assert.equal(redNegativeMargin.safeDays, 17);
});

test('the three synthetic shop statements map cleanly across green, amber, and red', () => {
  const loadStatus = (file: string) => {
    const raw = fs.readFileSync(`d:/UdhaarAi/src/data/${file}`, 'utf8');
    const analytics = computeAnalytics(parseRawStatement(raw));
    return computeHealthTrafficLight(analytics).status;
  };

  assert.equal(loadStatus('demo-vegetable-vendor.csv'), 'green');
  assert.equal(loadStatus('demo-tea-stall.csv'), 'amber');
  assert.equal(loadStatus('demo-mobile-repair.csv'), 'red');
});
