import { CashflowReportData, LanguageCode, MerchantPersona } from '../types';
import { buildDataDerivedExplanation, ParsedStatementResult } from './api';

export function buildReportFromParsedStatement(
  result: ParsedStatementResult,
  shopLabel: string,
  merchantLabel: string,
  language: LanguageCode
): CashflowReportData {
  const a = result.analytics;
  const u = result.underwriting;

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

  const explanation = buildDataDerivedExplanation(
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
  );

  const persona: MerchantPersona = {
    id: `parsed-${Date.now()}`,
    name: merchantLabel,
    shopName: shopLabel,
    category: 'Parsed from Statement',
    city: 'India',
    state: 'India',
    dailyFootfall: a.dailyTxnCount,
    qrProvider: 'UPI QR',
    vpa: 'merchant@upi',
    establishedYear: 2022,
    avatar: '🏪',
    accentColor: '#2563EB',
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
    annualInterestRate: Math.round(interestRate * 12 * 10) / 10,
    recommendedTenureMonths: tenureMonths,
    recommendedSkimRate: skimRatePercent,
    monthlyData: a.monthlyData,
    transactions,
    explanation: {
      en: explanation,
      hi: explanation,
      ta: explanation,
      bn: explanation,
      mr: explanation,
    },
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
    creditCount: result.txnCounts?.creditCount ?? result.parseReport?.creditCount,
    debitCount: result.txnCounts?.debitCount ?? result.parseReport?.debitCount,
    parseReport: result.parseReport,
    eligibleAmount,
    interestRate,
    tenureMonths,
    skimRatePercent,
    decision: result.decision,
    reasons: result.reasons,
    checks: result.checks,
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
