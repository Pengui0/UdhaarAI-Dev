export interface LoanReviewTotals {
  monthlyCost: number;
  totalInterest: number;
  totalToRepay: number;
}

/**
 * Matches server.ts interest and totalRepayable rounding identically.
 */
export function computeLoanReviewTotals(
  amount: number,
  tenureMonths: number,
  interestRatePercent: number
): LoanReviewTotals {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const safeMonths = Math.max(1, Number(tenureMonths) || 1);
  const safeRate = Math.max(0, Number(interestRatePercent) || 0);
  const monthlyCost = Math.round(safeAmount * (safeRate / 100));
  const totalInterest = Math.round(safeAmount * (safeRate / 100) * safeMonths);
  return {
    monthlyCost,
    totalInterest,
    totalToRepay: safeAmount + totalInterest,
  };
}

export type DisburseFailure =
  | {
      kind: 'decline';
      decision: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
      reasons: string[];
    }
  | {
      kind: 'error';
    };

/**
 * Classifies an error from /api/loan/disburse so 409 NOT_ELIGIBLE renders a
 * friendly decline card instead of a red error card.
 */
export function classifyDisburseFailure(err: unknown): DisburseFailure {
  if (err && typeof err === 'object') {
    const record = err as {
      code?: unknown;
      details?: {
        status?: unknown;
        decision?: unknown;
        reasons?: unknown;
      };
    };
    if (record.code === 'NOT_ELIGIBLE' || record.details?.status === 409) {
      const decision =
        record.details?.decision === 'NEEDS_MORE_DATA'
          ? 'NEEDS_MORE_DATA'
          : 'NOT_YET';
      const reasons = Array.isArray(record.details?.reasons)
        ? record.details.reasons.filter((r): r is string => typeof r === 'string')
        : [];
      return {
        kind: 'decline',
        decision,
        reasons,
      };
    }
  }
  return { kind: 'error' };
}

export interface HoldControllerOptions {
  durationMs?: number;
  tickMs?: number;
  now?: () => number;
  setIntervalFn?: (cb: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof setInterval>) => void;
  onProgress: (progress: number, isHolding: boolean) => void;
  onComplete: () => void;
}

export interface HoldController {
  startHold: (canAccept: boolean) => void;
  cancelHold: () => void;
  dispose: () => void;
}

/**
 * Enforces a continuous press-and-hold (default 3000ms) with smooth progress
 * updates. Releasing early cancels the hold and resets progress to 0.
 */
export function createHoldController(options: HoldControllerOptions): HoldController {
  const durationMs = options.durationMs ?? 3000;
  const tickMs = options.tickMs ?? 50;
  const now = options.now ?? (() => Date.now());
  const setIntervalFn = options.setIntervalFn ?? ((cb, ms) => setInterval(cb, ms));
  const clearIntervalFn = options.clearIntervalFn ?? ((id) => clearInterval(id));

  let timerId: ReturnType<typeof setInterval> | null = null;
  let startTime = 0;
  let completed = false;

  const stopTimer = () => {
    if (timerId !== null) {
      clearIntervalFn(timerId);
      timerId = null;
    }
  };

  const cancelHold = () => {
    stopTimer();
    completed = false;
    options.onProgress(0, false);
  };

  const startHold = (canAccept: boolean) => {
    if (!canAccept || timerId !== null || completed) return;
    startTime = now();
    options.onProgress(0, true);
    timerId = setIntervalFn(() => {
      const elapsed = Math.max(0, now() - startTime);
      const ratio = Math.min(1, elapsed / durationMs);
      if (ratio >= 1) {
        stopTimer();
        completed = true;
        options.onProgress(1, false);
        options.onComplete();
        return;
      }
      options.onProgress(ratio, true);
    }, tickMs);
  };

  return {
    startHold,
    cancelHold,
    dispose: stopTimer,
  };
}
