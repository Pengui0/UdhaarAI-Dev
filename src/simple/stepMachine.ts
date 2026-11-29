import { SIMPLE_STEPS, SimpleStepId } from './types';

export type UiMode = 'simple' | 'advanced';

const UI_MODE_STORAGE_KEY = 'ui_mode';
let memoryUiModeFallback: UiMode = 'simple';

/**
 * Reads ui_mode ('simple' | 'advanced', default 'simple') from localStorage
 * with an in-memory fallback when storage is unavailable or blocked.
 */
export function loadUiMode(): UiMode {
  if (typeof window === 'undefined') return memoryUiModeFallback;
  try {
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (raw === 'simple' || raw === 'advanced') {
      memoryUiModeFallback = raw;
      return raw;
    }
  } catch {
    // Storage blocked (private mode, sandboxed iframe, quota error)
  }
  return memoryUiModeFallback;
}

/**
 * Persists ui_mode to localStorage inside try/catch while updating
 * the in-memory fallback.
 */
export function saveUiMode(mode: UiMode): void {
  memoryUiModeFallback = mode;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors; memory fallback remains active
  }
}

export function isSimpleStepId(value: string): value is SimpleStepId {
  return (SIMPLE_STEPS as readonly string[]).includes(value);
}

/**
 * Parses a plain URL hash (e.g. "#health") into a SimpleStepId.
 * Returns null if the hash is empty or unrecognized.
 */
export function parseStepFromHash(hash: string): SimpleStepId | null {
  const cleaned = hash.replace(/^#/, '').trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === 'shop') return 'record';
  return isSimpleStepId(cleaned) ? cleaned : null;
}

export function getStepNumber(step: SimpleStepId): number {
  const idx = SIMPLE_STEPS.indexOf(step);
  return idx >= 0 ? idx + 1 : 1;
}

export function getNextStep(step: SimpleStepId): SimpleStepId | null {
  const idx = SIMPLE_STEPS.indexOf(step);
  if (idx < 0 || idx >= SIMPLE_STEPS.length - 1) return null;
  return SIMPLE_STEPS[idx + 1];
}

export function getPrevStep(step: SimpleStepId): SimpleStepId | null {
  const idx = SIMPLE_STEPS.indexOf(step);
  if (idx <= 0) return null;
  return SIMPLE_STEPS[idx - 1];
}

const CONSENT_EXEMPT_STEPS: ReadonlySet<SimpleStepId> = new Set([
  'language',
  'consent',
]);

/**
 * Guards steps after 'consent': entering any later step/hash without consent
 * redirects to 'consent'.
 */
export function guardStep(
  targetStep: SimpleStepId,
  hasConsented: boolean
): SimpleStepId {
  if (hasConsented || CONSENT_EXEMPT_STEPS.has(targetStep)) {
    return targetStep;
  }
  return 'consent';
}
