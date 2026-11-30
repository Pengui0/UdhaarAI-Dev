import type {
  CashflowReportData,
  StatementParseReport,
  UPITransaction,
} from '../types';

export type LedgerFilterChip =
  | 'ALL'
  | 'INFLOW'
  | 'OUTFLOW'
  | 'SUPPLIER_OUTFLOW'
  | 'RENT'
  | 'UTILITY_EXPENSE'
  | 'PERSONAL_TRANSFER';

export type LedgerCategory = UPITransaction['category'];

export type LedgerFlatRow =
  | {
      kind: 'header';
      key: string;
      date: string;
      dayTotalIn: number;
      dayTotalOut: number;
      count: number;
    }
  | {
      kind: 'txn';
      key: string;
      txn: UPITransaction;
    };

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function sanitizeLast4Digits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export function maskAccountLast4(last4: string): string {
  const digits = sanitizeLast4Digits(last4);
  if (!digits) return '';
  return `**** ${digits.padStart(4, '*')}`;
}

export function formatMonthYear(yyyyMmDd: string): string {
  const [y, m] = yyyyMmDd.split('-');
  const monthIdx = Number(m) - 1;
  const mon = MONTH_NAMES_SHORT[monthIdx] || m;
  return `${mon} ${y}`;
}

export function computePeriodGaps(
  firstDate: string | null | undefined,
  lastDate: string | null | undefined,
  activeMonths: string[]
): { gapCount: number; missingMonths: string[] } {
  if (!firstDate || !lastDate) return { gapCount: 0, missingMonths: [] };
  const [sy, sm] = firstDate.slice(0, 7).split('-').map(Number);
  const [ey, em] = lastDate.slice(0, 7).split('-').map(Number);
  if (!sy || !sm || !ey || !em) return { gapCount: 0, missingMonths: [] };

  const activeSet = new Set(activeMonths);
  const missingMonths: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 120) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    if (!activeSet.has(ym)) {
      missingMonths.push(ym);
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }

  return { gapCount: missingMonths.length, missingMonths };
}

export interface BankingSummaryMetrics {
  periodStartLabel: string | null;
  periodEndLabel: string | null;
  paymentCount: number;
  totalIn: number;
  totalOut: number;
  avgMonthlyIn: number;
  monthsCovered: number;
  gapCount: number;
  missingMonths: string[];
  skippedCount: number;
  duplicatesRemoved: number;
  selfTransfersExcluded: number;
}

export function computeBankingSummaryMetrics(report: CashflowReportData): BankingSummaryMetrics {
  const pr: StatementParseReport | undefined = report.parseReport;
  const monthlyData = report.persona.monthlyData || [];

  const totalIn = Math.round(
    monthlyData.reduce((sum, m) => sum + (Number(m.inflow) || 0), 0)
  );
  const totalOut = Math.round(
    monthlyData.reduce((sum, m) => sum + (Number(m.outflow) || 0), 0)
  );

  const firstDate = pr?.firstDate || (monthlyData[0]?.month ? `${monthlyData[0].month}-01` : null);
  const lastDate =
    pr?.lastDate ||
    (monthlyData.length > 0 ? `${monthlyData[monthlyData.length - 1].month}-01` : null);

  const { gapCount, missingMonths } = computePeriodGaps(
    firstDate,
    lastDate,
    monthlyData.map((m) => m.month)
  );

  const businessPayments = report.persona.transactions.filter(
    (t) => t.category !== 'PERSONAL_TRANSFER'
  ).length;
  const paymentCount =
    pr != null
      ? pr.creditCount + pr.debitCount
      : report.creditCount != null && report.debitCount != null
        ? report.creditCount + report.debitCount
        : businessPayments;

  return {
    periodStartLabel: firstDate ? formatMonthYear(firstDate) : null,
    periodEndLabel: lastDate ? formatMonthYear(lastDate) : null,
    paymentCount,
    totalIn,
    totalOut,
    avgMonthlyIn: Math.round(Number(report.avgMonthlyIncome) || 0),
    monthsCovered: pr?.monthsCovered ?? report.monthsCovered,
    gapCount,
    missingMonths,
    skippedCount: pr?.rejectedRows.length ?? 0,
    duplicatesRemoved: pr?.duplicatesRemoved ?? 0,
    selfTransfersExcluded: pr?.selfTransfersExcluded ?? 0,
  };
}

