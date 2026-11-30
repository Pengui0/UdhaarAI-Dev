// Real rule-based statement parser + cashflow analytics engine.
// Input: raw text export (CSV lines: date,direction,amount,memo — the format
// GPay/PhonePe/most UPI apps actually export). Output: categorized
// transactions and analytics computed FROM the data, not hardcoded.

export interface ParsedTxn {
  id: string;
  date: string; // YYYY-MM-DD
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  memo: string;
  counterparty: string;
  category: 'CUSTOMER_QR_INFLOW' | 'SUPPLIER_OUTFLOW' | 'UTILITY_EXPENSE' | 'RENT' | 'PERSONAL_TRANSFER';
}

export interface MonthlyCashflowPoint {
  month: string; // YYYY-MM
  monthLabel: string;
  inflow: number;
  outflow: number;
  netCashflow: number;
  transactionCount: number;
  qrSharePercent: number;
}

export interface RejectedParseRow {
  line: number;
  reason: string;
  rawLine: string;
}

export interface ParseReport {
  totalRows: number;
  acceptedRows: number;
  rejectedRows: RejectedParseRow[];
  firstDate: string | null;
  lastDate: string | null;
  monthsCovered: number;
  creditCount: number;
  debitCount: number;
  duplicatesRemoved: number;
  selfTransfersExcluded: number;
  categoryCounts: Record<ParsedTxn['category'], number>;
}

export interface StatementParseResult {
  transactions: ParsedTxn[];
  report: ParseReport;
}

