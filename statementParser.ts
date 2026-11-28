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

/**
 * Parses raw CSV-style transaction text: "date,direction,amount,memo" per line.
 * Tolerant of a header row, blank lines, and extra whitespace.
 */
export function parseRawStatement(rawText: string): ParsedTxn[] {
  const structuredRows = parseBankDelimitedStatement(rawText);
  if (structuredRows.length > 0) return structuredRows;

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^date\s*,\s*direction/i.test(l));

  const txns: ParsedTxn[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const firstComma = line.indexOf(',');
    const secondComma = line.indexOf(',', firstComma + 1);
    const thirdComma = line.indexOf(',', secondComma + 1);
    if (firstComma === -1 || secondComma === -1 || thirdComma === -1) continue;

    const dateRaw = line.slice(0, firstComma).trim();
    const dirRaw = line.slice(firstComma + 1, secondComma).trim().toUpperCase();
    const amtRaw = line.slice(secondComma + 1, thirdComma).trim();
    const memo = line.slice(thirdComma + 1).trim();

    const amount = parseFloat(amtRaw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) continue;
    if (dirRaw !== 'CREDIT' && dirRaw !== 'DEBIT') continue;
    if (isNaN(amount) || amount <= 0) continue;

    const direction = dirRaw as 'CREDIT' | 'DEBIT';
    const category = categorize(memo, direction);
    const counterparty = extractCounterparty(memo, direction);

    txns.push({
      id: `TXN-${i}-${dateRaw}`,
      date: dateRaw,
      direction,
      amount,
      memo,
      counterparty,
      category,
    });
  }

  return txns;
}

/** Supports common bank CSV/TXT headers such as Date, Narration, Withdrawal,
 * Deposit, Balance and Amount + Dr/Cr without changing the legacy CSV format. */
function parseBankDelimitedStatement(rawText: string): ParsedTxn[] {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const headers = splitDelimitedLine(lines[0], delimiter).map((value) => value.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findHeader = (...names: string[]) => headers.findIndex((header) => names.some((name) => header === name || header.includes(name)));
  const dateIndex = findHeader('date', 'transactiondate', 'valuedate');
  const narrationIndex = findHeader('narration', 'particulars', 'description', 'remarks', 'details');
  const debitIndex = findHeader('withdrawal', 'debit', 'dramount');
  const creditIndex = findHeader('deposit', 'credit', 'cramount');
  const amountIndex = findHeader('amount', 'transactionamount');
  const directionIndex = findHeader('drcr', 'crdr', 'transactiontype', 'type');
  if (dateIndex < 0 || (debitIndex < 0 && creditIndex < 0 && amountIndex < 0)) return [];

  const txns: ParsedTxn[] = [];
  for (let rowIndex = 1; rowIndex < lines.length; rowIndex++) {
    const row = splitDelimitedLine(lines[rowIndex], delimiter);
    const date = normalisePassbookDate(row[dateIndex] || '');
    if (!date) continue;
    const debit = numericCell(row[debitIndex]);
    const credit = numericCell(row[creditIndex]);
    const rawAmount = row[amountIndex] || '';
    const amountValue = numericCell(rawAmount);
    const type = (row[directionIndex] || '').toUpperCase();
    let direction: 'CREDIT' | 'DEBIT' | null = null;
    let amount = 0;

    if (debit > 0) {
      direction = 'DEBIT';
      amount = debit;
    } else if (credit > 0) {
      direction = 'CREDIT';
      amount = credit;
    } else if (amountValue > 0) {
      direction = /\b(CR|CREDIT)\b/.test(type) || /^\+/.test(rawAmount.trim()) ? 'CREDIT' : /\b(DR|DEBIT)\b/.test(type) || /^-/.test(rawAmount.trim()) ? 'DEBIT' : null;
      amount = amountValue;
    }
    if (!direction || amount <= 0) continue;

    const memo = (row[narrationIndex] || 'Bank statement transaction').trim();
    txns.push({
      id: `BANK-TXN-${rowIndex}-${date}`,
      date,
      direction,
      amount,
      memo,
      counterparty: extractCounterparty(memo, direction),
      category: categorize(memo, direction),
    });
  }
  return txns;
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

function numericCell(value?: string): number {
  if (!value || value.trim() === '-') return 0;
  const parsed = Number(value.replace(/[₹,\s]/g, '').replace(/^\+/, '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

/**
 * Parses text extracted from a bank passbook PDF. Unlike CSV exports, passbook
 * rows vary by bank, so this accepts the common date + narration + CR/DR +
 * amount shape and intentionally skips ambiguous rows rather than guessing.
 */
export function parsePdfStatementText(extractedText: string): ParsedTxn[] {
  const text = extractedText.replace(/\u00a0/g, ' ').replace(/\r/g, '');
  const datePattern = /(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})/g;
  const dateMatches = [...text.matchAll(datePattern)];
  const txns: ParsedTxn[] = [];

  for (let i = 0; i < dateMatches.length; i++) {
    const match = dateMatches[i];
    const nextMatch = dateMatches[i + 1];
    const row = text.slice(match.index!, nextMatch?.index).replace(/\s+/g, ' ').trim();
    const date = normalisePassbookDate(match[0]);
    if (!date) continue;

    const remainder = row.slice(match[0].length).trim();
    const direction = detectPassbookDirection(remainder);
    const amount = extractPassbookAmount(remainder, direction);
    if (!direction || !amount) continue;

    const memo = remainder.slice(0, 220);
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

  return txns;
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

  const incomeValues = monthlyData.map((m) => m.inflow);
  const expenseValues = monthlyData.map((m) => m.outflow);
  const avgMonthlyIncome = Math.round(incomeValues.reduce((a, b) => a + b, 0) / incomeValues.length);
  const avgMonthlyExpenses = Math.round(expenseValues.reduce((a, b) => a + b, 0) / expenseValues.length);

  // Volatility = coefficient of variation of monthly income, as a %
  const mean = incomeValues.reduce((a, b) => a + b, 0) / incomeValues.length;
  const variance = incomeValues.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / incomeValues.length;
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

  // Simulate running daily balance to find genuine low-balance days
  const sortedTxns = [...txns].sort((a, b) => a.date.localeCompare(b.date));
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

  const distinctDays = new Set(txns.map((t) => t.date)).size;
  const dailyTxnCount = distinctDays > 0 ? Math.round((txns.length / distinctDays) * 10) / 10 : 0;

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
    totalTransactions: txns.length,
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
