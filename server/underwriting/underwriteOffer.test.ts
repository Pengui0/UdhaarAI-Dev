import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { PassThrough } from 'node:stream';
import test from 'node:test';

process.env.UDHAAR_SKIP_AUTO_START = '1';
process.env.NODE_ENV = 'production';
process.env.DATA_STORE = 'memory';
process.env.LLM_PROVIDER = 'deterministic';

async function postUnderwrite(app: http.RequestListener, body: Record<string, unknown>) {
  const payload = Buffer.from(JSON.stringify(body), 'utf8');
  const reqStream = new PassThrough();
  const socket = Object.assign(reqStream, {
    remoteAddress: '127.0.0.1',
    encrypted: false,
  }) as unknown as net.Socket;
  const req = new http.IncomingMessage(socket);
  req.method = 'POST';
  req.url = '/api/underwrite';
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

const ELIGIBLE_BASE = {
  monthlyInflow: 85000,
  monthlyOutflow: 51000,
  volatilityScore: 14,
  lowBalanceDays: 2,
  topCustomerConcentration: 18,
  monthsCovered: 4,
  creditCount: 40,
};

test('POST /api/underwrite recalculates terms for requestedAmount multiples of 5000 and enforces bounds', async () => {
  const { createServerApp } = await import('../../server.ts');
  const app = await createServerApp();

  const fullOffer = await postUnderwrite(app, ELIGIBLE_BASE);
  assert.equal(fullOffer.status, 200);
  assert.equal(fullOffer.json.decision, 'ELIGIBLE');
  const maxLimit = fullOffer.json.metrics.eligibleAmount;
  assert.ok(maxLimit >= 25000);
  assert.equal(fullOffer.json.offer.selectedAmount, maxLimit);
  assert.ok(fullOffer.json.offer.allowedTenures.length >= 1);

  // Choose lower multiple of 5000 -> shorter feasible tenure and lower total cost
  const lowerOffer = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    requestedAmount: 30000,
  });
  assert.equal(lowerOffer.status, 200);
  assert.equal(lowerOffer.json.offer.selectedAmount, 30000);
  assert.ok(lowerOffer.json.offer.totalToRepay > 30000);
  assert.ok(lowerOffer.json.offer.totalCost < fullOffer.json.offer.totalCost);

  // Reject non-multiple of 5000
  const badStep = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    requestedAmount: 32500,
  });
  assert.equal(badStep.status, 400);
  assert.equal(badStep.json.error?.code, 'INVALID_REQUESTED_AMOUNT');

  // Reject amount above eligible max limit
  const overMax = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    requestedAmount: maxLimit + 5000,
  });
  assert.equal(overMax.status, 400);
  assert.equal(overMax.json.error?.code, 'AMOUNT_OUT_OF_RANGE');

  // Reject amount below minimum
  const underMin = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    requestedAmount: 10000,
  });
  assert.equal(underMin.status, 400);
  assert.equal(underMin.json.error?.code, 'AMOUNT_OUT_OF_RANGE');

  // Reject infeasible short tenure
  const tooShortTenure = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    requestedAmount: maxLimit,
    requestedTenureMonths: 1,
  });
  assert.equal(tooShortTenure.status, 400);
  assert.equal(tooShortTenure.json.error?.code, 'INVALID_REQUESTED_TENURE');

  // Decline state returns 409 if requestedAmount specified, or 200 offer: null when omitted
  const needsMore = await postUnderwrite(app, {
    ...ELIGIBLE_BASE,
    monthsCovered: 1,
    creditCount: 8,
  });
  assert.equal(needsMore.status, 200);
  assert.equal(needsMore.json.decision, 'NEEDS_MORE_DATA');
  assert.equal(needsMore.json.offer, null);
});
