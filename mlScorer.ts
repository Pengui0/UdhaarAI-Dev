// Trained ML credit scorer: logistic regression, weights loaded from
// ml_weights.json (produced by train_credit_model.py). No native
// dependencies -- pure JS math, so it can never fail to install or run.
//
// IMPORTANT: trained on synthetic data structured around published
// credit-risk relationships (see ml_weights.json "trainedOn" field) --
// not real loan-outcome data. Be upfront about this if asked.

import fs from 'fs';
import path from 'path';

interface MlWeights {
  featureOrder: string[];
  scalerMean: number[];
  scalerScale: number[];
  coefficients: number[];
  intercept: number;
  trainedOn: string;
  testAUC: number;
  testAccuracy: number;
}

let cachedWeights: MlWeights | null = null;

function loadWeights(): MlWeights {
  if (cachedWeights) return cachedWeights;
  const candidateDirs = [
    ...(typeof __dirname === 'string' ? [__dirname, path.resolve(__dirname, '..')] : []),
    process.cwd(),
  ];
  const weightsPath =
    candidateDirs.map((dir) => path.join(dir, 'ml_weights.json')).find((p) => fs.existsSync(p)) ||
    path.join(process.cwd(), 'ml_weights.json');
  const raw = fs.readFileSync(weightsPath, 'utf-8');
  cachedWeights = JSON.parse(raw) as MlWeights;
  return cachedWeights;
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export interface MlScoreResult {
  creditScore: number;
  defaultProbability: number;
  engine: 'ml-logistic-regression';
  modelInfo: { trainedOn: string; testAUC: number; testAccuracy: number };
}

export function computeMlCreditScore(m: {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}): MlScoreResult {
  const weights = loadWeights();

  const savingsRate =
    m.avgMonthlyIncome > 0 ? (m.avgMonthlyIncome - m.avgMonthlyExpenses) / m.avgMonthlyIncome : 0;

  const rawFeatures: Record<string, number> = {
    savingsRate,
    volatilityScore: m.volatilityScore,
    lowBalanceDays: m.lowBalanceDays,
    topCustomerConcentration: m.topCustomerConcentration,
  };

  const x = weights.featureOrder.map((name, i) => {
    const value = rawFeatures[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`ML scorer: invalid or missing feature "${name}"`);
    }
    return (value - weights.scalerMean[i]) / weights.scalerScale[i];
  });

  const z =
    weights.intercept + x.reduce((sum, xi, i) => sum + xi * weights.coefficients[i], 0);
  const defaultProbability = sigmoid(z);

  const creditScore = Math.round(Math.min(900, Math.max(300, 900 - defaultProbability * 600)));

  return {
    creditScore,
    defaultProbability: Math.round(defaultProbability * 1000) / 1000,
    engine: 'ml-logistic-regression',
    modelInfo: {
      trainedOn: weights.trainedOn,
      testAUC: weights.testAUC,
      testAccuracy: weights.testAccuracy,
    },
  };
}