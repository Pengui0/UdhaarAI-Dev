import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type { UPITransaction } from '../types.ts';
import {
  buildFlatLedgerRows,
  computePeriodGaps,
  computeWindowSlice,
  filterLedgerTransactions,
  getRecordResultBanner,
  maskAccountLast4,
  sanitizeLast4Digits,
  toServerTransactionsWithOverride,
} from './ledgerController.ts';
import { precheckStatementUpload } from './csvPrecheck.ts';

process.env.UDHAAR_SKIP_AUTO_START = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'memory';
process.env.LLM_PROVIDER = 'deterministic';

const SAMPLE_TXNS: UPITransaction[] = [
  {
    id: '1',
    timestamp: '2026-04-02',
    counterparty: 'Rohan Gupta',
    counterpartyUPI: '',
    category: 'CUSTOMER_QR_INFLOW',
    direction: 'INFLOW',
    amount: 2400,
    mode: 'UPI_QR',
    memo: 'UPI/CR/Rohan Gupta/ration QR',
  },
  {
    id: '2',
    timestamp: '2026-04-02',
    counterparty: 'Mahalaxmi Traders',
    counterpartyUPI: '',
    category: 'SUPPLIER_OUTFLOW',
    direction: 'OUTFLOW',
    amount: 9500,
    mode: 'UPI_P2P',
    memo: 'UPI/DR/Mahalaxmi Wholesale Traders',
  },
  {
    id: '3',
    timestamp: '2026-04-01',
    counterparty: 'Landlord',
    counterpartyUPI: '',
    category: 'RENT',
    direction: 'OUTFLOW',
    amount: 6000,
    mode: 'UPI_P2P',
    memo: 'Shop rent April',
  },
  {
    id: '4',
    timestamp: '2026-03-30',
    counterparty: 'BESCOM',
    counterpartyUPI: '',
    category: 'UTILITY_EXPENSE',
    direction: 'OUTFLOW',
    amount: 1250,
    mode: 'UPI_P2P',
    memo: 'BILLPAY/ELECTRICITY',
  },
  {
    id: '5',
    timestamp: '2026-03-29',
    counterparty: 'Own account',
    counterpartyUPI: '',
    category: 'PERSONAL_TRANSFER',
    direction: 'INFLOW',
    amount: 5000,
    mode: 'UPI_P2P',
    memo: 'SELF TRANSFER OWN SAVINGS',
  },
];

test('filterLedgerTransactions filters by chip and search text and builds date headers', () => {
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'ALL', '').length, 5);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'INFLOW', '').length, 2);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'OUTFLOW', '').length, 3);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'SUPPLIER_OUTFLOW', '').length, 1);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'RENT', '').length, 1);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'UTILITY_EXPENSE', '').length, 1);
  assert.equal(filterLedgerTransactions(SAMPLE_TXNS, 'PERSONAL_TRANSFER', '').length, 1);

  const searchRohan = filterLedgerTransactions(SAMPLE_TXNS, 'ALL', 'rohan');
  assert.equal(searchRohan.length, 1);
  assert.equal(searchRohan[0].id, '1');

  const flat = buildFlatLedgerRows(SAMPLE_TXNS);
  // 4 distinct dates (2026-04-02, 2026-04-01, 2026-03-30, 2026-03-29) + 5 txn rows = 9 flat rows
  assert.equal(flat.length, 9);
  assert.equal(flat[0].kind, 'header');
  if (flat[0].kind === 'header') {
    assert.equal(flat[0].date, '2026-04-02');
    assert.equal(flat[0].dayTotalIn, 2400);
    assert.equal(flat[0].dayTotalOut, 9500);
    assert.equal(flat[0].count, 2);
  }
});

test('windowing slice keeps DOM bounded for 3000 rows and detects calendar month gaps', () => {
  const slice = computeWindowSlice(3200, 6400, 420, 64, 5);
  assert.ok(slice.startIndex >= 90);
  assert.ok(slice.endIndex - slice.startIndex <= 25);
  assert.equal(slice.topSpacerPx, slice.startIndex * 64);

  const gaps = computePeriodGaps('2025-12-01', '2026-03-15', ['2025-12', '2026-02', '2026-03']);
  assert.equal(gaps.gapCount, 1);
  assert.deepEqual(gaps.missingMonths, ['2026-01']);

  assert.equal(sanitizeLast4Digits('12ab3456'), '1234');
  assert.equal(maskAccountLast4('12ab3456'), '**** 1234');
});

