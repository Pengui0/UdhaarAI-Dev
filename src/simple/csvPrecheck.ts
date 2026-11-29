import type { SimpleStringKey } from './i18n';

export type CsvPrecheckError = {
  ok: false;
  line: number;
  messageKey: SimpleStringKey;
  fixKey: SimpleStringKey;
};

export type CsvPrecheckSuccess = {
  ok: true;
  rowCount: number;
};

export type CsvPrecheckResult = CsvPrecheckSuccess | CsvPrecheckError;

function isValidIsoDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Client-side CSV/TXT pre-check before calling /api/parse-statement:
 * - Header present (date, direction, amount, memo)
 * - At least 5 data rows
 * - Dates in YYYY-MM-DD
 * - Direction is CREDIT or DEBIT
 * - Amount is positive numeric
 *
 * Returns the 1-based line number of the first bad row and a fix key.
 */
export function precheckPaymentCsv(rawText: string): CsvPrecheckResult {
  const rawLines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const nonEmptyLines: Array<{ lineNum: number; text: string }> = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].trim();
    if (trimmed.length > 0) {
      nonEmptyLines.push({ lineNum: i + 1, text: trimmed });
    }
  }

  if (nonEmptyLines.length === 0) {
    return {
      ok: false,
      line: 1,
      messageKey: 'record.errBadHeader',
      fixKey: 'record.fixBadHeader',
    };
  }

  const headerLine = nonEmptyLines[0];
  const cols = headerLine.text
    .split(',')
    .map((c) => c.trim().toLowerCase());
  const dateIdx = cols.indexOf('date');
  const dirIdx = cols.indexOf('direction');
  const amtIdx = cols.indexOf('amount');

  if (dateIdx === -1 || dirIdx === -1 || amtIdx === -1) {
    return {
      ok: false,
      line: headerLine.lineNum,
      messageKey: 'record.errBadHeader',
      fixKey: 'record.fixBadHeader',
    };
  }

  const dataRows = nonEmptyLines.slice(1);
  if (dataRows.length < 5) {
    const lastLine = nonEmptyLines[nonEmptyLines.length - 1].lineNum;
    return {
      ok: false,
      line: lastLine,
      messageKey: 'record.errTooFewRows',
      fixKey: 'record.fixTooFewRows',
    };
  }

  const minCols = Math.max(dateIdx, dirIdx, amtIdx) + 1;

  for (const row of dataRows) {
    const parts = row.text.split(',');
    if (parts.length < minCols) {
      return {
        ok: false,
        line: row.lineNum,
        messageKey: 'record.errBadRow',
        fixKey: 'record.fixBadRow',
      };
    }

    const dateVal = parts[dateIdx].trim();
    if (!isValidIsoDate(dateVal)) {
      return {
        ok: false,
        line: row.lineNum,
        messageKey: 'record.errBadDate',
        fixKey: 'record.fixBadDate',
      };
    }

    const dirVal = parts[dirIdx].trim().toUpperCase();
    if (dirVal !== 'CREDIT' && dirVal !== 'DEBIT') {
      return {
        ok: false,
        line: row.lineNum,
        messageKey: 'record.errBadDirection',
        fixKey: 'record.fixBadDirection',
      };
    }

    const amtRaw = parts[amtIdx].trim();
    const amtNum = Number(amtRaw);
    if (!amtRaw || !Number.isFinite(amtNum) || amtNum <= 0) {
      return {
        ok: false,
        line: row.lineNum,
        messageKey: 'record.errBadAmount',
        fixKey: 'record.fixBadAmount',
      };
    }
  }

  return { ok: true, rowCount: dataRows.length };
}
