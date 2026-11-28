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
  UnderwritingMetricsInput,
  UnderwritingOfferInput,
} from './types';

const CANDIDATE_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash'] as const;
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
