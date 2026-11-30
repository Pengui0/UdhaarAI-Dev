import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';

process.env.UDHAAR_SKIP_AUTO_START = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'memory';
process.env.LLM_PROVIDER = 'deterministic';

function buildHighConcentrationCsv(): string {
  // 4 months (Jan..Apr 2026), 36 credits total, healthy cashflow,
  // but "Acme Bulk Distributor" contributes 80% of total credit inflow.
  const rows: string[] = ['date,direction,amount,memo'];
  const months = ['2026-01', '2026-02', '2026-03', '2026-04'];
  for (const ym of months) {
    rows.push(`${ym}-02,CREDIT,40000,Acme Bulk Distributor order`);
    for (let d = 1; d <= 8; d += 1) {
      const day = String(d * 3).padStart(2, '0');
      rows.push(`${ym}-${day},CREDIT,1250,Walkin customer ${ym}-${d}`);
    }
    rows.push(`${ym}-10,DEBIT,15000,Wholesale stock purchase`);
    rows.push(`${ym}-20,DEBIT,5000,Shop rent and power`);
  }
  return rows.join('\n') + '\n';
}

async function invokeAppJson(
  app: http.RequestListener,
  routePath: string,
  body: Record<string, unknown>
): Promise<{ status: number; json: any }> {
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  const reqStream = new PassThrough();
  const socketStub = Object.assign(reqStream, {
    remoteAddress: '127.0.0.1',
    encrypted: false,
  }) as unknown as net.Socket;

  const req = new http.IncomingMessage(socketStub);
  req.method = 'POST';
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

  const responseDone = new Promise<{ status: number; json: any }>((resolve, reject) => {
    res.on('finish', () => {
      try {
        const raw = Buffer.concat(resChunks).toString('utf8');
        const headerEnd = raw.indexOf('\r\n\r\n');
        const bodyText = headerEnd >= 0 ? raw.slice(headerEnd + 4) : raw;
        const json = bodyText ? JSON.parse(bodyText) : {};
        resolve({ status: res.statusCode, json });
      } catch (err) {
        reject(err);
      }
    });
    res.on('error', reject);
  });

  app(req, res);
  req.push(payload);
  req.push(null);

  return responseDone;
}

