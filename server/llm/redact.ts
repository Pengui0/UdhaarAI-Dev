/**
 * Redacts sensitive PII (UPI VPAs, bank account numbers, phone numbers)
 * before sending any text to external LLM providers.
 */
export function redactPii(text: string): string {
  if (!text) return '';

  let sanitized = text;

  // 1. Full UPI IDs / VPAs (e.g. rahul98@okaxis, merchant.shop@ybl)
  sanitized = sanitized.replace(
    /\b[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\b/g,
    '[REDACTED_VPA]'
  );

  // 2. Explicit account labels (e.g. A/C No: 1234567890, Acct XX4321, AC: 987654321012)
  sanitized = sanitized.replace(
    /\b(?:a\/c|acct|account|ac)\s*(?:no\.?|number|#|:|-)?\s*[xX*#]*\d{4,18}\b/gi,
    '[REDACTED_ACCOUNT]'
  );

  // 3. Phone numbers (+91 / 91 / 0 prefixed or formatted 10-digit Indian mobile numbers, plus 3-3-4 formats)
  sanitized = sanitized.replace(
    /(?:\+?91[\s-]?|(?<!\d)0)?[6-9]\d{9}\b/g,
    '[REDACTED_PHONE]'
  );
  sanitized = sanitized.replace(
    /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g,
    '[REDACTED_PHONE]'
  );

  // 4. Standalone bank account numbers (9 to 18 consecutive digits not matching dates/amounts)
  sanitized = sanitized.replace(/\b\d{9,18}\b/g, '[REDACTED_ACCOUNT]');

  return sanitized;
}