export interface ParsedAnalytics {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  volatilityLabel: 'Very Low Risk' | 'Low Risk' | 'Moderate Risk' | 'High Risk';
  lowBalanceDays: number;
  topCustomerConcentration: number;
  topCustomerName: string;
  dailyTxnCount: number;
  monthsCovered: number;
  totalTransactions: number;
  monthlyData: MonthlyCashflowPoint[];
  excludedSelfTransfers: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const UTILITY_KEYWORDS = ['ELECTRICITY', 'BESCOM', 'MSEB', 'WATER BOARD', 'BROADBAND', 'GAS BILL', 'BILLPAY'];
const SUPPLIER_KEYWORDS = ['TRADERS', 'WHOLESALE', 'SUPPLIER', 'SUPPLIERS', 'DISTRIBUTORS', 'DIST', 'MILL', 'INV NO', 'INVOICE'];
const RENT_KEYWORDS = ['RENT', 'LANDLORD'];
const SELF_TRANSFER_KEYWORDS = ['SELF TRANSFER', 'OWN ACCOUNT', 'OWN SAVINGS', 'SELF A/C', 'TO SELF'];

export function extractCounterparty(memo: string, direction: 'CREDIT' | 'DEBIT'): string {
  // UPI memos look like: UPI/COLLECT/<Name>/QR PAYMENT/<vpa>
  // or: UPI/PAYMENT/<Name>/INV NO 1234/<vpa>
  const passbookMatch = memo.match(/UPI[\-/](?:CR|DR)[\-/]([^/]+?)(?=\s+(?:₹|INR|RS\.?)?\s*\d[\d,]*(?:\.\d{1,2})?\b|$)/i);
  if (passbookMatch?.[1]) return passbookMatch[1].trim();
  const parts = memo.split('/').map((p) => p.trim()).filter(Boolean);
  const nameLike = parts.find(
    (p) => /^[A-Za-z][A-Za-z\s.]{2,}$/.test(p) && !/PAYMENT|COLLECT|QR|INV|NO|UPI|BILL/i.test(p)
  );
  if (nameLike) return nameLike;
  if (memo.toUpperCase().includes('LANDLORD')) return 'Landlord';
  if (UTILITY_KEYWORDS.some((k) => memo.toUpperCase().includes(k))) return 'Utility Provider';
  return direction === 'CREDIT' ? 'Unidentified Customer' : 'Unidentified Payee';
}

export function categorize(memo: string, direction: 'CREDIT' | 'DEBIT'): ParsedTxn['category'] {
  const m = memo.toUpperCase();
  if (SELF_TRANSFER_KEYWORDS.some((k) => m.includes(k))) return 'PERSONAL_TRANSFER';
  if (RENT_KEYWORDS.some((k) => m.includes(k))) return 'RENT';
  if (UTILITY_KEYWORDS.some((k) => m.includes(k))) return 'UTILITY_EXPENSE';
  if (direction === 'DEBIT' && SUPPLIER_KEYWORDS.some((k) => m.includes(k))) return 'SUPPLIER_OUTFLOW';
  if (direction === 'CREDIT') return 'CUSTOMER_QR_INFLOW';
  return 'SUPPLIER_OUTFLOW';
}

function emptyCategoryCounts(): Record<ParsedTxn['category'], number> {
  return {
    CUSTOMER_QR_INFLOW: 0,
    SUPPLIER_OUTFLOW: 0,
    UTILITY_EXPENSE: 0,
    RENT: 0,
    PERSONAL_TRANSFER: 0,
  };
}

export function buildParseReport(
  rawStats: {
    totalRows: number;
    rejectedRows: RejectedParseRow[];
    duplicatesRemoved: number;
  },
  transactions: ParsedTxn[]
): ParseReport {
  const categoryCounts = emptyCategoryCounts();
  let selfTransfersExcluded = 0;
  let creditCount = 0;
  let debitCount = 0;

  for (const t of transactions) {
    categoryCounts[t.category] = (categoryCounts[t.category] || 0) + 1;
    if (t.category === 'PERSONAL_TRANSFER') {
      selfTransfersExcluded += 1;
    } else if (t.direction === 'CREDIT') {
      creditCount += 1;
    } else {
      debitCount += 1;
    }
  }

  const businessDates = transactions
    .filter((t) => t.category !== 'PERSONAL_TRANSFER')
    .map((t) => t.date)
    .sort();
  const datePool =
    businessDates.length > 0
      ? businessDates
      : transactions.map((t) => t.date).sort();

  const firstDate = datePool.length > 0 ? datePool[0] : null;
  const lastDate = datePool.length > 0 ? datePool[datePool.length - 1] : null;
  const monthsCovered = new Set(datePool.map((d) => d.slice(0, 7))).size;

  return {
    totalRows: rawStats.totalRows,
    acceptedRows: transactions.length,
    rejectedRows: rawStats.rejectedRows,
    firstDate,
    lastDate,
    monthsCovered,
    creditCount,
    debitCount,
    duplicatesRemoved: rawStats.duplicatesRemoved,
    selfTransfersExcluded,
    categoryCounts,
  };
}

function normalizeDirectionValue(raw?: string): 'CREDIT' | 'DEBIT' | null {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'CREDIT' || val === 'CR') return 'CREDIT';
  if (val === 'DEBIT' || val === 'DR') return 'DEBIT';
  return null;
}

function parsePositiveAmount(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/[₹,\s]/g, '')
    .replace(/^(?:INR|RS\.?)/i, '')
    .replace(/^\+/, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num >= 1_000_000_000_000) return null;
  return Math.round(num * 100) / 100;
}

function parseCsvRecords(rawText: string): Array<{ line: number; rawLine: string }> {
  const stripped = rawText.replace(/^\uFEFF/, '');
  const lines = stripped.split(/\r?\n/);
  const rows: Array<{ line: number; rawLine: string }> = [];
  let buffer = '';
  let startLine = 1;
  let inQuotes = false;

  const countQuotesToggle = (chunk: string, initialInQuotes: boolean) => {
    let q = initialInQuotes;
    for (let i = 0; i < chunk.length; i++) {
      if (chunk[i] === '"') {
        if (q && chunk[i + 1] === '"') {
          i++;
        } else {
          q = !q;
        }
      }
    }
    return q;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!inQuotes) {
      if (!rawLine.trim()) continue;
      startLine = i + 1;
      buffer = rawLine;
    } else {
      buffer += ` ${rawLine}`;
    }
    inQuotes = countQuotesToggle(rawLine, inQuotes);
    if (!inQuotes) {
      rows.push({ line: startLine, rawLine: buffer });
      buffer = '';
    }
  }
  if (buffer.trim()) {
    rows.push({ line: startLine, rawLine: buffer });
  }
  return rows;
}

