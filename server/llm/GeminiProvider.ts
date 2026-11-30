import { GoogleGenAI } from '@google/genai';
import { DeterministicProvider } from './DeterministicProvider';
import { logLlmCall } from './logger';
import {
  buildExplainPrompt,
  buildParseTransactionsPrompt,
  chunkArray,
} from './prompts';
import {
  isExpectedLanguageScript,
  parseStrictExplanationJson,
  parseStrictTransactionsJson,
} from './schemas';
import {
  ExplainUnderwritingResult,
  LlmProvider,
  MemoInput,
  ParseContext,
  ParsedMemoClassification,
  ParseTransactionsResult,
  StatementImageTransaction,
  UnderwritingMetricsInput,
  UnderwritingOfferInput,
} from './types';

const CANDIDATE_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'] as const;
const DEFAULT_CHUNK_SIZE = 30;

export class GeminiProvider implements LlmProvider {
  readonly name = 'gemini' as const;
  private readonly deterministic = new DeterministicProvider();
  private readonly apiKey?: string;
  private cachedClient?: GoogleGenAI;

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? process.env.GEMINI_API_KEY?.trim();
  }

  private getClient(): GoogleGenAI | null {
    if (!this.apiKey) return null;
    if (!this.cachedClient) {
      this.cachedClient = new GoogleGenAI({
        apiKey: this.apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return this.cachedClient;
  }

  private async generateJson(prompt: string): Promise<{
    text: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  }> {
    const client = this.getClient();
    if (!client) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    let lastError: unknown;
    for (const modelName of CANDIDATE_MODELS) {
      try {
        const response = await client.models.generateContent({
          model: modelName,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        return {
          text: (response.text || '').trim(),
          inputTokens: response.usageMetadata?.promptTokenCount,
          outputTokens: response.usageMetadata?.candidatesTokenCount,
          totalTokens: response.usageMetadata?.totalTokenCount,
        };
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('All Gemini models failed.');
  }

  async extractStatementImage(
    imageBase64: string,
    mimeType: string
  ): Promise<StatementImageTransaction[]> {
    const client = this.getClient();
    if (!client) throw new Error('GEMINI_API_KEY is not configured.');

    const prompt = `Read the transaction rows visible in this bank or UPI statement image. Return JSON only as {"transactions":[{"date":"YYYY-MM-DD","direction":"CREDIT"|"DEBIT","amount":number,"memo":"visible transaction description"}]}. Include only rows whose date, amount, and debit/credit direction are legible. Do not invent, infer, or complete missing digits or rows. Convert dates to YYYY-MM-DD only when unambiguous. Amounts must be positive numeric values in INR. Exclude balances, headings, totals, page numbers, account numbers, phone numbers, and personal identity details. Preserve the transaction memo text but omit account identifiers and UPI IDs. If no rows can be read, return {"transactions":[]}.`;
    let lastError: unknown;
    for (const modelName of CANDIDATE_MODELS) {
      try {
        const response = await client.models.generateContent({
          model: modelName,
          contents: [
            { inlineData: { mimeType, data: imageBase64 } },
            { text: prompt },
          ],
          config: { responseMimeType: 'application/json' },
        });
        const raw = JSON.parse((response.text || '').trim()) as {
          transactions?: unknown;
        };
        if (!Array.isArray(raw.transactions)) throw new Error('Image extraction response is missing transactions.');
        const transactions: StatementImageTransaction[] = [];
        for (const item of raw.transactions.slice(0, 2000)) {
          if (!item || typeof item !== 'object') continue;
          const row = item as Record<string, unknown>;
          if (
            typeof row.date !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
            (row.direction !== 'CREDIT' && row.direction !== 'DEBIT') ||
            typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount <= 0 ||
            typeof row.memo !== 'string' || !row.memo.trim()
          ) continue;
          transactions.push({
            date: row.date,
            direction: row.direction,
            amount: row.amount,
            memo: row.memo.trim().slice(0, 240),
          });
        }
        return transactions;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Gemini could not read this image.');
  }

  async parseTransactions(
    rawMemos: MemoInput[],
    context?: ParseContext
  ): Promise<ParseTransactionsResult> {
    if (rawMemos.length === 0) {
      return { items: [], providerUsed: this.name };
    }

    if (!this.getClient()) {
      const reason = 'GEMINI_API_KEY not configured';
      logLlmCall({
        provider: this.name,
        operation: 'parseTransactions',
        latencyMs: 0,
        fallbackReason: reason,
      });
      const fallback = await this.deterministic.parseTransactions(rawMemos, context);
      return { ...fallback, fallbackReason: reason };
    }

    const chunks = chunkArray(rawMemos, DEFAULT_CHUNK_SIZE);
    const results: ParsedMemoClassification[] = [];
    let anyFallbackReason: string | undefined;

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
      const chunk = chunks[chunkIndex];
      const expectedIndices = chunk.map((m) => m.index);
      const start = Date.now();
      let usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } = {};

      try {
        const first = await this.generateJson(
          buildParseTransactionsPrompt(chunk, context, false)
        );
        usage = first;

        try {
          const parsed = parseStrictTransactionsJson(first.text, expectedIndices);
          results.push(...parsed);
          logLlmCall({
            provider: this.name,
            operation: 'parseTransactions',
            latencyMs: Date.now() - start,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            totalTokens: usage.totalTokens,
            chunkIndex: chunkIndex + 1,
            chunkCount: chunks.length,
          });
          continue;
        } catch {
          const second = await this.generateJson(
            buildParseTransactionsPrompt(chunk, context, true)
          );
          usage = second;
          const parsedRetry = parseStrictTransactionsJson(second.text, expectedIndices);
          results.push(...parsedRetry);
          logLlmCall({
            provider: this.name,
            operation: 'parseTransactions',
            latencyMs: Date.now() - start,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            totalTokens: usage.totalTokens,
            chunkIndex: chunkIndex + 1,
            chunkCount: chunks.length,
          });
        }
      } catch (err) {
        const reason = `Gemini chunk ${chunkIndex + 1} failed (${(err as Error).message})`;
        anyFallbackReason = reason;
        logLlmCall({
          provider: this.name,
          operation: 'parseTransactions',
          latencyMs: Date.now() - start,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          totalTokens: usage.totalTokens,
          chunkIndex: chunkIndex + 1,
          chunkCount: chunks.length,
          fallbackReason: reason,
        });
        const chunkFallback = await this.deterministic.parseTransactions(chunk, context);
        results.push(...chunkFallback.items);
      }
    }

    return {
      items: results,
      providerUsed: anyFallbackReason ? 'deterministic' : this.name,
      ...(anyFallbackReason ? { fallbackReason: anyFallbackReason } : {}),
    };
  }

  async explainUnderwriting(
    metrics: UnderwritingMetricsInput,
    offer: UnderwritingOfferInput,
    language: string
  ): Promise<ExplainUnderwritingResult> {
    const start = Date.now();
    if (!this.getClient()) {
      const reason = 'GEMINI_API_KEY not configured';
      logLlmCall({
        provider: this.name,
        operation: 'explainUnderwriting',
        latencyMs: 0,
        fallbackReason: reason,
      });
      const fallback = await this.deterministic.explainUnderwriting(metrics, offer, language);
      return { ...fallback, fallbackReason: reason };
    }

    let usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } = {};
    try {
      const response = await this.generateJson(buildExplainPrompt(metrics, offer, language));
      usage = response;

      if (!response.text) {
        throw new Error('Empty response from Gemini');
      }

      const parsed = parseStrictExplanationJson(response.text);
      if (!isExpectedLanguageScript(parsed, language)) {
        throw new Error(`Response script mismatch for language "${language}"`);
      }

      logLlmCall({
        provider: this.name,
        operation: 'explainUnderwriting',
        latencyMs: Date.now() - start,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      });

      return {
        data: parsed,
        engine: 'adaptive-vernacular-service',
        providerUsed: this.name,
      };
    } catch (err) {
      const reason = `Gemini explain fallback (${(err as Error).message})`;
      logLlmCall({
        provider: this.name,
        operation: 'explainUnderwriting',
        latencyMs: Date.now() - start,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        fallbackReason: reason,
      });
      const fallback = await this.deterministic.explainUnderwriting(metrics, offer, language);
      return { ...fallback, fallbackReason: reason };
    }
  }
}
