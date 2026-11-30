export interface LedgerCreditInput {
  id?: string;
  date: string;
  direction: string;
  amount: number;
  counterparty?: string;
  memo?: string;
}

export interface Last30DayLedgerRow {
  id: string;
  date: string;
  counterparty: string;
  saleAmount: number;
  shareTaken: number;
  balanceAfter: number;
}

export interface RepaymentProjection {
  averageDailyCredits: number;
  expectedMonthlyShare: number;
  expectedMonths: number | null;
  bestCaseMonths: number | null;
  slowCaseMonths: number | null;
}

export interface Last30DaysRepaymentResult {
  windowStart: string | null;
  windowEnd: string | null;
  totalCreditsInWindow: number;
  totalShareInWindow: number;
  rows: Last30DayLedgerRow[];
  projection: RepaymentProjection;
  nextReviewDate: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const base = ISO_DATE_RE.test(isoDate) ? new Date(`${isoDate}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + deltaDays);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

/**
 * Computes the next monthly review date (+30 days from reference date) in ISO format.
 */
export function computeNextReviewDate(createdAt?: string): string {
  const parsed = createdAt ? new Date(createdAt) : new Date();
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return addDaysIso(base.toISOString().slice(0, 10), 30);
}

/**
 * Builds the last-30-days customer-credit repayment ledger and pace projections
 * directly from statement credits so no ledger numbers are fabricated on the client.
 */
export function computeLast30DaysRepaymentLedger(
  transactions: LedgerCreditInput[],
  options: {
    startingBalance: number;
    outstandingBalance: number;
    skimPercentage: number;
    createdAt?: string;
  }
): Last30DaysRepaymentResult {
  const skimPct = Math.min(100, Math.max(0, Number(options.skimPercentage) || 0));
  const initialBalance = round2(Math.max(0, Number(options.startingBalance) || 0));
  const currentOutstanding = round2(Math.max(0, Number(options.outstandingBalance) || 0));
  const nextReviewDate = computeNextReviewDate(options.createdAt);

  const validCredits = (Array.isArray(transactions) ? transactions : [])
    .map((tx, idx) => ({
      id: tx.id || `credit-${idx + 1}`,
      date: typeof tx.date === 'string' ? tx.date.trim().slice(0, 10) : '',
      direction: typeof tx.direction === 'string' ? tx.direction.trim().toUpperCase() : '',
      amount: Number(tx.amount),
      counterparty: (tx.counterparty || tx.memo || 'Customer sale').trim().slice(0, 80) || 'Customer sale',
    }))
    .filter((tx) => tx.direction === 'CREDIT' && ISO_DATE_RE.test(tx.date) && Number.isFinite(tx.amount) && tx.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (validCredits.length === 0) {
    return {
      windowStart: null,
      windowEnd: null,
      totalCreditsInWindow: 0,
      totalShareInWindow: 0,
      rows: [],
      projection: {
        averageDailyCredits: 0,
        expectedMonthlyShare: 0,
        expectedMonths: currentOutstanding <= 0 ? 0 : null,
        bestCaseMonths: currentOutstanding <= 0 ? 0 : null,
        slowCaseMonths: currentOutstanding <= 0 ? 0 : null,
      },
      nextReviewDate,
    };
  }

  const windowEnd = validCredits[validCredits.length - 1].date;
  const windowStart = addDaysIso(windowEnd, -29);
  const windowCredits = validCredits.filter((tx) => tx.date >= windowStart && tx.date <= windowEnd);

  let runningBalance = initialBalance;
  let totalCreditsInWindow = 0;
  let totalShareInWindow = 0;
  const rows: Last30DayLedgerRow[] = [];

  for (const tx of windowCredits) {
    const saleAmount = round2(tx.amount);
    totalCreditsInWindow = round2(totalCreditsInWindow + saleAmount);

    const uncappedShare = round2((saleAmount * skimPct) / 100);
    const shareTaken = round2(Math.min(runningBalance, Math.max(0, uncappedShare)));
    runningBalance = round2(Math.max(0, runningBalance - shareTaken));
    totalShareInWindow = round2(totalShareInWindow + shareTaken);

    rows.push({
      id: tx.id,
      date: tx.date,
      counterparty: tx.counterparty,
      saleAmount,
      shareTaken,
      balanceAfter: runningBalance,
    });
  }

  const averageDailyCredits = round2(totalCreditsInWindow / 30);
  const expectedMonthlyShare = round2(averageDailyCredits * 30 * (skimPct / 100));

  let expectedMonths: number | null = null;
  let bestCaseMonths: number | null = null;
  let slowCaseMonths: number | null = null;

  if (currentOutstanding <= 0) {
    expectedMonths = 0;
    bestCaseMonths = 0;
    slowCaseMonths = 0;
  } else if (expectedMonthlyShare > 0) {
    expectedMonths = Math.max(1, Math.ceil(currentOutstanding / expectedMonthlyShare));
    bestCaseMonths = Math.max(1, Math.ceil(currentOutstanding / (expectedMonthlyShare * 1.25)));
    slowCaseMonths = Math.max(1, Math.ceil(currentOutstanding / (expectedMonthlyShare * 0.75)));
  }

  return {
    windowStart,
    windowEnd,
    totalCreditsInWindow,
    totalShareInWindow,
    rows,
    projection: {
      averageDailyCredits,
      expectedMonthlyShare,
      expectedMonths,
      bestCaseMonths,
      slowCaseMonths,
    },
    nextReviewDate,
  };
}