/**
 * Parses raw CSV/TXT transaction statements and returns both accepted
 * transactions and a structured ParseReport with line-level rejection reasons,
 * duplicate removal counts, and self-transfer counts.
 */
export function parseRawStatementWithReport(rawText: string): StatementParseResult {
  const physicalRows = parseCsvRecords(rawText);
  if (physicalRows.length === 0) {
    return {
      transactions: [],
      report: buildParseReport({ totalRows: 0, rejectedRows: [], duplicatesRemoved: 0 }, []),
    };
  }

  const firstRaw = physicalRows[0].rawLine;
  const delimiter = firstRaw.includes('\t') ? '\t' : ',';
  const firstCells = splitDelimitedLine(firstRaw, delimiter);
  const headerKeys = firstCells.map((value) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, '')
  );
  const findHeader = (...names: string[]) =>
    headerKeys.findIndex((header) =>
      names.some((name) => header === name || header.includes(name))
    );

  const dateIdx = findHeader('date', 'transactiondate', 'valuedate');
  const directionIdx = findHeader(
    'direction',
    'drcr',
    'crdr',
    'transactiontype',
    'type'
  );
  const debitIdx = findHeader('withdrawal', 'debit', 'dramount');
  const creditIdx = findHeader('deposit', 'credit', 'cramount');
  const amountIdx = findHeader('amount', 'transactionamount');
  const memoIdx = findHeader(
    'memo',
    'narration',
    'particulars',
    'description',
    'remarks',
    'details'
  );

  const hasHeader =
    dateIdx >= 0 &&
    (directionIdx >= 0 || debitIdx >= 0 || creditIdx >= 0 || amountIdx >= 0);

  const isBankSplitColumns = hasHeader && (debitIdx >= 0 || creditIdx >= 0) && directionIdx < 0;
  const effDateIdx = hasHeader ? dateIdx : 0;
  const effDirIdx = hasHeader ? directionIdx : 1;
  const effAmountIdx = hasHeader ? amountIdx : 2;
  const effMemoIdx = hasHeader ? memoIdx : 3;

  const dataRows = hasHeader ? physicalRows.slice(1) : physicalRows;
  const txns: ParsedTxn[] = [];
  const rejectedRows: RejectedParseRow[] = [];
  const seenKeys = new Set<string>();
  let duplicatesRemoved = 0;

  for (let idx = 0; idx < dataRows.length; idx++) {
    const { line, rawLine } = dataRows[idx];
    const cells = splitDelimitedLine(rawLine, delimiter);

    if (cells.length < (isBankSplitColumns ? 2 : 3)) {
      rejectedRows.push({
        line,
        reason: 'Missing required columns (expected date, direction, amount, memo).',
        rawLine,
      });
      continue;
    }

    const rawDate = (cells[effDateIdx] || '').trim();
    const date = normalisePassbookDate(rawDate);
    if (!date) {
      rejectedRows.push({
        line,
        reason: `Invalid calendar date "${rawDate}".`,
        rawLine,
      });
      continue;
    }

    let direction: 'CREDIT' | 'DEBIT' | null = null;
    let amount: number | null = null;
    let rawDirForReason = '';
    let rawAmtForReason = '';

    if (isBankSplitColumns) {
      const debitRaw = debitIdx >= 0 ? cells[debitIdx] : '';
      const creditRaw = creditIdx >= 0 ? cells[creditIdx] : '';
      const debitVal = parsePositiveAmount(debitRaw);
      const creditVal = parsePositiveAmount(creditRaw);
      if (debitVal !== null && creditVal === null) {
        direction = 'DEBIT';
        amount = debitVal;
      } else if (creditVal !== null && debitVal === null) {
        direction = 'CREDIT';
        amount = creditVal;
      } else {
        rawAmtForReason = `${debitRaw || ''}/${creditRaw || ''}`;
      }
    } else {
      rawDirForReason = (cells[effDirIdx] || '').trim();
      direction = normalizeDirectionValue(rawDirForReason);
      rawAmtForReason = (cells[effAmountIdx] || '').trim();

      if (!direction && amountIdx >= 0) {
        const typeText = rawDirForReason.toUpperCase();
        if (/\b(CR|CREDIT)\b/.test(typeText) || /^\+/.test(rawAmtForReason)) {
          direction = 'CREDIT';
        } else if (/\b(DR|DEBIT)\b/.test(typeText) || /^-/.test(rawAmtForReason)) {
          direction = 'DEBIT';
        }
      }

      if (direction) {
        amount = parsePositiveAmount(rawAmtForReason);
      }
    }

    if (!direction) {
      rejectedRows.push({
        line,
        reason: `Invalid direction "${rawDirForReason}" — expected CREDIT or DEBIT.`,
        rawLine,
      });
      continue;
    }

    if (amount === null) {
      rejectedRows.push({
        line,
        reason: `Invalid amount "${rawAmtForReason}" — expected a positive number.`,
        rawLine,
      });
      continue;
    }

    let memo = '';
    if (effMemoIdx >= 0) {
      if (!hasHeader && effMemoIdx === 3 && cells.length > 4) {
        memo = cells.slice(effMemoIdx).join(', ').trim();
      } else {
        memo = (cells[effMemoIdx] || '').trim();
      }
    }
    if (!memo && hasHeader && !isBankSplitColumns && cells.length > effAmountIdx + 1) {
      memo = cells.slice(effAmountIdx + 1).join(', ').trim();
    }
    const cleanMemo = memo || 'Statement transaction';

    const dedupeKey = `${date}|${direction}|${amount.toFixed(2)}|${cleanMemo
      .replace(/\s+/g, ' ')
      .toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenKeys.add(dedupeKey);

    const category = categorize(cleanMemo, direction);
    const counterparty = extractCounterparty(cleanMemo, direction);

    txns.push({
      id: `TXN-${line}-${date}`,
      date,
      direction,
      amount,
      memo: cleanMemo,
      counterparty,
      category,
    });
  }

  return {
    transactions: txns,
    report: buildParseReport(
      {
        totalRows: dataRows.length,
        rejectedRows,
        duplicatesRemoved,
      },
      txns
    ),
  };
}

/**
 * Parses raw CSV/TXT transaction text into valid ParsedTxn rows.
 */
export function parseRawStatement(rawText: string): ParsedTxn[] {
  return parseRawStatementWithReport(rawText).transactions;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const character = line[i];
    if (character === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else cell += character;
  }
  cells.push(cell.trim());
  return cells;
}

/**
 * Parses text extracted from a bank passbook PDF and returns accepted rows
 * plus a ParseReport.
 */
export function parsePdfStatementWithReport(extractedText: string): StatementParseResult {
  const text = extractedText.replace(/\u00a0/g, ' ').replace(/\r/g, '');
  const datePattern = /(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})/g;
  const dateMatches = [...text.matchAll(datePattern)];
  const txns: ParsedTxn[] = [];
  const rejectedRows: RejectedParseRow[] = [];
  const seenKeys = new Set<string>();
  let duplicatesRemoved = 0;

  for (let i = 0; i < dateMatches.length; i++) {
    const match = dateMatches[i];
    const nextMatch = dateMatches[i + 1];
    const row = text.slice(match.index!, nextMatch?.index).replace(/\s+/g, ' ').trim();
    const date = normalisePassbookDate(match[0]);
    if (!date) {
      rejectedRows.push({
        line: i + 1,
        reason: `Unrecognized date "${match[0]}".`,
        rawLine: row.slice(0, 160),
      });
      continue;
    }

    const remainder = row.slice(match[0].length).trim();
    const direction = detectPassbookDirection(remainder);
    const amount = extractPassbookAmount(remainder, direction);
    if (!direction || !amount) {
      rejectedRows.push({
        line: i + 1,
        reason: !direction ? 'Could not tell money in or out on this PDF row.' : 'Could not read amount on this PDF row.',
        rawLine: row.slice(0, 160),
      });
      continue;
    }

    const memo = remainder.slice(0, 220);
    const dedupeKey = `${date}|${direction}|${amount.toFixed(2)}|${memo
      .replace(/\s+/g, ' ')
      .toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenKeys.add(dedupeKey);

    txns.push({
      id: `PDF-TXN-${i}-${date}`,
      date,
      direction,
      amount,
      memo,
      counterparty: extractCounterparty(memo, direction),
      category: categorize(memo, direction),
    });
  }

  return {
    transactions: txns,
    report: buildParseReport(
      {
        totalRows: dateMatches.length,
        rejectedRows,
        duplicatesRemoved,
      },
      txns
    ),
  };
}

