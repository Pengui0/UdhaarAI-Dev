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

function splitCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function cleanPositiveNum(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/[₹,\s]/g, '')
    .replace(/^(?:INR|RS\.?)/i, '')
    .replace(/^\+/, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Tolerant upload pre-check for RecordScreen:
 * supports RFC-4180 quotes, commas in amounts, ₹ prefix, lowercase credit/debit,
 * and split Debit/Credit bank headers. Allows partial bad rows through when at
 * least 5 valid rows exist so ParseReport surfaces exact skipped line reasons.
 */
export function precheckStatementUpload(rawText: string): CsvPrecheckResult {
  const stripped = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = stripped.split('\n');
  const nonEmptyLines: Array<{ lineNum: number; text: string }> = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const trimmed = rawLines[i].trim();
    if (trimmed.length > 0) {
      nonEmptyLines.push({ lineNum: i + 1, text: trimmed });
    }
  }

  if (nonEmptyLines.length === 0) {
    return { ok: false, line: 1, messageKey: 'record.errBadHeader', fixKey: 'record.fixBadHeader' };
  }

  const delimiter = nonEmptyLines[0].text.includes('\t') ? '\t' : ',';
  const headerCols = splitCsvRow(nonEmptyLines[0].text, delimiter).map((c) =>
    c.toLowerCase().replace(/[^a-z0-9]/g, '')
  );
  const findHeader = (...names: string[]) =>
    headerCols.findIndex((header) => names.some((name) => header === name || header.includes(name)));

  const dateIdx = findHeader('date', 'transactiondate', 'valuedate');
  const dirIdx = findHeader('direction', 'drcr', 'crdr', 'transactiontype', 'type');
  const debitIdx = findHeader('withdrawal', 'debit', 'dramount');
  const creditIdx = findHeader('deposit', 'credit', 'cramount');
  const amtIdx = findHeader('amount', 'transactionamount');

  const isBankSplit = dateIdx >= 0 && dirIdx < 0 && (debitIdx >= 0 || creditIdx >= 0);
  const hasSimpleHeader = dateIdx >= 0 && (isBankSplit || (dirIdx >= 0 && amtIdx >= 0));
  if (!hasSimpleHeader) {
    return {
      ok: false,
      line: nonEmptyLines[0].lineNum,
      messageKey: 'record.errBadHeader',
      fixKey: 'record.fixBadHeader',
    };
  }

  const dataRows = nonEmptyLines.slice(1);
  if (dataRows.length < 5) {
    return {
      ok: false,
      line: nonEmptyLines[nonEmptyLines.length - 1].lineNum,
      messageKey: 'record.errTooFewRows',
      fixKey: 'record.fixTooFewRows',
    };
  }

  let validCount = 0;
  let firstErr: CsvPrecheckError | null = null;

  for (const row of dataRows) {
    const parts = splitCsvRow(row.text, delimiter);
    if (parts.length < (isBankSplit ? 2 : 3)) {
      if (!firstErr) {
        firstErr = { ok: false, line: row.lineNum, messageKey: 'record.errBadRow', fixKey: 'record.fixBadRow' };
      }
      continue;
    }

    const rawDate = (parts[dateIdx] || '').trim();
    const isDateOk =
      isValidIsoDate(rawDate) ||
      /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(rawDate) ||
      /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}$/.test(rawDate);
    if (!isDateOk) {
      if (!firstErr) {
        firstErr = { ok: false, line: row.lineNum, messageKey: 'record.errBadDate', fixKey: 'record.fixBadDate' };
      }
      continue;
    }

    if (isBankSplit) {
      const debitVal = debitIdx >= 0 ? cleanPositiveNum(parts[debitIdx]) : null;
      const creditVal = creditIdx >= 0 ? cleanPositiveNum(parts[creditIdx]) : null;
      if ((debitVal !== null && creditVal === null) || (creditVal !== null && debitVal === null)) {
        validCount += 1;
      } else if (!firstErr) {
        firstErr = { ok: false, line: row.lineNum, messageKey: 'record.errBadAmount', fixKey: 'record.fixBadAmount' };
      }
      continue;
    }

    const dirVal = (parts[dirIdx] || '').trim().toUpperCase();
    if (dirVal !== 'CREDIT' && dirVal !== 'DEBIT' && dirVal !== 'CR' && dirVal !== 'DR') {
      if (!firstErr) {
        firstErr = { ok: false, line: row.lineNum, messageKey: 'record.errBadDirection', fixKey: 'record.fixBadDirection' };
      }
      continue;
    }

    const amtVal = cleanPositiveNum(parts[amtIdx]);
    if (amtVal === null) {
      if (!firstErr) {
        firstErr = { ok: false, line: row.lineNum, messageKey: 'record.errBadAmount', fixKey: 'record.fixBadAmount' };
      }
      continue;
    }
    validCount += 1;
  }

  if (validCount < 5) {
    return (
      firstErr || {
        ok: false,
        line: nonEmptyLines[nonEmptyLines.length - 1].lineNum,
        messageKey: 'record.errTooFewRows',
        fixKey: 'record.fixTooFewRows',
      }
    );
  }

  return { ok: true, rowCount: validCount };
}
