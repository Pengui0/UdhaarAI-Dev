export const ELIGIBILITY_THRESHOLDS = {
  MIN_MONTHS_COVERED: 3,
  MIN_CREDIT_COUNT: 30,
  MIN_AVG_MONTHLY_INFLOW: 15_000,
  MIN_NET_MONTHLY_CASHFLOW: 0, // net monthly cashflow must be strictly > 0
  MAX_LOW_BALANCE_DAYS_PER_MONTH: 8,
  MAX_TOP_CUSTOMER_SHARE_PERCENT: 60,
} as const;

export const ReasonCode = {
  TOO_FEW_MONTHS: 'TOO_FEW_MONTHS',
  TOO_FEW_CREDITS: 'TOO_FEW_CREDITS',
  LOW_INFLOW: 'LOW_INFLOW',
  NEGATIVE_CASHFLOW: 'NEGATIVE_CASHFLOW',
  TOO_MANY_LOW_BALANCE_DAYS: 'TOO_MANY_LOW_BALANCE_DAYS',
  CUSTOMER_CONCENTRATION: 'CUSTOMER_CONCENTRATION',
} as const;

export type ReasonCode = (typeof ReasonCode)[keyof typeof ReasonCode];

export type EligibilityDecision = 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';

export interface EligibilityCheck {
  code: ReasonCode;
  passed: boolean;
  actual: number;
  required: number;
}

export interface EligibilityResult {
  decision: EligibilityDecision;
  reasons: ReasonCode[];
  checks: EligibilityCheck[];
}

export interface EligibilityAnalyticsInput {
  monthsCovered: number;
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}

export interface EligibilityTxnCountsInput {
  creditCount: number;
}

const DATA_SUFFICIENCY_CODES: ReadonlySet<ReasonCode> = new Set([
  ReasonCode.TOO_FEW_MONTHS,
  ReasonCode.TOO_FEW_CREDITS,
]);

/**
 * Pure deterministic eligibility gate evaluated from parsed statement analytics
 * and transaction counts.
 *
 * Data gates (failure -> NEEDS_MORE_DATA):
 * - monthsCovered >= 3
 * - creditCount >= 30
 *
 * Financial readiness gates (failure -> NOT_YET):
 * - avgMonthlyIncome >= 15000
 * - netMonthlyCashflow (avgMonthlyIncome - avgMonthlyExpenses) > 0
 * - lowBalanceDays / monthsCovered <= 8 (normalised per month because lowBalanceDays is whole-period)
 * - topCustomerConcentration <= 60
 *
 * Precedence: if both data gates and financial gates fail, NEEDS_MORE_DATA wins.
 */
export function computeEligibility(
  analytics: EligibilityAnalyticsInput,
  txnCounts: EligibilityTxnCountsInput
): EligibilityResult {
  const monthsCovered = Number.isFinite(analytics.monthsCovered)
    ? Math.max(0, analytics.monthsCovered)
    : 0;
  const creditCount = Number.isFinite(txnCounts.creditCount)
    ? Math.max(0, txnCounts.creditCount)
    : 0;
  const avgMonthlyIncome = Number.isFinite(analytics.avgMonthlyIncome)
    ? analytics.avgMonthlyIncome
    : 0;
  const avgMonthlyExpenses = Number.isFinite(analytics.avgMonthlyExpenses)
    ? analytics.avgMonthlyExpenses
    : 0;
  const lowBalanceDaysTotal = Number.isFinite(analytics.lowBalanceDays)
    ? Math.max(0, analytics.lowBalanceDays)
    : 0;
  const topCustomerConcentration = Number.isFinite(analytics.topCustomerConcentration)
    ? Math.max(0, analytics.topCustomerConcentration)
    : 0;

  const netMonthlyCashflow = Math.round(avgMonthlyIncome - avgMonthlyExpenses);
  const monthDivisor = monthsCovered > 0 ? monthsCovered : 1;
  const lowBalanceDaysPerMonth =
    Math.round((lowBalanceDaysTotal / monthDivisor) * 10) / 10;

  const checks: EligibilityCheck[] = [
    {
      code: ReasonCode.TOO_FEW_MONTHS,
      passed: monthsCovered >= ELIGIBILITY_THRESHOLDS.MIN_MONTHS_COVERED,
      actual: monthsCovered,
      required: ELIGIBILITY_THRESHOLDS.MIN_MONTHS_COVERED,
    },
    {
      code: ReasonCode.TOO_FEW_CREDITS,
      passed: creditCount >= ELIGIBILITY_THRESHOLDS.MIN_CREDIT_COUNT,
      actual: creditCount,
      required: ELIGIBILITY_THRESHOLDS.MIN_CREDIT_COUNT,
    },
    {
      code: ReasonCode.LOW_INFLOW,
      passed: avgMonthlyIncome >= ELIGIBILITY_THRESHOLDS.MIN_AVG_MONTHLY_INFLOW,
      actual: Math.round(avgMonthlyIncome),
      required: ELIGIBILITY_THRESHOLDS.MIN_AVG_MONTHLY_INFLOW,
    },
    {
      code: ReasonCode.NEGATIVE_CASHFLOW,
      passed: netMonthlyCashflow > ELIGIBILITY_THRESHOLDS.MIN_NET_MONTHLY_CASHFLOW,
      actual: netMonthlyCashflow,
      required: ELIGIBILITY_THRESHOLDS.MIN_NET_MONTHLY_CASHFLOW,
    },
    {
      code: ReasonCode.TOO_MANY_LOW_BALANCE_DAYS,
      passed:
        lowBalanceDaysPerMonth <= ELIGIBILITY_THRESHOLDS.MAX_LOW_BALANCE_DAYS_PER_MONTH,
      actual: lowBalanceDaysPerMonth,
      required: ELIGIBILITY_THRESHOLDS.MAX_LOW_BALANCE_DAYS_PER_MONTH,
    },
    {
      code: ReasonCode.CUSTOMER_CONCENTRATION,
      passed:
        topCustomerConcentration <=
        ELIGIBILITY_THRESHOLDS.MAX_TOP_CUSTOMER_SHARE_PERCENT,
      actual: Math.round(topCustomerConcentration * 10) / 10,
      required: ELIGIBILITY_THRESHOLDS.MAX_TOP_CUSTOMER_SHARE_PERCENT,
    },
  ];

  const failedChecks = checks.filter((c) => !c.passed);
  const reasons = failedChecks.map((c) => c.code);

  const hasDataFailure = reasons.some((code) => DATA_SUFFICIENCY_CODES.has(code));
  const decision: EligibilityDecision = hasDataFailure
    ? 'NEEDS_MORE_DATA'
    : reasons.length > 0
      ? 'NOT_YET'
      : 'ELIGIBLE';

  return { decision, reasons, checks };
}
