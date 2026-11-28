import { redactPii } from './redact';
import {
  MemoInput,
  ParseContext,
  UnderwritingMetricsInput,
  UnderwritingOfferInput,
} from './types';

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

export function buildParseTransactionsPrompt(
  memos: MemoInput[],
  context?: ParseContext,
  strictRetry: boolean = false
): string {
  const sanitizedMemos = memos.map((m) => ({
    index: m.index,
    direction: m.direction,
    amount: m.amount,
    memo: redactPii(m.memo).slice(0, 220),
  }));

  const shopHint = context?.businessType
    ? `Business type: ${redactPii(context.businessType).slice(0, 80)}.`
    : '';

  const strictPrefix = strictRetry
    ? 'STRICT RETRY: Your previous output was invalid JSON. Output ONLY a single raw JSON object with NO markdown fences, NO prose, NO comments.\n\n'
    : '';

  return `${strictPrefix}You classify Indian retail UPI/bank statement transactions for cashflow underwriting.
${shopHint}
Allowed categories (exact strings only):
- CUSTOMER_QR_INFLOW (only for CREDIT customer/QR sales)
- SUPPLIER_OUTFLOW (for DEBIT stock/vendor/inventory payments or unclassified DEBIT)
- UTILITY_EXPENSE (electricity, water, gas, broadband, utility bill payments)
- RENT (shop/premises rent or landlord payments)
- PERSONAL_TRANSFER (self-transfers, own account transfers, non-business personal transfers)

Transactions to classify:
${JSON.stringify(sanitizedMemos)}

Return ONLY valid JSON matching this exact schema:
{"transactions":[{"index":0,"counterparty":"Short Name","category":"CUSTOMER_QR_INFLOW"}]}`;
}

export function buildExplainPrompt(
  metrics: UnderwritingMetricsInput,
  offer: UnderwritingOfferInput,
  language: string
): string {
  const merchantName = redactPii(offer.merchantName || 'Partner').slice(0, 80);
  const businessType = redactPii(offer.businessType || 'Small Retail Business').slice(0, 80);
  const avgIncome = Number(metrics.avgMonthlyIncome || 0).toLocaleString('en-IN');
  const avgExpenses = Number(metrics.avgMonthlyExpenses || 0).toLocaleString('en-IN');
  const eligible = Number(offer.eligibleAmount || 0).toLocaleString('en-IN');
  const skimLabel = String(offer.skimRate).includes('%')
    ? String(offer.skimRate)
    : `${offer.skimRate}%`;
  const interestLabel = String(offer.interestRate).includes('%')
    ? String(offer.interestRate)
    : `${offer.interestRate}%`;

  return `You are UdhaarAI's credit underwriting assistant for small Indian informal retail businesses.
Explain the cashflow underwrite for merchant "${merchantName}" running a "${businessType}".
Target Language: ${language} (Write strictly in ${language} and its native script — Devanagari for Hindi/Marathi, Tamil script for Tamil, Bengali script for Bengali, English for English; use clear, respectful, colloquial vernacular terms).

Computed Underwriting Numbers (USE ONLY THESE EXACT NUMBERS — NEVER INVENT ANY OTHER NUMBERS):
- Monthly Inflow: ₹${avgIncome}
- Monthly Outflow: ₹${avgExpenses}
- Volatility: ${metrics.volatilityScore} (${metrics.volatilityLabel || 'Low Risk'})
- Low Balance Days: ${metrics.lowBalanceDays ?? 0}
- Top Customer Concentration: ${metrics.topCustomerConcentration}
- Eligible Credit Limit: ₹${eligible}
- Monthly Interest Rate: ${interestLabel}
- Auto-Skim Rate: ${skimLabel} per incoming QR transaction

Instructions:
1. Provide a warm, clear summary explaining why they qualified using only the computed numbers above.
2. Provide 3 specific bullet highlights.
3. Provide a short spoken voice transcript for Soundbox / speech audio.
4. Return ONLY valid raw JSON (no markdown fences, no extra text):
{
  "summary": "...",
  "keyHighlights": ["...", "...", "..."],
  "audioTranscript": "..."
}`;
}
