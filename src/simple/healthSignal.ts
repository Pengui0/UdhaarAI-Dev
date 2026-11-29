import type { SimpleStringKey } from './i18n';
import type { TrafficLightStatus } from './types';

export interface HealthSignalInput {
  decision?: 'ELIGIBLE' | 'NOT_YET' | 'NEEDS_MORE_DATA';
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  volatilityLabel: string;
  lowBalanceDays: number;
  topCustomerConcentration: number;
  monthsCovered?: number;
}

export interface HealthSignalResult {
  status: TrafficLightStatus;
  wordKey: SimpleStringKey;
  sentenceKey: SimpleStringKey;
  savingsRatePercent: number;
  safeDays: number;
}

const CHECK_COPY_KEYS: Record<
  string,
  { labelKey: SimpleStringKey; improveKey: SimpleStringKey }
> = {
  TOO_FEW_MONTHS: {
    labelKey: 'check.TOO_FEW_MONTHS',
    improveKey: 'improve.TOO_FEW_MONTHS',
  },
  TOO_FEW_CREDITS: {
    labelKey: 'check.TOO_FEW_CREDITS',
    improveKey: 'improve.TOO_FEW_CREDITS',
  },
  LOW_INFLOW: {
    labelKey: 'check.LOW_INFLOW',
    improveKey: 'improve.LOW_INFLOW',
  },
  NEGATIVE_CASHFLOW: {
    labelKey: 'check.NEGATIVE_CASHFLOW',
    improveKey: 'improve.NEGATIVE_CASHFLOW',
  },
  TOO_MANY_LOW_BALANCE_DAYS: {
    labelKey: 'check.TOO_MANY_LOW_BALANCE_DAYS',
    improveKey: 'improve.TOO_MANY_LOW_BALANCE_DAYS',
  },
  CUSTOMER_CONCENTRATION: {
    labelKey: 'check.CUSTOMER_CONCENTRATION',
    improveKey: 'improve.CUSTOMER_CONCENTRATION',
  },
};

export function getCheckCopyKeys(code: string): {
  labelKey: SimpleStringKey;
  improveKey: SimpleStringKey;
} | null {
  return CHECK_COPY_KEYS[code] ?? null;
}

/**
 * Maps server eligibility decision to the Simple Mode traffic light:
 * - ELIGIBLE -> green
 * - NOT_YET -> amber
 * - NEEDS_MORE_DATA -> grey (Clock icon)
 *
 * When decision is absent (legacy callers), falls back deterministically from
 * the report metrics.
 */
export function computeHealthTrafficLight(input: HealthSignalInput): HealthSignalResult {
  const income = Number(input.avgMonthlyIncome) || 0;
  const expenses = Number(input.avgMonthlyExpenses) || 0;
  const volatility = Number(input.volatilityScore) || 0;
  const lowDays = Math.max(0, Math.round(Number(input.lowBalanceDays) || 0));
  const concentration = Number(input.topCustomerConcentration) || 0;
  const months = Math.max(1, Number(input.monthsCovered) || 1);
  const label = String(input.volatilityLabel || '').trim();

  const savingsRatePercent =
    income > 0 ? Math.round(((income - expenses) / income) * 100) : 0;
  const lowDaysPerMonth = Math.round(lowDays / months);
  const safeDays = Math.max(0, Math.min(30, 30 - lowDaysPerMonth));

  let resolvedDecision = input.decision;
  if (!resolvedDecision) {
    if (input.monthsCovered !== undefined && input.monthsCovered < 3) {
      resolvedDecision = 'NEEDS_MORE_DATA';
    } else if (
      income < 15_000 ||
      income - expenses <= 0 ||
      lowDays / months > 8 ||
      concentration > 60 ||
      volatility >= 35 ||
      label === 'High Risk'
    ) {
      resolvedDecision = 'NOT_YET';
    } else {
      resolvedDecision = 'ELIGIBLE';
    }
  }

  if (resolvedDecision === 'ELIGIBLE') {
    return {
      status: 'green',
      wordKey: 'health.readyWord',
      sentenceKey: 'health.readySentence',
      savingsRatePercent,
      safeDays,
    };
  }

  if (resolvedDecision === 'NEEDS_MORE_DATA') {
    return {
      status: 'grey',
      wordKey: 'health.needsMoreWord',
      sentenceKey: 'health.needsMoreSentence',
      savingsRatePercent,
      safeDays,
    };
  }

  return {
    status: 'amber',
    wordKey: 'health.carefulWord',
    sentenceKey: 'health.carefulSentence',
    savingsRatePercent,
    safeDays,
  };
}
