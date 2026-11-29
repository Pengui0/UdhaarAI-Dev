import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDisburseFailure,
  computeLoanReviewTotals,
  createHoldController,
} from './reviewHoldController.ts';

test('computeLoanReviewTotals matches monthly cost and total repayable', () => {
  const totals = computeLoanReviewTotals(70_000, 9, 1.15);
  assert.equal(totals.monthlyCost, 805);
  assert.equal(totals.totalInterest, 7245);
  assert.equal(totals.totalToRepay, 77245);
});

test('hold controller stays inactive when checkbox is unchecked and ignores tap alone', () => {
  let fakeNow = 1000;
  let intervalCb: (() => void) | null = null;
  let lastProgress = 0;
  let holding = false;
  let completedCount = 0;

  const ctrl = createHoldController({
    durationMs: 3000,
    tickMs: 50,
    now: () => fakeNow,
    setIntervalFn: (cb) => {
      intervalCb = cb;
      return 1 as unknown as ReturnType<typeof setInterval>;
    },
    clearIntervalFn: () => {
      intervalCb = null;
    },
    onProgress: (p, h) => {
      lastProgress = p;
      holding = h;
    },
    onComplete: () => {
      completedCount += 1;
    },
  });

  // Unchecked tick box blocks hold
  ctrl.startHold(false);
  assert.equal(holding, false);
  assert.equal(intervalCb, null);
  assert.equal(completedCount, 0);

  // Checked tick box, hold 2500ms then release (tap / short press) -> cancels without completion
  ctrl.startHold(true);
  assert.equal(holding, true);
  fakeNow += 2500;
  intervalCb?.();
  assert.ok(lastProgress > 0.8 && lastProgress < 1);
  assert.equal(completedCount, 0);

  ctrl.cancelHold();
  assert.equal(holding, false);
  assert.equal(lastProgress, 0);
  assert.equal(completedCount, 0);
  assert.equal(intervalCb, null);
});

test('hold controller completes after continuous 3-second hold', () => {
  let fakeNow = 5000;
  let intervalCb: (() => void) | null = null;
  let lastProgress = 0;
  let holding = false;
  let completedCount = 0;

  const ctrl = createHoldController({
    durationMs: 3000,
    tickMs: 50,
    now: () => fakeNow,
    setIntervalFn: (cb) => {
      intervalCb = cb;
      return 2 as unknown as ReturnType<typeof setInterval>;
    },
    clearIntervalFn: () => {
      intervalCb = null;
    },
    onProgress: (p, h) => {
      lastProgress = p;
      holding = h;
    },
    onComplete: () => {
      completedCount += 1;
    },
  });

  ctrl.startHold(true);
  fakeNow += 1500;
  intervalCb?.();
  assert.equal(lastProgress, 0.5);
  assert.equal(holding, true);
  assert.equal(completedCount, 0);

  fakeNow += 1500;
  intervalCb?.();
  assert.equal(lastProgress, 1);
  assert.equal(holding, false);
  assert.equal(completedCount, 1);
  assert.equal(intervalCb, null);
});

test('classifyDisburseFailure maps 409 NOT_ELIGIBLE to friendly decline with reasons', () => {
  const err409 = Object.assign(
    new Error('Loan cannot be disbursed because eligibility checks did not pass.'),
    {
      code: 'NOT_ELIGIBLE',
      details: {
        status: 409,
        decision: 'NOT_YET',
        reasons: ['LOW_INFLOW', 'CUSTOMER_CONCENTRATION'],
      },
    }
  );

  const classified = classifyDisburseFailure(err409);
  assert.deepEqual(classified, {
    kind: 'decline',
    decision: 'NOT_YET',
    reasons: ['LOW_INFLOW', 'CUSTOMER_CONCENTRATION'],
  });

  const generic = classifyDisburseFailure(
    Object.assign(new Error('Server down'), { code: 'INTERNAL_ERROR' })
  );
  assert.deepEqual(generic, { kind: 'error' });
});
