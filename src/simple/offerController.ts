import type { CashflowReportData } from '../types';

export const OFFER_STEP = 5000;

export function resolveLoanDecision(
  report: Pick<CashflowReportData, 'decision' | 'eligibleAmount'>
): NonNullable<CashflowReportData['decision']> {
  return report.decision ?? (report.eligibleAmount > 0 ? 'ELIGIBLE' : 'NOT_YET');
}

export function clampOfferAmount(
  rawAmount: number,
  minAmount: number,
  maxAmount: number,
  step = OFFER_STEP
): number {
  const safeMax = Math.max(0, Math.floor(maxAmount / step) * step);
  const safeMin = Math.min(safeMax, Math.max(0, Math.ceil(minAmount / step) * step));
  if (safeMax === 0) return 0;
  const candidate = Number.isFinite(rawAmount) ? rawAmount : safeMax;
  const rounded = Math.round(candidate / step) * step;
  return Math.max(safeMin, Math.min(safeMax, rounded));
}

export interface SlowWeekComparison {
  avgWeeklySales: number;
  slowWeekSales: number;
  fixedWeeklyEmi: number;
  planSlowWeekPayment: number;
}

export function computeSlowWeekComparison(
  avgMonthlyIncome: number,
  skimRatePercent: number,
  totalToRepay: number,
  tenureMonths: number
): SlowWeekComparison {
  const safeMonthly = Math.max(0, Number(avgMonthlyIncome) || 0);
  const safeSkim = Math.max(0, Number(skimRatePercent) || 0);
  const safeTotal = Math.max(0, Number(totalToRepay) || 0);
  const safeTenure = Math.max(1, Number(tenureMonths) || 1);

  const avgWeeklySales = Math.round(safeMonthly / 4.33);
  const slowWeekSales = Math.round(avgWeeklySales * 0.5);
  const fixedWeeklyEmi = Math.round(safeTotal / (safeTenure * 4.33));
  const planSlowWeekPayment = Math.round(slowWeekSales * (safeSkim / 100));

  return {
    avgWeeklySales,
    slowWeekSales,
    fixedWeeklyEmi,
    planSlowWeekPayment,
  };
}

export function formatEligibilityMetric(code: string, value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (code === 'TOO_FEW_MONTHS') return `${Math.round(safe)} mo`;
  if (code === 'TOO_FEW_CREDITS') return `${Math.round(safe)}`;
  if (code === 'LOW_INFLOW' || code === 'NEGATIVE_CASHFLOW') {
    const abs = Math.round(Math.abs(safe)).toLocaleString('en-IN');
    return safe < 0 ? `-₹${abs}` : `₹${abs}`;
  }
  if (code === 'TOO_MANY_LOW_BALANCE_DAYS') return `${Math.round(safe * 10) / 10}/mo`;
  if (code === 'CUSTOMER_CONCENTRATION') return `${Math.round(safe * 10) / 10}%`;
  return String(safe);
}

export function buildUnderwriteRequestPayload(
  report: CashflowReportData,
  requestedAmount?: number,
  requestedTenureMonths?: number
) {
  return {
    monthlyInflow: report.avgMonthlyIncome,
    monthlyOutflow: report.avgMonthlyExpenses,
    dailyTxnCount: report.dailyTxnCount,
    volatilityScore: report.volatilityScore,
    lowBalanceDays: report.lowBalanceDays,
    topCustomerConcentration: report.topCustomerConcentration,
    monthsCovered: report.monthsCovered,
    creditCount: report.creditCount ?? 30,
    ...(requestedAmount !== undefined ? { requestedAmount } : {}),
    ...(requestedTenureMonths !== undefined ? { requestedTenureMonths } : {}),
  };
}
