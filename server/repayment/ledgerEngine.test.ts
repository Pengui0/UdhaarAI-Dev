import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { PassThrough } from 'node:stream';
import { computeLast30DaysRepaymentLedger } from './ledgerEngine';

process.env.UDHAAR_SKIP_AUTO_START = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'memory';
process.env.LLM_PROVIDER = 'deterministic';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function postJson(app: http.RequestListener, url: string, body: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  const reqStream = new PassThrough();
  const socket = Object.assign(reqStream, {
    remoteAddress: '127.0.0.1',
    encrypted: false,
  }) as unknown as net.Socket;
  const req = new http.IncomingMessage(socket);
  req.method = 'POST';
  req.url = url;
  req.headers = {
    'content-type': 'application/json',
    'content-length': String(payload.length),
    host: '127.0.0.1:3000',
  };

  const chunks: Buffer[] = [];
  const res = new http.ServerResponse(req);
  const out = new PassThrough();
  out.on('data', (c: Buffer) => chunks.push(Buffer.from(c)));
  res.assignSocket(out as unknown as net.Socket);

  const done = new Promise<{ status: number; json: any }>((resolve, reject) => {
    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const idx = raw.indexOf('\r\n\r\n');
      resolve({ status: res.statusCode, json: JSON.parse(idx >= 0 ? raw.slice(idx + 4) : raw) });
    });
    res.on('error', reject);
  });

  app(req, res);
  req.push(payload);
  req.push(null);
  return done;
}

test('computeLast30DaysRepaymentLedger filters last 30 days, computes shares and invariant totals', () => {
  const txns = [
    { id: 'old-1', date: '2026-01-01', direction: 'CREDIT', amount: 5000, counterparty: 'Old Customer' },
    { id: 'deb-1', date: '2026-04-10', direction: 'DEBIT', amount: 2000, counterparty: 'Supplier' },
    { id: 'c-1', date: '2026-03-20', direction: 'CREDIT', amount: 1000, counterparty: 'Asha' },
    { id: 'c-2', date: '2026-04-15', direction: 'CREDIT', amount: 2000, counterparty: 'Vikram' },
    { id: 'c-3', date: '2026-04-18', direction: 'CREDIT', amount: 3000, counterparty: 'Deepa' },
  ];

  const result = computeLast30DaysRepaymentLedger(txns, {
    startingBalance: 10000,
    outstandingBalance: 10000,
    skimPercentage: 10,
    createdAt: '2026-05-01T00:00:00.000Z',
  });

  assert.equal(result.windowStart, '2026-03-20');
  assert.equal(result.windowEnd, '2026-04-18');
  assert.equal(result.rows.length, 3);
  assert.equal(result.totalCreditsInWindow, 6000);
  assert.equal(result.totalShareInWindow, 600);
  assert.equal(result.nextReviewDate, '2026-05-31');

  const finalBalance = result.rows[result.rows.length - 1].balanceAfter;
  const summedShares = round2(result.rows.reduce((sum, r) => sum + r.shareTaken, 0));
  assert.equal(round2(summedShares + finalBalance), 10000);

  assert.equal(result.projection.averageDailyCredits, 200);
  assert.equal(result.projection.expectedMonthlyShare, 600);
  assert.equal(result.projection.expectedMonths, Math.ceil(10000 / 600));
  assert.equal(result.projection.bestCaseMonths, Math.ceil(10000 / 750));
  assert.equal(result.projection.slowCaseMonths, Math.ceil(10000 / 450));
});

test('computeLast30DaysRepaymentLedger never takes balance below zero', () => {
  const txns = [
    { id: 'c-1', date: '2026-04-15', direction: 'CREDIT', amount: 20000, counterparty: 'Big Buyer' },
    { id: 'c-2', date: '2026-04-16', direction: 'CREDIT', amount: 10000, counterparty: 'Second Buyer' },
  ];

  const result = computeLast30DaysRepaymentLedger(txns, {
    startingBalance: 1500,
    outstandingBalance: 1500,
    skimPercentage: 10,
  });

  assert.equal(result.rows[0].shareTaken, 1500);
  assert.equal(result.rows[0].balanceAfter, 0);
  assert.equal(result.rows[1].shareTaken, 0);
  assert.equal(result.rows[1].balanceAfter, 0);
  assert.equal(result.totalShareInWindow, 1500);
});

