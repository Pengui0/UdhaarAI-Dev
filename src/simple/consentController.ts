export const CONSENT_VERSION = 'consent-v1';

export interface SimpleConsentRecord {
  version: string;
  timestamp: string;
}

export function canAcceptConsent(
  understoodReadAndKept: boolean,
  agreedToContinue: boolean
): boolean {
  return Boolean(understoodReadAndKept && agreedToContinue);
}

export function createConsentRecord(now: Date = new Date()): SimpleConsentRecord {
  return {
    version: CONSENT_VERSION,
    timestamp: now.toISOString(),
  };
}

export function consumePendingConsent(pendingConsent: SimpleConsentRecord | null): {
  consentPayload: SimpleConsentRecord | undefined;
  remainingConsent: SimpleConsentRecord | null;
} {
  if (!pendingConsent) {
    return { consentPayload: undefined, remainingConsent: null };
  }
  return {
    consentPayload: {
      version: pendingConsent.version,
      timestamp: pendingConsent.timestamp,
    },
    remainingConsent: null,
  };
}

export async function runDeleteMyRecord(
  deleteApiCall: () => Promise<{ deleted: boolean }>,
  clearLocalState: () => void
): Promise<boolean> {
  const result = await deleteApiCall();
  if (!result.deleted) {
    return false;
  }
  clearLocalState();
  return true;
}
