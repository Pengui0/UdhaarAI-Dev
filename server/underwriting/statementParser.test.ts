import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeAnalytics,
  parseRawStatement,
  parseRawStatementWithReport,
} from '../../statementParser';

test('handles CRLF and LF files with UTF-8 BOM and blank trailing lines identically', () => {
  const rows = [
    'date,direction,amount,memo',
    '2026-01-02,CREDIT,500,UPI/CR/Asha/qr/asha@ybl',
    '2026-01-05,DEBIT,200,UPI/DR/Wholesale Trader',
    '',
    '   ',
  ];
  const lf = parseRawStatementWithReport(rows.join('\n'));
  const crlf = parseRawStatementWithReport(`\uFEFF${rows.join('\r\n')}`);

  assert.equal(lf.report.totalRows, 2);
  assert.equal(lf.report.acceptedRows, 2);
  assert.equal(lf.report.rejectedRows.length, 0);
  assert.deepEqual(lf.report, crlf.report);
  assert.deepEqual(lf.transactions, crlf.transactions);
});

test('parses quoted memos with commas, comma-formatted amounts, rupee symbols, and lowercase directions', () => {
  const csv = [
    'date,direction,amount,memo',
    '2026-01-03,credit,"1,200.50","UPI/CR/Ramesh, Tea & Snacks/ramesh@okaxis"',
    '2026-01-04,debit,₹350.25,"Milk, Sugar Wholesale"',
    '2026-01-05,cr,₹2500,Counter sale',
    '2026-01-06,CREDIT,"3,450",Customer QR payment',
    '',
  ].join('\n');

  const { transactions, report } = parseRawStatementWithReport(csv);
  assert.equal(report.totalRows, 4);
  assert.equal(report.acceptedRows, 4);
  assert.equal(report.rejectedRows.length, 0);
  assert.equal(report.creditCount, 3);
  assert.equal(report.debitCount, 1);
  assert.equal(transactions[0].amount, 1200.5);
  assert.equal(transactions[0].direction, 'CREDIT');
  assert.equal(transactions[0].memo, 'UPI/CR/Ramesh, Tea & Snacks/ramesh@okaxis');
  assert.equal(transactions[1].amount, 350.25);
  assert.equal(transactions[1].direction, 'DEBIT');
  assert.equal(transactions[1].memo, 'Milk, Sugar Wholesale');
  assert.equal(transactions[2].amount, 2500);
  assert.equal(transactions[3].amount, 3450);
});

test('counts Dec to Jan across a year boundary as 2 distinct calendar months with accurate date range', () => {
  const csv = [
    'date,direction,amount,memo',
    '2025-12-10,CREDIT,1000,Customer A',
    '2025-12-28,DEBIT,400,WHOLESALE SUPPLIER',
    '2026-01-04,CREDIT,1200,Customer B',
    '2026-01-20,CREDIT,900,Customer C',
  ].join('\n');

  const { transactions, report } = parseRawStatementWithReport(csv);
  const analytics = computeAnalytics(transactions);
  assert.equal(report.monthsCovered, 2);
  assert.equal(report.firstDate, '2025-12-10');
  assert.equal(report.lastDate, '2026-01-20');
  assert.equal(analytics.monthsCovered, 2);
  assert.deepEqual(
    analytics.monthlyData.map((m) => m.month),
    ['2025-12', '2026-01']
  );
  assert.equal(analytics.monthlyData[0].monthLabel, 'Dec');
  assert.equal(analytics.monthlyData[1].monthLabel, 'Jan');
});

