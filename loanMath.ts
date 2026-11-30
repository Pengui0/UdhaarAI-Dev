export interface LoanRepaymentTotals {
  monthlyInterest: number;
  totalInterest: number;
  totalRepayable: number;
}

/** Flat simple interest charged on the starting principal for each month. */
export function calculateLoanRepaymentTotals(
  principal: number,
  monthlyInterestRatePercent: number,
  months: number
): LoanRepaymentTotals {
  const amount = Math.max(0, Number(principal) || 0);
  const rate = Math.max(0, Number(monthlyInterestRatePercent) || 0);
  const duration = Math.max(1, Number(months) || 1);
  const monthlyInterest = Math.round(amount * (rate / 100));
  const totalInterest = Math.round(amount * (rate / 100) * duration);
  return {
    monthlyInterest,
    totalInterest,
    totalRepayable: amount + totalInterest,
  };
}

export function projectedSkimsCoverRepayment(
  principal: number,
  averageMonthlyInflow: number,
  skimRatePercent: number,
  monthlyInterestRatePercent: number,
  months: number
): boolean {
  const inflow = Math.max(0, Number(averageMonthlyInflow) || 0);
  const skimRate = Math.max(0, Number(skimRatePercent) || 0);
  const duration = Math.max(1, Number(months) || 1);
  const projectedSkims = Math.round(inflow * (skimRate / 100) * duration * 100) / 100;
  const repayment = calculateLoanRepaymentTotals(principal, monthlyInterestRatePercent, duration);
  return projectedSkims >= repayment.totalRepayable;
}

/** Finds the first month count whose projected skims cover principal + flat interest. */
export function estimateProjectedRepaymentMonths(
  principal: number,
  averageMonthlyInflow: number,
  monthlyInterestRatePercent: number,
  skimRatePercent: number,
  maxMonths = 120
): number {
  const amount = Math.max(0, Number(principal) || 0);
  if (amount === 0) return 1;
  const cap = Math.max(1, Math.floor(Number(maxMonths) || 120));
  for (let months = 1; months <= cap; months += 1) {
    if (projectedSkimsCoverRepayment(
      amount,
      averageMonthlyInflow,
      skimRatePercent,
      monthlyInterestRatePercent,
      months
    )) return months;
  }
  return cap;
}