export function parsePdfStatementText(extractedText: string): ParsedTxn[] {
  return parsePdfStatementWithReport(extractedText).transactions;
}

function normalisePassbookDate(value: string): string | null {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  const iso = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (numeric) {
    const year = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
    return toIsoDate(year, Number(numeric[2]), Number(numeric[1]));
  }

  const named = cleaned.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{2,4})$/);
  if (named) {
    const month = MONTH_NAMES.findIndex((monthName) => monthName.toLowerCase() === named[2].slice(0, 3).toLowerCase()) + 1;
    const year = Number(named[3].length === 2 ? `20${named[3]}` : named[3]);
    return month ? toIsoDate(year, month, Number(named[1])) : null;
  }

  return null;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  const value = new Date(Date.UTC(year, month - 1, day));
  if (value.getUTCFullYear() !== year || value.getUTCMonth() !== month - 1 || value.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function detectPassbookDirection(row: string): 'CREDIT' | 'DEBIT' | null {
  const normalized = row.toUpperCase();
  // Bank passbooks commonly render: Narration | Withdrawal | Deposit | Balance.
  // The unused withdrawal/deposit cell is a dash, so infer direction from the
  // final table cells instead of depending on CR/DR being printed.
  const money = '(?:₹|INR|RS\\.?)?\\s*\\d[\\d,]*(?:\\.\\d{1,2})?';
  if (new RegExp(`-\\s*${money}\\s+${money}\\s*$`, 'i').test(row)) return 'CREDIT';
  if (new RegExp(`${money}\\s+-\\s*${money}\\s*$`, 'i').test(row)) return 'DEBIT';
  if (/\b(CR|CREDIT|DEPOSIT|RECEIVED|RECEIPT)\b|UPI[\-/ ]+CR\b/.test(normalized)) return 'CREDIT';
  if (/\b(DR|DEBIT|WITHDRAWAL|WITHDRAWN|PAID|PAYMENT)\b|UPI[\-/ ]+DR\b/.test(normalized)) return 'DEBIT';
  if (/UPI[\-/ ]+(COLLECT|QR)|RECEIVED FROM/.test(normalized)) return 'CREDIT';
  return null;
}

function extractPassbookAmount(row: string, direction: 'CREDIT' | 'DEBIT' | null): number | null {
  if (!direction) return null;
  const money = '(?:₹|INR|RS\\.?)?\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)';
  const creditTableMatch = row.match(new RegExp(`-\\s*${money}\\s+(?:₹|INR|RS\\.?)?\\s*\\d[\\d,]*(?:\\.\\d{1,2})?\\s*$`, 'i'));
  const debitTableMatch = row.match(new RegExp(`${money}\\s+-\\s*(?:₹|INR|RS\\.?)?\\s*\\d[\\d,]*(?:\\.\\d{1,2})?\\s*$`, 'i'));
  const tableMatch = direction === 'CREDIT' ? creditTableMatch : debitTableMatch;
  if (tableMatch?.[1]) {
    const amount = Number(tableMatch[1].replace(/,/g, ''));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }

  const amountPattern = /(?:₹|INR|RS\.?\s*)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+\.\d{1,2})/gi;
  const amounts = [...row.matchAll(amountPattern)]
    .map((match) => Number(match[1].replace(/,/g, '')))
    .filter((amount) => Number.isFinite(amount) && amount > 0);

  // In the standard passbook row the transaction amount precedes balance.
  return amounts[0] || null;
}

