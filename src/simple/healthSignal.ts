import type { SimpleStringKey } from './i18n';
import type { TrafficLightStatus } from './types';

export interface HealthSignalInput {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  volatilityLabel: string;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}

export interface HealthSignalResult {
  status: TrafficLightStatus;
  wordKey: SimpleStringKey;
  sentenceKey: SimpleStringKey;
  savingsRatePercent: number;
  safeDays: number;
}

/**
 * Deterministic traffic-light readiness signal derived from existing parsed
 * report metrics and scorer band. No LLM calls and no invented numbers.
 *
 * Thresholds:
 * - RED (Low readiness):
 *   - savingsRatePercent <= 0 (money out meets or exceeds money in)
 *   - OR lowBalanceDays >= 10
 *   - OR volatilityScore >= 35
 *   - OR volatilityLabel === 'High Risk'
 * - AMBER (Be careful):
 *   - savingsRatePercent < 12
 *   - OR lowBalanceDays >= 3
 *   - OR volatilityScore >= 20
 *   - OR topCustomerConcentration >= 35
 *   - OR volatilityLabel === 'Moderate Risk'
 * - GREEN (Ready):
 *   - Otherwise (healthy net margin, low volatility, few low-balance days)
 */
export function computeHealthTrafficLight(input: HealthSignalInput): HealthSignalResult {
  const income = Number(input.avgMonthlyIncome) || 0;
  const expenses = Number(input.avgMonthlyExpenses) || 0;
  const volatility = Number(input.volatilityScore) || 0;
  const lowDays = Math.max(0, Math.round(Number(input.lowBalanceDays) || 0));
  const concentration = Number(input.topCustomerConcentration) || 0;
  const label = String(input.volatilityLabel || '').trim();

  const savingsRatePercent =
    income > 0 ? Math.round(((income - expenses) / income) * 100) : 0;
  const safeDays = Math.max(0, Math.min(30, 30 - lowDays));

  if (
    income <= 0 ||
    savingsRatePercent <= 0 ||
    lowDays >= 10 ||
    volatility >= 35 ||
    label === 'High Risk'
  ) {
    return {
      status: 'red',
      wordKey: 'health.lowWord',
      sentenceKey: 'health.lowSentence',
      savingsRatePercent,
      safeDays,
    };
  }

  if (
    savingsRatePercent < 12 ||
    lowDays >= 3 ||
    volatility >= 20 ||
    concentration >= 35 ||
    label === 'Moderate Risk'
  ) {
    return {
      status: 'amber',
      wordKey: 'health.carefulWord',
      sentenceKey: 'health.carefulSentence',
      savingsRatePercent,
      safeDays,
    };
  }

  return {
    status: 'green',
    wordKey: 'health.readyWord',
    sentenceKey: 'health.readySentence',
    savingsRatePercent,
    safeDays,
  };
}
