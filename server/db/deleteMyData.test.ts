import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import {
  BatchWriteCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { DynamoRepository, InMemoryRepository, type DynamoDocClientLike } from './index';
import { appLogger } from '../security/middleware';

process.env.UDHAAR_SKIP_AUTO_START = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'memory';
process.env.LLM_PROVIDER = 'deterministic';

async function invokeApp(
  app: http.RequestListener,
  method: 'POST' | 'DELETE',
  routePath: string,
  body?: Record<string, unknown>
): Promise<{ status: number; json: any; setCookie: string | string[] | undefined }> {
  const payload = body ? Buffer.from(JSON.stringify(body), 'utf8') : Buffer.alloc(0);
  const reqStream = new PassThrough();
  const socketStub = Object.assign(reqStream, {
    remoteAddress: '127.0.0.1',
    encrypted: false,
  }) as unknown as net.Socket;

  const req = new http.IncomingMessage(socketStub);
  req.method = method;
  req.url = routePath;
  req.headers = {
    'content-type': 'application/json',
    'content-length': String(payload.length),
    host: '127.0.0.1:3000',
  };

  const resChunks: Buffer[] = [];
  const res = new http.ServerResponse(req);
  const outStream = new PassThrough();
  outStream.on('data', (chunk: Buffer) => {
    resChunks.push(Buffer.from(chunk));
  });
  res.assignSocket(outStream as unknown as net.Socket);

  const responseDone = new Promise<{
    status: number;
    json: any;
    setCookie: string | string[] | undefined;
  }>((resolve, reject) => {
    res.on('finish', () => {
      try {
        const raw = Buffer.concat(resChunks).toString('utf8');
        const headerEnd = raw.indexOf('\r\n\r\n');
        const bodyText = headerEnd >= 0 ? raw.slice(headerEnd + 4) : raw;
        const json = bodyText ? JSON.parse(bodyText) : {};
        resolve({
          status: res.statusCode,
          json,
          setCookie: res.getHeader('set-cookie') as string | string[] | undefined,
        });
      } catch (err) {
        reject(err);
      }
    });
    res.on('error', reject);
  });

  app(req, res);
  if (payload.length > 0) {
    req.push(payload);
  }
  req.push(null);

  return responseDone;
}

test('InMemoryRepository.deleteMerchantData deletes all data for one merchant without affecting others', async () => {
  const repo = new InMemoryRepository();
  await repo.upsertMerchant({
    id: 'merchant-a',
    name: 'Asha',
    shop_name: 'Asha Shop',
    category: 'kirana',
  });
  await repo.upsertMerchant({
    id: 'merchant-b',
    name: 'Bala',
    shop_name: 'Bala Shop',
    category: 'kirana',
  });

  const loanA = await repo.createLoan('merchant-a', {
    lender_name: 'Partner lender',
    disbursed_amount: 50000,
    total_repayable: 55000,
    amount_repaid: 0,
    outstanding_balance: 55000,
    interest_rate_monthly: 1.1,
    skim_percentage: 6,
    tenure_months: 6,
    credit_score: 700,
    status: 'ACTIVE',
  });
  await repo.addSkimEvent('merchant-a', loanA.id, {
    customer_name: 'Walk-in',
    customer_vpa: 'walkin@upi',
    payment_amount: 1000,
    skim_amount: 60,
    net_settlement: 940,
    skim_percentage: 6,
    loan_balance_after: 54940,
  });

  const loanB = await repo.createLoan('merchant-b', {
    lender_name: 'Partner lender',
    disbursed_amount: 60000,
    total_repayable: 66000,
    amount_repaid: 0,
    outstanding_balance: 66000,
    interest_rate_monthly: 1.1,
    skim_percentage: 6,
    tenure_months: 6,
    credit_score: 700,
    status: 'ACTIVE',
  });

  const deleted = await repo.deleteMerchantData('merchant-a');
  assert.ok(deleted >= 2);
  assert.equal(await repo.getMerchant('merchant-a'), null);
  assert.equal(await repo.getActiveLoan('merchant-a'), null);
  assert.equal(await repo.getLoanById('merchant-a', loanA.id), null);
  assert.deepEqual(await repo.listSkimEvents('merchant-a', loanA.id), []);

  // Merchant B must remain completely intact
  assert.ok(await repo.getMerchant('merchant-b'));
  assert.equal((await repo.getActiveLoan('merchant-b'))?.id, loanB.id);
});

test('DynamoRepository.deleteMerchantData deletes >25 items in batches without touching other merchants', async () => {
  const table = new Map<string, Record<string, any>>();
  const keyOf = (pk: string, sk: string) => `${pk}||${sk}`;

  const docClient: DynamoDocClientLike = {
    async send(command: unknown) {
      if (command instanceof PutCommand) {
        const item = command.input.Item!;
        table.set(keyOf(item.PK, item.SK), { ...item });
        return {};
      }
      if (command instanceof BatchWriteCommand) {
        const reqs = Object.values(command.input.RequestItems || {}).flat();
        for (const r of reqs) {
          if (r.PutRequest?.Item) {
            const item = r.PutRequest.Item;
            table.set(keyOf(item.PK, item.SK), { ...item });
          }
          if (r.DeleteRequest?.Key) {
            const key = r.DeleteRequest.Key;
            table.delete(keyOf(key.PK, key.SK));
          }
        }
        return {};
      }
      if (command instanceof QueryCommand) {
        const pk = command.input.ExpressionAttributeValues?.[':pk'] as string;
        const items = Array.from(table.values()).filter((item) => item.PK === pk);
        return { Items: items.map((i) => ({ PK: i.PK, SK: i.SK })) };
      }
      throw new Error('Unexpected command');
    },
  };

  const repo = new DynamoRepository({ docClient, tableName: 'test-table' });
  await repo.upsertMerchant({
    id: 'm1',
    name: 'M1',
    shop_name: 'M1 Shop',
    category: 'kirana',
  });
  const fakeTxns = Array.from({ length: 30 }, (_, idx) => ({
    id: `T-${idx}`,
    date: '2026-01-01',
    direction: 'CREDIT' as const,
    amount: 100,
    memo: `Sale ${idx}`,
    counterparty: 'Customer',
    category: 'CUSTOMER_QR_INFLOW' as const,
  }));
  await repo.saveTransactions('m1', 'rpt-1', fakeTxns);
  await repo.upsertMerchant({
    id: 'm2',
    name: 'M2',
    shop_name: 'M2 Shop',
    category: 'kirana',
  });

  const deletedCount = await repo.deleteMerchantData('m1');
  assert.equal(deletedCount, 31);
  assert.equal(
    Array.from(table.values()).filter((item) => item.PK === 'MERCHANT#m1').length,
    0
  );
  assert.equal(
    Array.from(table.values()).filter((item) => item.PK === 'MERCHANT#m2').length,
    1
  );
});

test('Consent metadata logs cleanly without personal data and DELETE /api/my-data clears active session loan', async () => {
  const { createServerApp } = await import('../../server.ts');
  const app = await createServerApp();

  const loggedRecords: Array<Record<string, unknown>> = [];
  const origInfo = appLogger.info.bind(appLogger);
  (appLogger as any).info = (obj: Record<string, unknown>, msg?: string) => {
    if (obj && typeof obj === 'object') {
      loggedRecords.push({ ...obj, msg });
    }
    return origInfo(obj, msg);
  };

  try {
    const kiranaCsv = fs.readFileSync(
      path.resolve(process.cwd(), 'samples/test-kirana-4months.csv'),
      'utf8'
    );
    const consentTimestamp = '2026-11-30T07:15:00.000Z';
    const parseRes = await invokeApp(app, 'POST', '/api/parse-statement', {
      rawText: kiranaCsv,
      fileName: 'test-kirana-4months.csv',
      consent: {
        version: 'consent-v1',
        timestamp: consentTimestamp,
      },
    });
    assert.equal(parseRes.status, 200);

    const consentLog = loggedRecords.find((entry) => entry.event === 'simple_consent');
    assert.ok(consentLog, 'Expected clean consent metadata log');
    assert.equal(consentLog.consentVersion, 'consent-v1');
    assert.equal(consentLog.consentTimestamp, consentTimestamp);
    assert.equal('rawText' in consentLog, false);
    assert.equal('ownerName' in consentLog, false);

    const disburseRes = await invokeApp(app, 'POST', '/api/loan/disburse', {
      merchantName: 'Ramesh',
      shopName: 'Ramesh Kirana',
      lenderName: 'Partner lender',
      disbursedAmount: parseRes.json.underwriting.eligibleAmount,
      tenureMonths: parseRes.json.underwriting.recommendedTenureMonths,
      interestRateMonthly: parseRes.json.underwriting.interestRateMonthly,
      skimPercentage: parseRes.json.underwriting.recommendedSkimRate,
      analytics: {
        ...parseRes.json.analytics,
        creditCount: parseRes.json.txnCounts.creditCount,
      },
    });
    assert.equal(disburseRes.status, 200);
    const loanId = disburseRes.json.loan.id;
    assert.ok(loanId);

    const delRes = await invokeApp(app, 'DELETE', '/api/my-data');
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.deleted, true);
    assert.ok(delRes.json.deletedCount >= 1);
    const cookieHeader = Array.isArray(delRes.setCookie)
      ? delRes.setCookie.join(';')
      : String(delRes.setCookie || '');
    assert.ok(cookieHeader.includes('udhaarai_sid=;'), 'Expected cleared session cookie');
    assert.ok(cookieHeader.includes('Max-Age=0'), 'Expected Max-Age=0 on deleted cookie');

    // Old loan must no longer exist after deletion
    const skimRes = await invokeApp(app, 'POST', '/api/repayment/skim', {
      loanId,
      incomingAmount: 500,
      skimRatePercent: 6,
    });
    assert.equal(skimRes.status, 404);
    assert.equal(skimRes.json.error?.code, 'LOAN_NOT_FOUND');
  } finally {
    (appLogger as any).info = origInfo;
  }
});
