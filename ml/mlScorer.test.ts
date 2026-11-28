import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { computeMlCreditScore } from '../mlScorer';

interface ParityFixture {
  features: {
    savingsRate: number;
    volatilityScore: number;
    lowBalanceDays: number;
    topCustomerConcentration: number;
  };
  expectedDefaultProbability: number;
  expectedCreditScore: number;
}

function toScorerInput(f: ParityFixture['features']) {
  const avgMonthlyIncome = 100000;
  const avgMonthlyExpenses = avgMonthlyIncome * (1 - f.savingsRate);
  return {
    avgMonthlyIncome,
    avgMonthlyExpenses,
    volatilityScore: f.volatilityScore,
    lowBalanceDays: f.lowBalanceDays,
    topCustomerConcentration: f.topCustomerConcentration,
  };
}

test('mlScorer.ts matches Python logistic regression fixtures across 20 fixed vectors', () => {
  const fixturesPath = path.resolve(process.cwd(), 'ml', 'parity_fixtures.json');
  const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf-8')) as ParityFixture[];
  assert.equal(fixtures.length, 20);

  for (let i = 0; i < fixtures.length; i++) {
    const fixture = fixtures[i];
    const result = computeMlCreditScore(toScorerInput(fixture.features));
    assert.ok(
      Math.abs(result.creditScore - fixture.expectedCreditScore) <= 1,
      `Fixture ${i}: TS score ${result.creditScore} != Python ${fixture.expectedCreditScore}`
    );
    assert.ok(
      Math.abs(result.defaultProbability - fixture.expectedDefaultProbability) <= 0.002,
      `Fixture ${i}: TS prob ${result.defaultProbability} != Python ${fixture.expectedDefaultProbability}`
    );
  }
});

test('monotonicity: higher income stability must not lower score; more low-balance days or concentration must not raise score', () => {
  const baselines = [
    { avgMonthlyIncome: 100000, avgMonthlyExpenses: 70000, volatilityScore: 20, lowBalanceDays: 4, topCustomerConcentration: 20 },
    { avgMonthlyIncome: 60000, avgMonthlyExpenses: 54000, volatilityScore: 30, lowBalanceDays: 8, topCustomerConcentration: 35 },
    { avgMonthlyIncome: 150000, avgMonthlyExpenses: 90000, volatilityScore: 12, lowBalanceDays: 1, topCustomerConcentration: 10 },
  ];

  for (const base of baselines) {
    const baseScore = computeMlCreditScore(base).creditScore;

    // 1. Higher income stability (lower volatilityScore) must not lower score
    const moreStableScore = computeMlCreditScore({
      ...base,
      volatilityScore: Math.max(1, base.volatilityScore - 8),
    }).creditScore;
    assert.ok(
      moreStableScore >= baseScore,
      `Higher stability lowered score: ${moreStableScore} < ${baseScore}`
    );

    // 2. More low-balance days must not raise score
    const moreLowBalanceScore = computeMlCreditScore({
      ...base,
      lowBalanceDays: base.lowBalanceDays + 5,
    }).creditScore;
    assert.ok(
      moreLowBalanceScore <= baseScore,
      `More low-balance days raised score: ${moreLowBalanceScore} > ${baseScore}`
    );

    // 3. Higher customer concentration must not raise score
    const higherConcScore = computeMlCreditScore({
      ...base,
      topCustomerConcentration: Math.min(95, base.topCustomerConcentration + 20),
    }).creditScore;
    assert.ok(
      higherConcScore <= baseScore,
      `Higher concentration raised score: ${higherConcScore} > ${baseScore}`
    );
  }
});