test('deduplicates exact duplicate rows and excludes self transfers from credit/debit counts', () => {
  const csv = [
    'date,direction,amount,memo',
    '2026-03-01,CREDIT,1500,UPI/CR/Suresh/kirana/suresh@ybl',
    '2026-03-01,CREDIT,1500,UPI/CR/Suresh/kirana/suresh@ybl',
    '2026-03-02,CREDIT,5000,UPI/CR/SELF TRANSFER FROM OWN ACCOUNT',
    '2026-03-03,DEBIT,800,BILLPAY/ELECTRICITY',
  ].join('\n');

  const { transactions, report } = parseRawStatementWithReport(csv);
  const analytics = computeAnalytics(transactions);

  assert.equal(report.totalRows, 4);
  assert.equal(report.duplicatesRemoved, 1);
  assert.equal(report.acceptedRows, 3);
  assert.equal(report.selfTransfersExcluded, 1);
  assert.equal(report.creditCount, 1);
  assert.equal(report.debitCount, 1);
  assert.equal(report.categoryCounts.CUSTOMER_QR_INFLOW, 1);
  assert.equal(report.categoryCounts.PERSONAL_TRANSFER, 1);
  assert.equal(report.categoryCounts.UTILITY_EXPENSE, 1);
  assert.equal(analytics.excludedSelfTransfers, 1);
  assert.equal(analytics.totalTransactions, 2);
});

test('reports exact 1-based line numbers and reasons when 3 of 40 rows are bad', () => {
  const lines = ['date,direction,amount,memo'];
  for (let i = 1; i <= 40; i++) {
    const day = String(((i - 1) % 28) + 1).padStart(2, '0');
    const month = String(Math.floor((i - 1) / 28) + 1).padStart(2, '0');
    if (i === 5) {
      lines.push(`2026-02-30,CREDIT,500,Bad calendar date`);
    } else if (i === 18) {
      lines.push(`2026-${month}-${day},SIDEWAYS,500,Bad direction`);
    } else if (i === 33) {
      lines.push(`2026-${month}-${day},CREDIT,not-a-number,Bad amount`);
    } else {
      lines.push(`2026-${month}-${day},CREDIT,${300 + i},Customer ${i}`);
    }
  }

  const { transactions, report } = parseRawStatementWithReport(lines.join('\n'));
  assert.equal(transactions.length, 37);
  assert.equal(report.totalRows, 40);
  assert.equal(report.acceptedRows, 37);
  assert.equal(report.rejectedRows.length, 3);
  assert.deepEqual(
    report.rejectedRows.map((r) => r.line),
    [6, 19, 34]
  );
  assert.match(report.rejectedRows[0].reason, /date/i);
  assert.match(report.rejectedRows[1].reason, /direction/i);
  assert.match(report.rejectedRows[2].reason, /amount/i);
  assert.equal(parseRawStatement(lines.join('\n')).length, 37);
});

test('kirana sample reports 4 months / 52 rows (40 credits, 12 debits) and thin sample reports 1 month / 8 rows (6 credits, 2 debits)', () => {
  const kiranaRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'samples/test-kirana-4months.csv'),
    'utf8'
  );
  const thinRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'samples/test-thin-1month.csv'),
    'utf8'
  );

  const kirana = parseRawStatementWithReport(kiranaRaw);
  assert.equal(kirana.report.totalRows, 52);
  assert.equal(kirana.report.acceptedRows, 52);
  assert.equal(kirana.report.rejectedRows.length, 0);
  assert.equal(kirana.report.monthsCovered, 4);
  assert.equal(kirana.report.creditCount, 40);
  assert.equal(kirana.report.debitCount, 12);
  assert.equal(kirana.report.firstDate, '2026-01-02');
  assert.equal(kirana.report.lastDate, '2026-04-30');

  const thin = parseRawStatementWithReport(thinRaw);
  assert.equal(thin.report.totalRows, 8);
  assert.equal(thin.report.acceptedRows, 8);
  assert.equal(thin.report.rejectedRows.length, 0);
  assert.equal(thin.report.monthsCovered, 1);
  assert.equal(thin.report.creditCount, 6);
  assert.equal(thin.report.debitCount, 2);
  assert.equal(thin.report.firstDate, '2026-04-03');
  assert.equal(thin.report.lastDate, '2026-04-25');
});
