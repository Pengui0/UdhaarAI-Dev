const GUIDE_STORAGE_KEY = 'simple_guide_seen';
let memoryGuideSeenFallback = false;

export function hasSeenFirstRunGuide(): boolean {
  if (memoryGuideSeenFallback) return true;
  if (typeof window === 'undefined') return false;
  try {
    const val = window.localStorage.getItem(GUIDE_STORAGE_KEY);
    if (val === '1') {
      memoryGuideSeenFallback = true;
      return true;
    }
  } catch {
    // Storage blocked; rely on memory fallback
  }
  return false;
}

export function markFirstRunGuideSeen(): void {
  memoryGuideSeenFallback = true;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUIDE_STORAGE_KEY, '1');
  } catch {
    // Ignore blocked storage
  }
}

export function resetFirstRunGuideForTest(): void {
  memoryGuideSeenFallback = false;
}
