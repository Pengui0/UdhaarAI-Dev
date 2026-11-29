import { CashflowReportData, LanguageCode, MerchantPersona } from '../types';
import { MERCHANT_PERSONAS } from '../data/mockData';
import { buildDataDerivedExplanation, ParsedStatementResult } from './api';

export function buildReportFromParsedStatement(
  result: ParsedStatementResult,
  shopLabel: string,
  merchantLabel: string,
  language: LanguageCode
): CashflowReportData {
  const a = result.analytics;
  const u = result.underwriting;
  const basePersona = MERCHANT_PERSONAS[0];

  const transactions: MerchantPersona['transactions'] = (result.transactions || []).map((txn) => ({
    id: txn.id,
    timestamp: txn.date,
    counterparty: txn.counterparty,
    counterpartyUPI: '',
    category: txn.category,
    direction: txn.direction === 'CREDIT' ? 'INFLOW' : 'OUTFLOW',
    amount: txn.amount,
    mode: txn.category === 'CUSTOMER_QR_INFLOW' ? 'UPI_QR' : 'UPI_P2P',
    memo: txn.memo,
  }));

  const eligibleAmount = u?.eligibleAmount ?? 0;
  const interestRate = u?.interestRateMonthly ?? 1.15;
  const tenureMonths = u?.recommendedTenureMonths ?? 9;
  const skimRatePercent = u?.recommendedSkimRate ?? 6;
  const cashBufferDays = Math.max(
    0,
    Math.round(
      (a.avgMonthlyIncome - a.avgMonthlyExpenses) /
        (a.avgMonthlyExpenses / 30 || 1)
    )
  );

  const persona: MerchantPersona = {
    ...basePersona,
    id: `parsed-${Date.now()}`,
    name: merchantLabel,
    shopName: shopLabel,
    category: 'Parsed from Statement',
    avgMonthlyIncome: a.avgMonthlyIncome,
    avgMonthlyExpenses: a.avgMonthlyExpenses,
    volatilityScore: a.volatilityScore,
    volatilityLabel: a.volatilityLabel as MerchantPersona['volatilityLabel'],
    lowBalanceDays: a.lowBalanceDays,
    topCustomerConcentration: a.topCustomerConcentration,
    dailyTxnCount: a.dailyTxnCount,
    cashBufferDays,
    eligibleAmount,
    interestRatePerMonth: interestRate,
    recommendedTenureMonths: tenureMonths,
    recommendedSkimRate: skimRatePercent,
    monthlyData: a.monthlyData,
    transactions,
  };

  const growthVsLastQuarter =
    a.monthlyData.length >= 2 && a.monthlyData[0].inflow > 0
      ? Math.round(
          ((a.monthlyData[a.monthlyData.length - 1].inflow - a.monthlyData[0].inflow) /
            a.monthlyData[0].inflow) *
            1000
        ) / 10
      : 0;

  return {
    reportId: result.savedReport?.id || `UDH-${Date.now().toString(36).toUpperCase()}`,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    persona,
    avgMonthlyIncome: a.avgMonthlyIncome,
    avgMonthlyExpenses: a.avgMonthlyExpenses,
    growthVsLastQuarter,
    monthsCovered: a.monthsCovered,
    volatilityScore: a.volatilityScore,
    volatilityLabel: a.volatilityLabel,
    lowBalanceDays: a.lowBalanceDays,
    topCustomerConcentration: a.topCustomerConcentration,
    dailyTxnCount: a.dailyTxnCount,
    cashBufferDays,
    eligibleAmount,
    interestRate,
    tenureMonths,
    skimRatePercent,
    explanationEngine: 'deterministic',
    explanation: buildDataDerivedExplanation(
      {
        avgMonthlyIncome: a.avgMonthlyIncome,
        avgMonthlyExpenses: a.avgMonthlyExpenses,
        volatilityScore: a.volatilityScore,
        volatilityLabel: a.volatilityLabel,
        topCustomerConcentration: a.topCustomerConcentration,
        dailyTxnCount: a.dailyTxnCount,
        eligibleAmount,
        skimRatePercent,
      },
      language
    ),
  };
}