test('API /api/repayment/extra, /api/repayment/close, and /api/repayment/preview enforce ledger invariants and non-negative balance', async () => {
  const { createServerApp } = await import('../../server');
  const app = await createServerApp();

  const fs = await import('node:fs');
  const path = await import('node:path');
  const csv = fs.readFileSync(path.join(process.cwd(), 'samples/test-kirana-4months.csv'), 'utf8');

  const parseRes = await postJson(app, '/api/parse-statement', { rawText: csv });
  assert.equal(parseRes.status, 200);
  const parsed = parseRes.json;
  assert.equal(parsed.decision, 'ELIGIBLE');

  const underwriteRes = await postJson(app, '/api/underwrite', {
    monthlyInflow: parsed.analytics.avgMonthlyIncome,
    monthlyOutflow: parsed.analytics.avgMonthlyExpenses,
    dailyTxnCount: parsed.analytics.dailyTxnCount,
    volatilityScore: parsed.analytics.volatilityScore,
    lowBalanceDays: parsed.analytics.lowBalanceDays,
    topCustomerConcentration: parsed.analytics.topCustomerConcentration,
    monthsCovered: parsed.parseReport.monthsCovered,
    creditCount: parsed.txnCounts.creditCount,
  });
  assert.equal(underwriteRes.status, 200);
  const offer = underwriteRes.json.offer;

  const disburseRes = await postJson(app, '/api/loan/disburse', {
    merchantName: 'Ramesh',
    shopName: 'Ramesh Kirana',
    lenderName: 'Partner lender',
    disbursedAmount: offer.selectedAmount,
    tenureMonths: offer.tenureMonths,
    interestRateMonthly: offer.interestRateMonthly,
    skimPercentage: offer.skimRatePercent,
    analytics: {
      ...parsed.analytics,
      monthsCovered: parsed.parseReport.monthsCovered,
      creditCount: parsed.txnCounts.creditCount,
    },
  });
  assert.equal(disburseRes.status, 200, JSON.stringify(disburseRes.json));
  const loan = disburseRes.json.loan;
  assert.ok(loan.id);
  const totalRepayable = Number(loan.totalRepayable);

  const previewRes = await postJson(app, '/api/repayment/preview', { loanId: loan.id });
  assert.equal(previewRes.status, 200);
  const previewData = previewRes.json;
  assert.ok(previewData.rows.length > 0);
  assert.ok(previewData.windowStart && previewData.windowEnd);
  assert.ok(previewData.nextReviewDate);
  const previewSumShares = round2(previewData.rows.reduce((s: number, r: any) => s + r.shareTaken, 0));
  const previewEndBal = previewData.rows[previewData.rows.length - 1].balanceAfter;
  assert.equal(round2(previewSumShares + previewEndBal), totalRepayable);
  assert.ok(previewData.projection.expectedMonths >= 1);
  assert.ok(previewData.projection.bestCaseMonths <= previewData.projection.expectedMonths);
  assert.ok(previewData.projection.slowCaseMonths >= previewData.projection.expectedMonths);

  const ledgerEntries: number[] = [];
  const extra1 = await postJson(app, '/api/repayment/extra', { loanId: loan.id, amount: 1500 });
  assert.equal(extra1.status, 200);
  ledgerEntries.push(extra1.json.skimEvent.skimAmount);
  assert.equal(extra1.json.loan.amountRepaid, 1500);
  assert.equal(extra1.json.loan.outstandingBalance, round2(totalRepayable - 1500));

  const closed = await postJson(app, '/api/repayment/close', { loanId: loan.id });
  assert.equal(closed.status, 200);
  ledgerEntries.push(closed.json.skimEvent.skimAmount);
  assert.equal(closed.json.loan.status, 'SETTLED');
  assert.equal(closed.json.loan.outstandingBalance, 0);
  assert.equal(closed.json.loan.amountRepaid, totalRepayable);
  assert.equal(round2(ledgerEntries.reduce((s, n) => s + n, 0)), totalRepayable);

  const afterClose = await postJson(app, '/api/repayment/extra', { loanId: loan.id, amount: 500 });
  assert.equal(afterClose.status, 400);
});