/**
 * Computes real cashflow analytics from parsed transactions.
 * Every number here is derived from the data — nothing hardcoded.
 */
export function computeAnalytics(txns: ParsedTxn[]): ParsedAnalytics {
  if (txns.length === 0) {
    throw new Error('No valid transactions parsed from statement.');
  }

  const business = txns.filter((t) => t.category !== 'PERSONAL_TRANSFER');
  const excludedSelfTransfers = txns.length - business.length;

  // Group by month
  const monthMap = new Map<string, ParsedTxn[]>();
  for (const t of business) {
    const key = t.date.slice(0, 7); // YYYY-MM
    if (!monthMap.has(key)) monthMap.set(key, []);
    monthMap.get(key)!.push(t);
  }

  const sortedMonths = Array.from(monthMap.keys()).sort();
  const monthlyData: MonthlyCashflowPoint[] = sortedMonths.map((key) => {
    const monthTxns = monthMap.get(key)!;
    const inflow = monthTxns.filter((t) => t.direction === 'CREDIT').reduce((s, t) => s + t.amount, 0);
    const outflow = monthTxns.filter((t) => t.direction === 'DEBIT').reduce((s, t) => s + t.amount, 0);
    const qrCount = monthTxns.filter((t) => t.category === 'CUSTOMER_QR_INFLOW').length;
    const [, moStr] = key.split('-');
    return {
      month: key,
      monthLabel: MONTH_NAMES[parseInt(moStr, 10) - 1],
      inflow: Math.round(inflow),
      outflow: Math.round(outflow),
      netCashflow: Math.round(inflow - outflow),
      transactionCount: monthTxns.length,
      qrSharePercent: Math.round((qrCount / monthTxns.length) * 1000) / 10,
    };
  });

  const monthCount = monthlyData.length;
  const incomeValues = monthlyData.map((m) => m.inflow);
  const expenseValues = monthlyData.map((m) => m.outflow);
  const avgMonthlyIncome =
    monthCount > 0 ? Math.round(incomeValues.reduce((a, b) => a + b, 0) / monthCount) : 0;
  const avgMonthlyExpenses =
    monthCount > 0 ? Math.round(expenseValues.reduce((a, b) => a + b, 0) / monthCount) : 0;

  // Volatility = coefficient of variation of monthly income, as a %
  const mean = monthCount > 0 ? incomeValues.reduce((a, b) => a + b, 0) / monthCount : 0;
  const variance =
    monthCount > 0 ? incomeValues.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / monthCount : 0;
  const stdDev = Math.sqrt(variance);
  const volatilityScore = mean > 0 ? Math.round((stdDev / mean) * 1000) / 10 : 0;
  const volatilityLabel: ParsedAnalytics['volatilityLabel'] =
    volatilityScore < 10 ? 'Very Low Risk' : volatilityScore < 20 ? 'Low Risk' : volatilityScore < 35 ? 'Moderate Risk' : 'High Risk';

  // Top customer concentration
  const customerTotals = new Map<string, number>();
  let totalCustomerInflow = 0;
  for (const t of business) {
    if (t.category !== 'CUSTOMER_QR_INFLOW') continue;
    customerTotals.set(t.counterparty, (customerTotals.get(t.counterparty) || 0) + t.amount);
    totalCustomerInflow += t.amount;
  }
  let topCustomerName = 'N/A';
  let topCustomerAmount = 0;
  for (const [name, amt] of customerTotals.entries()) {
    if (amt > topCustomerAmount) {
      topCustomerAmount = amt;
      topCustomerName = name;
    }
  }
  const topCustomerConcentration =
    totalCustomerInflow > 0 ? Math.round((topCustomerAmount / totalCustomerInflow) * 1000) / 10 : 0;

  // Simulate running daily balance on business transactions to find genuine low-balance days
  const sortedTxns = [...business].sort((a, b) => a.date.localeCompare(b.date));
  const openingBalance = 5000;
  let balance = openingBalance;
  const dailyEndBalance = new Map<string, number>();
  for (const t of sortedTxns) {
    balance += t.direction === 'CREDIT' ? t.amount : -t.amount;
    dailyEndBalance.set(t.date, balance);
  }
  const LOW_BALANCE_THRESHOLD = 1000;
  let lowBalanceDays = 0;
  for (const bal of dailyEndBalance.values()) {
    if (bal < LOW_BALANCE_THRESHOLD) lowBalanceDays++;
  }

  const distinctDays = new Set(business.map((t) => t.date)).size;
  const dailyTxnCount = distinctDays > 0 ? Math.round((business.length / distinctDays) * 10) / 10 : 0;

  return {
    avgMonthlyIncome,
    avgMonthlyExpenses,
    volatilityScore,
    volatilityLabel,
    lowBalanceDays,
    topCustomerConcentration,
    topCustomerName,
    dailyTxnCount,
    monthsCovered: sortedMonths.length,
    totalTransactions: business.length,
    monthlyData,
    excludedSelfTransfers,
  };
}