export function filterLedgerTransactions(
  txns: UPITransaction[],
  filter: LedgerFilterChip,
  searchQuery: string
): UPITransaction[] {
  const q = searchQuery.trim().toLowerCase();

  const filtered = txns.filter((txn) => {
    if (filter === 'INFLOW' && txn.direction !== 'INFLOW') return false;
    if (filter === 'OUTFLOW' && txn.direction !== 'OUTFLOW') return false;
    if (
      filter !== 'ALL' &&
      filter !== 'INFLOW' &&
      filter !== 'OUTFLOW' &&
      txn.category !== filter
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      txn.counterparty,
      txn.memo || '',
      txn.timestamp,
      String(txn.amount),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function buildFlatLedgerRows(txns: UPITransaction[]): LedgerFlatRow[] {
  const rows: LedgerFlatRow[] = [];
  const groups = new Map<string, UPITransaction[]>();

  for (const txn of txns) {
    const key = txn.timestamp;
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(txn);
    } else {
      groups.set(key, [txn]);
    }
  }

  for (const [date, items] of groups.entries()) {
    let dayTotalIn = 0;
    let dayTotalOut = 0;
    for (const item of items) {
      if (item.direction === 'INFLOW') dayTotalIn += item.amount;
      else dayTotalOut += item.amount;
    }
    rows.push({
      kind: 'header',
      key: `HDR-${date}`,
      date,
      dayTotalIn: Math.round(dayTotalIn),
      dayTotalOut: Math.round(dayTotalOut),
      count: items.length,
    });
    for (const item of items) {
      rows.push({
        kind: 'txn',
        key: `TXN-${item.id}`,
        txn: item,
      });
    }
  }

  return rows;
}

export function computeWindowSlice(
  totalItems: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  overscan = 6
): {
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
} {
  if (totalItems <= 0 || rowHeight <= 0) {
    return { startIndex: 0, endIndex: 0, topSpacerPx: 0, bottomSpacerPx: 0 };
  }
  const safeScroll = Math.max(0, scrollTop);
  const safeViewport = Math.max(rowHeight, viewportHeight);
  const firstVisible = Math.floor(safeScroll / rowHeight);
  const visibleCount = Math.ceil(safeViewport / rowHeight);
  const startIndex = Math.max(0, firstVisible - overscan);
  const endIndex = Math.min(totalItems, firstVisible + visibleCount + overscan);
  return {
    startIndex,
    endIndex,
    topSpacerPx: startIndex * rowHeight,
    bottomSpacerPx: Math.max(0, (totalItems - endIndex) * rowHeight),
  };
}

export function toServerTransactionsWithOverride(
  txns: UPITransaction[],
  txnId: string,
  newCategory: LedgerCategory
): Array<{
  id: string;
  date: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  memo: string;
  counterparty: string;
  category: LedgerCategory;
}> {
  return txns.map((t) => ({
    id: t.id,
    date: t.timestamp,
    direction: t.direction === 'INFLOW' ? 'CREDIT' : 'DEBIT',
    amount: t.amount,
    memo: t.memo || t.counterparty,
    counterparty: t.counterparty,
    category: t.id === txnId ? newCategory : t.category,
  }));
}

export function getRecordResultBanner(report: CashflowReportData): {
  tone: 'green' | 'amber' | 'red';
  status: 'COMPLETE' | 'ADD_MONTHS' | 'FIX_ROWS';
  missingMonths: number;
  missingCredits: number;
  rejectedCount: number;
} {
  const rejectedCount = report.parseReport?.rejectedRows.length ?? 0;
  const acceptedRows = report.parseReport?.acceptedRows ?? report.persona.transactions.length;
  const checks = report.checks || [];
  const monthCheck = checks.find((c) => c.code === 'TOO_FEW_MONTHS');
  const creditCheck = checks.find((c) => c.code === 'TOO_FEW_CREDITS');

  const missingMonths =
    monthCheck && !monthCheck.passed ? Math.max(0, monthCheck.required - monthCheck.actual) : 0;
  const missingCredits =
    creditCheck && !creditCheck.passed ? Math.max(0, creditCheck.required - creditCheck.actual) : 0;

  if (acceptedRows === 0) {
    return {
      tone: 'red',
      status: 'FIX_ROWS',
      missingMonths,
      missingCredits,
      rejectedCount,
    };
  }

  if (report.decision === 'NEEDS_MORE_DATA') {
    if (rejectedCount > 0 && (missingCredits <= rejectedCount || missingMonths > 0)) {
      return {
        tone: 'red',
        status: 'FIX_ROWS',
        missingMonths,
        missingCredits,
        rejectedCount,
      };
    }
    return {
      tone: 'amber',
      status: 'ADD_MONTHS',
      missingMonths,
      missingCredits,
      rejectedCount,
    };
  }

  return {
    tone: 'green',
    status: 'COMPLETE',
    missingMonths,
    missingCredits,
    rejectedCount,
  };
}
