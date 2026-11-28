import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
} from '@aws-sdk/client-bedrock-runtime';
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

export interface BedrockClientLike {
  send(
    command: ConverseCommand,
    options?: { abortSignal?: AbortSignal }
  ): Promise<ConverseCommandOutput>;
}

export interface BedrockProviderOptions {
  client?: BedrockClientLike;
  region?: string;
  modelId?: string;
  timeoutMs?: number;
  chunkSize?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_CHUNK_SIZE = 30;

function isTransientBedrockError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    name?: string;
    code?: string;
    message?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const status = e.$metadata?.httpStatusCode;
  const name = e.name || e.code || '';
  const msg = (e.message || '').toLowerCase();

  return (
    status === 429 ||
    name === 'ThrottlingException' ||
    name === 'TooManyRequestsException' ||
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    name === 'ETIMEDOUT' ||
    msg.includes('throttl') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
}

function extractConverseText(response: ConverseCommandOutput): string {
  const parts = response.output?.message?.content || [];
  return parts
    .map((block) => ('text' in block && typeof block.text === 'string' ? block.text : ''))
    .join('')
    .trim();
}

export class BedrockProvider implements LlmProvider {
  readonly name = 'bedrock' as const;
  private readonly deterministic = new DeterministicProvider();
  private readonly clientOverride?: BedrockClientLike;
  private readonly region?: string;
  private readonly modelId?: string;
  private readonly timeoutMs: number;
  private readonly chunkSize: number;
  private cachedClient?: BedrockClientLike;

  constructor(options: BedrockProviderOptions = {}) {
    this.clientOverride = options.client;
    this.region = options.region ?? process.env.AWS_REGION?.trim();
    this.modelId = options.modelId ?? process.env.BEDROCK_MODEL_ID?.trim();
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  }

  private getClient(): BedrockClientLike | null {
    if (this.clientOverride) return this.clientOverride;
    if (!this.region || !this.modelId) return null;
    if (!this.cachedClient) {
      // Credentials come strictly from the default AWS provider chain (IAM role on EC2, profile locally)
      this.cachedClient = new BedrockRuntimeClient({ region: this.region });
    }
    return this.cachedClient;
  }

  private async converseOnce(prompt: string): Promise<{
    text: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  }> {
    const client = this.getClient();
    if (!client || !this.modelId) {
      throw new Error('Bedrock configuration missing (AWS_REGION or BEDROCK_MODEL_ID unset).');
    }

    const input: ConverseCommandInput = {
      modelId: this.modelId,
      messages: [
        {
          role: 'user',
          content: [{ text: prompt }],
        },
      ],
      inferenceConfig: {
        temperature: 0.1,
        maxTokens: 1024,
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await client.send(new ConverseCommand(input), {
        abortSignal: controller.signal,
      });
      return {
        text: extractConverseText(response),
        inputTokens: response.usage?.inputTokens,
        outputTokens: response.usage?.outputTokens,
        totalTokens: response.usage?.totalTokens,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private async converseWithTransientRetry(prompt: string) {
    try {
      return await this.converseOnce(prompt);
    } catch (err) {
      if (isTransientBedrockError(err)) {
        return await this.converseOnce(prompt);
      }
      throw err;
    }
  }

  async parseTransactions(
    rawMemos: MemoInput[],
    context?: ParseContext
  ): Promise<ParseTransactionsResult> {
    if (rawMemos.length === 0) {
      return { items: [], providerUsed: this.name };
    }

    const client = this.getClient();
    if (!client || !this.modelId) {
      const reason = 'Bedrock not configured (missing AWS_REGION or BEDROCK_MODEL_ID)';
      logLlmCall({
        provider: this.name,
        operation: 'parseTransactions',
        latencyMs: 0,
        fallbackReason: reason,
      });
      const fallback = await this.deterministic.parseTransactions(rawMemos, context);
      return { ...fallback, fallbackReason: reason };
    }

    const chunks = chunkArray(rawMemos, this.chunkSize);
    const results: ParsedMemoClassification[] = [];
    let anyFallbackReason: string | undefined;

    for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
      const chunk = chunks[chunkIndex];
      const expectedIndices = chunk.map((m) => m.index);
      const start = Date.now();
      let usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } = {};

      try {
        const prompt = buildParseTransactionsPrompt(chunk, context, false);
        const first = await this.converseWithTransientRetry(prompt);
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
          // Malformed JSON or schema mismatch: retry once with a stricter instruction
          const strictPrompt = buildParseTransactionsPrompt(chunk, context, true);
          const second = await this.converseWithTransientRetry(strictPrompt);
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
        const reason = `Bedrock chunk ${chunkIndex + 1} failed (${(err as Error).name || 'Error'}: ${(err as Error).message})`;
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
    const client = this.getClient();
    if (!client || !this.modelId) {
      const reason = 'Bedrock not configured (missing AWS_REGION or BEDROCK_MODEL_ID)';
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
      const prompt = buildExplainPrompt(metrics, offer, language);
      const response = await this.converseWithTransientRetry(prompt);
      usage = response;

      if (!response.text) {
        throw new Error('Empty response from Bedrock');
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
        engine: 'bedrock-converse-vernacular',
        providerUsed: this.name,
      };
    } catch (err) {
      const reason = `Bedrock explain fallback (${(err as Error).name || 'Error'}: ${(err as Error).message})`;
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