test('E2E API: kirana ELIGIBLE -> disburse 200; thin NEEDS_MORE_DATA -> 409; 80% concentration -> NOT_YET; Simple preset flow walk', async () => {
  const { createServerApp } = await import('../../server.ts');
  const app = await createServerApp();

  // 1. Kirana sample -> ELIGIBLE -> disburse succeeds (200)
  const kiranaCsv = fs.readFileSync(
    path.resolve(process.cwd(), 'samples/test-kirana-4months.csv'),
    'utf8'
  );
  const kiranaParse = await invokeAppJson(app, '/api/parse-statement', {
    rawText: kiranaCsv,
    fileName: 'test-kirana-4months.csv',
    mimeType: 'text/csv',
  });
  assert.equal(kiranaParse.status, 200);
  assert.equal(kiranaParse.json.decision, 'ELIGIBLE');
  assert.ok(kiranaParse.json.underwriting.eligibleAmount > 0);

  const kiranaDisburse = await invokeAppJson(app, '/api/loan/disburse', {
    merchantName: 'Kirana Owner',
    shopName: 'Kirana Store',
    lenderName: 'Partner lender (simulated)',
    disbursedAmount: kiranaParse.json.underwriting.eligibleAmount,
    tenureMonths: kiranaParse.json.underwriting.recommendedTenureMonths,
    interestRateMonthly: kiranaParse.json.underwriting.interestRateMonthly,
    skimPercentage: kiranaParse.json.underwriting.recommendedSkimRate,
    analytics: {
      ...kiranaParse.json.analytics,
      creditCount: kiranaParse.json.txnCounts.creditCount,
    },
  });
  assert.equal(kiranaDisburse.status, 200);
  assert.equal(kiranaDisburse.json.success, true);
  assert.equal(kiranaDisburse.json.loan.lenderName, 'Partner lender (simulated)');
  assert.equal(
    kiranaDisburse.json.loan.disbursedAmount,
    kiranaParse.json.underwriting.eligibleAmount
  );
  assert.ok(
    kiranaDisburse.json.loan.totalRepayable >=
      kiranaDisburse.json.loan.disbursedAmount
  );

  // 2. Thin sample -> NEEDS_MORE_DATA -> disburse returns 409 NOT_ELIGIBLE
  const thinCsv = fs.readFileSync(
    path.resolve(process.cwd(), 'samples/test-thin-1month.csv'),
    'utf8'
  );
  const thinParse = await invokeAppJson(app, '/api/parse-statement', {
    rawText: thinCsv,
    fileName: 'test-thin-1month.csv',
    mimeType: 'text/csv',
  });
  assert.equal(thinParse.status, 200);
  assert.equal(thinParse.json.decision, 'NEEDS_MORE_DATA');

  const thinDisburse = await invokeAppJson(app, '/api/loan/disburse', {
    merchantName: 'Thin Shop',
    shopName: 'Thin Shop',
    lenderName: 'Partner lender (simulated)',
    disbursedAmount: 25000,
    tenureMonths: 9,
    interestRateMonthly: 1.15,
    skimPercentage: 6,
    analytics: {
      ...thinParse.json.analytics,
      creditCount: thinParse.json.txnCounts.creditCount,
    },
  });
  assert.equal(thinDisburse.status, 409);
  assert.equal(thinDisburse.json.error?.code, 'NOT_ELIGIBLE');
  assert.equal(thinDisburse.json.decision, 'NEEDS_MORE_DATA');

  // 3. Hand-built file with one customer at 80% of inflow -> NOT_YET
  const concentratedCsv = buildHighConcentrationCsv();
  const concentratedParse = await invokeAppJson(app, '/api/parse-statement', {
    rawText: concentratedCsv,
    fileName: 'concentrated.csv',
    mimeType: 'text/csv',
  });
  assert.equal(concentratedParse.status, 200);
  assert.equal(concentratedParse.json.decision, 'NOT_YET');
  assert.ok(
    Array.isArray(concentratedParse.json.reasons) &&
      concentratedParse.json.reasons.includes('CUSTOMER_CONCENTRATION')
  );

  const concentratedDisburse = await invokeAppJson(app, '/api/loan/disburse', {
    merchantName: 'Concentrated Shop',
    shopName: 'Concentrated Shop',
    lenderName: 'Partner lender (simulated)',
    disbursedAmount: 25000,
    tenureMonths: 9,
    interestRateMonthly: 1.15,
    skimPercentage: 6,
    analytics: {
      ...concentratedParse.json.analytics,
      creditCount: concentratedParse.json.txnCounts.creditCount,
    },
  });
  assert.equal(concentratedDisburse.status, 409);
  assert.equal(concentratedDisburse.json.error?.code, 'NOT_ELIGIBLE');
  assert.equal(concentratedDisburse.json.decision, 'NOT_YET');

  // 4. Walk Simple Mode flow across the 3 demo presets and print decision, amount, and score
  const presetFiles = [
    { id: 'tea-stall', file: 'src/data/demo-tea-stall.csv' },
    { id: 'vegetable-vendor', file: 'src/data/demo-vegetable-vendor.csv' },
    { id: 'mobile-repair', file: 'src/data/demo-mobile-repair.csv' },
  ];
  for (const preset of presetFiles) {
    const raw = fs.readFileSync(path.resolve(process.cwd(), preset.file), 'utf8');
    const parsed = await invokeAppJson(app, '/api/parse-statement', {
      rawText: raw,
      fileName: path.basename(preset.file),
      mimeType: 'text/csv',
    });
    assert.equal(parsed.status, 200);
    const decision = parsed.json.decision;
    const amount = parsed.json.underwriting.eligibleAmount;
    const score = parsed.json.creditScoreEstimate;
    console.log(
      `PRESET_WALK preset=${preset.id} decision=${decision} amount=${amount} score=${score}`
    );

    if (decision === 'ELIGIBLE') {
      const disbursed = await invokeAppJson(app, '/api/loan/disburse', {
        merchantName: preset.id,
        shopName: preset.id,
        lenderName: 'Partner lender (simulated)',
        disbursedAmount: amount,
        tenureMonths: parsed.json.underwriting.recommendedTenureMonths,
        interestRateMonthly: parsed.json.underwriting.interestRateMonthly,
        skimPercentage: parsed.json.underwriting.recommendedSkimRate,
        analytics: {
          ...parsed.json.analytics,
          creditCount: parsed.json.txnCounts.creditCount,
        },
      });
      assert.equal(disbursed.status, 200);

      const skim = await invokeAppJson(app, '/api/repayment/skim', {
        loanId: disbursed.json.loan.id,
        dbLoanId: disbursed.json.loan.dbLoanId,
        incomingAmount: 500,
        customerName: 'Walk-in Customer',
        customerVpa: 'customer@upi',
        skimRatePercent: parsed.json.underwriting.recommendedSkimRate,
        repaymentType: 'AUTO_SKIM',
      });
      assert.equal(skim.status, 200);
    } else {
      const declined = await invokeAppJson(app, '/api/loan/disburse', {
        merchantName: preset.id,
        shopName: preset.id,
        lenderName: 'Partner lender (simulated)',
        disbursedAmount: 25000,
        tenureMonths: 9,
        interestRateMonthly: 1.15,
        skimPercentage: 6,
        analytics: {
          ...parsed.json.analytics,
          creditCount: parsed.json.txnCounts.creditCount,
        },
      });
      assert.equal(declined.status, 409);
    }
  }
});