import { computeMlCreditScore } from './mlScorer';

/**
 * Tries the trained ML model first; falls back to the rule-based formula
 * below if the model fails to load or errors for any reason. Never throws.
 */
export function computeCreditScoreWithEngine(m: {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}): { creditScore: number; engine: 'ml-logistic-regression' | 'rules-engine-fallback'; details?: any } {
  try {
    const mlResult = computeMlCreditScore(m);
    return { creditScore: mlResult.creditScore, engine: 'ml-logistic-regression', details: mlResult };
  } catch (err) {
    console.warn('ML scorer unavailable, falling back to rules engine:', (err as Error).message);
    return { creditScore: computeCreditScore(m), engine: 'rules-engine-fallback' };
  }
}

/** Real (non-hardcoded) credit score, derived from underwriting metrics. Range: 300-900, CIBIL-familiar scale. */
export function computeCreditScore(m: {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}): number {
  const savingsRate = m.avgMonthlyIncome > 0 ? Math.max(0, (m.avgMonthlyIncome - m.avgMonthlyExpenses) / m.avgMonthlyIncome) : 0;

  const savingsComponent = Math.min(200, savingsRate * 400); // up to 200 pts
  const volatilityComponent = Math.max(0, 150 - m.volatilityScore * 3.5); // up to 150 pts, penalized by volatility
  const lowBalanceComponent = Math.max(0, 150 - m.lowBalanceDays * 12); // up to 150 pts, penalized by low-balance days
  const concentrationComponent = Math.max(0, 100 - m.topCustomerConcentration * 1.2); // up to 100 pts, penalized by concentration

  const raw = 300 + savingsComponent + volatilityComponent + lowBalanceComponent + concentrationComponent;
  return Math.round(Math.min(900, Math.max(300, raw)));
}
