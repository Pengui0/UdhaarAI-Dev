import { z } from 'zod';
import { ExplanationOutput, ParsedMemoClassification } from './types';

export const TransactionCategorySchema = z.enum([
  'CUSTOMER_QR_INFLOW',
  'SUPPLIER_OUTFLOW',
  'UTILITY_EXPENSE',
  'RENT',
  'PERSONAL_TRANSFER',
]);

export const ParsedMemoItemSchema = z.object({
  index: z.number().int().nonnegative(),
  counterparty: z.string().trim().min(1).max(120),
  category: TransactionCategorySchema,
});

export const ParseTransactionsWrapperSchema = z.object({
  transactions: z.array(ParsedMemoItemSchema),
});

export const ParseTransactionsArraySchema = z.array(ParsedMemoItemSchema);

export function parseStrictTransactionsJson(
  rawText: string,
  expectedIndices: number[]
): ParsedMemoClassification[] {
  const trimmed = rawText.trim();
  const jsonValue: unknown = JSON.parse(trimmed);

  const wrapperResult = ParseTransactionsWrapperSchema.safeParse(jsonValue);
  const items = wrapperResult.success
    ? wrapperResult.data.transactions
    : ParseTransactionsArraySchema.parse(jsonValue);

  const expectedSet = new Set(expectedIndices);
  const filtered = items.filter((item) => expectedSet.has(item.index));
  if (filtered.length !== expectedIndices.length) {
    throw new Error(
      `Expected ${expectedIndices.length} transaction classifications, got ${filtered.length}`
    );
  }

  return filtered;
}

export const ExplanationResponseSchema = z.object({
  summary: z.string().trim().min(1),
  keyHighlights: z.array(z.string().trim().min(1)).min(1),
  audioTranscript: z.string().trim().min(1),
});

export function parseStrictExplanationJson(rawText: string): ExplanationOutput {
  const trimmed = rawText.trim();
  const jsonValue: unknown = JSON.parse(trimmed);
  return ExplanationResponseSchema.parse(jsonValue);
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const TAMIL_RE = /[\u0B80-\u0BFF]/;
const BENGALI_RE = /[\u0980-\u09FF]/;
const LATIN_RE = /[A-Za-z]/;

export function normalizeLanguageKey(
  language: string
): 'en' | 'hi' | 'ta' | 'bn' | 'mr' {
  const lower = language.trim().toLowerCase();
  if (lower.includes('hindi') || lower === 'hi') return 'hi';
  if (lower.includes('tamil') || lower === 'ta') return 'ta';
  if (lower.includes('bengali') || lower === 'bn') return 'bn';
  if (lower.includes('marathi') || lower === 'mr') return 'mr';
  return 'en';
}

/**
 * Verifies that the generated explanation text is written in the expected script
 * for the requested language.
 */
export function isExpectedLanguageScript(
  explanation: ExplanationOutput,
  language: string
): boolean {
  const combined = `${explanation.summary} ${explanation.audioTranscript}`.trim();
  if (!combined) return false;

  const key = normalizeLanguageKey(language);
  if (key === 'hi' || key === 'mr') return DEVANAGARI_RE.test(combined);
  if (key === 'ta') return TAMIL_RE.test(combined);
  if (key === 'bn') return BENGALI_RE.test(combined);

  return (
    LATIN_RE.test(combined) &&
    !DEVANAGARI_RE.test(combined) &&
    !TAMIL_RE.test(combined) &&
    !BENGALI_RE.test(combined)
  );
}