test('precheckStatementUpload allows 37 good + 3 bad rows through for ParseReport while blocking <5 valid rows', () => {
  const mixed = ['date,direction,amount,memo'];
  for (let i = 1; i <= 10; i++) {
    if (i === 4) {
      mixed.push('bad-date,CREDIT,500,Broken line');
    } else {
      mixed.push(`2026-01-${String(i).padStart(2, '0')},credit,"1,200.50",Customer ${i}`);
    }
  }
  const mixedRes = precheckStatementUpload(mixed.join('\n'));
  assert.equal(mixedRes.ok, true);

  const tooFewValid = precheckStatementUpload(
    ['date,direction,amount,memo', 'bad-date,CREDIT,500,a', '2026-01-02,CREDIT,500,b'].join('\n')
  );
  assert.equal(tooFewValid.ok, false);

  const result = getRecordResultBanner({
    reportId: 'R1',
    generatedAt: 'now',
    persona: {} as any,
    avgMonthlyIncome: 10000,
    avgMonthlyExpenses: 5000,
    growthVsLastQuarter: 0,
    monthsCovered: 1,
    volatilityScore: 10,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 0,
    topCustomerConcentration: 20,
    dailyTxnCount: 1,
    cashBufferDays: 5,
    eligibleAmount: 0,
    interestRate: 1.15,
    tenureMonths: 9,
    skimRatePercent: 6,
    decision: 'NEEDS_MORE_DATA',
    checks: [
      { code: 'TOO_FEW_MONTHS', passed: false, actual: 1, required: 3 },
      { code: 'TOO_FEW_CREDITS', passed: false, actual: 6, required: 30 },
    ],
    parseReport: {
      totalRows: 8,
      acceptedRows: 8,
      rejectedRows: [],
      firstDate: '2026-04-03',
      lastDate: '2026-04-25',
      monthsCovered: 1,
      creditCount: 6,
      debitCount: 2,
      duplicatesRemoved: 0,
      selfTransfersExcluded: 0,
      categoryCounts: {
        CUSTOMER_QR_INFLOW: 6,
        SUPPLIER_OUTFLOW: 1,
        UTILITY_EXPENSE: 1,
        RENT: 0,
        PERSONAL_TRANSFER: 0,
      },
    },
    explanation: { summary: '', highlights: [], audioTranscript: '' },
  });
  assert.equal(result.tone, 'amber');
  assert.equal(result.status, 'ADD_MONTHS');
  assert.equal(result.missingMonths, 2);
  assert.equal(result.missingCredits, 24);
});

test('POST /api/recalculate-statement genuinely updates analytics and selfTransfersExcluded after category override', async () => {
  const { createServerApp } = await import('../../server.ts');
  const app = await createServerApp();

  const invoke = async (routePath: string, body: Record<string, unknown>) => {
    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    const reqStream = new PassThrough();
    const socket = Object.assign(reqStream, {
      remoteAddress: '127.0.0.1',
      encrypted: false,
    }) as unknown as net.Socket;
    const req = new http.IncomingMessage(socket);
    req.method = 'POST';
    req.url = routePath;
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
  };

  const kiranaCsv = fs.readFileSync(
    path.resolve(process.cwd(), 'samples/test-kirana-4months.csv'),
    'utf8'
  );
  const parsed = await invoke('/api/parse-statement', { rawText: kiranaCsv });
  assert.equal(parsed.status, 200);
  assert.equal(parsed.json.parseReport.creditCount, 40);
  assert.equal(parsed.json.parseReport.selfTransfersExcluded, 0);

  // Override one CUSTOMER_QR_INFLOW transaction to PERSONAL_TRANSFER
  const uiTxns: UPITransaction[] = parsed.json.transactions.map((t: any) => ({
    id: t.id,
    timestamp: t.date,
    counterparty: t.counterparty,
    counterpartyUPI: '',
    category: t.category,
    direction: t.direction === 'CREDIT' ? 'INFLOW' : 'OUTFLOW',
    amount: t.amount,
    mode: 'UPI_QR',
    memo: t.memo,
  }));
  const firstCredit = uiTxns.find((t) => t.direction === 'INFLOW')!;
  const updatedPayload = toServerTransactionsWithOverride(
    uiTxns,
    firstCredit.id,
    'PERSONAL_TRANSFER'
  );

  const recalc = await invoke('/api/recalculate-statement', {
    transactions: updatedPayload,
    rawStats: {
      totalRows: parsed.json.parseReport.totalRows,
      duplicatesRemoved: parsed.json.parseReport.duplicatesRemoved,
      rejectedRows: parsed.json.parseReport.rejectedRows,
    },
  });
  assert.equal(recalc.status, 200);
  assert.equal(recalc.json.parseReport.selfTransfersExcluded, 1);
  assert.equal(recalc.json.parseReport.creditCount, 39);
  assert.ok(recalc.json.analytics.avgMonthlyIncome < parsed.json.analytics.avgMonthlyIncome);
});
