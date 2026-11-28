import { LlmProviderName } from './types';

export interface LlmLogEntry {
  provider: LlmProviderName;
  operation: 'parseTransactions' | 'explainUnderwriting';
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  fallbackReason?: string;
  chunkIndex?: number;
  chunkCount?: number;
}

/**
 * Emits structured telemetry without ever logging memo bodies or model outputs.
 */
export function logLlmCall(entry: LlmLogEntry): void {
  const payload = {
    event: 'llm_call',
    provider: entry.provider,
    operation: entry.operation,
    latencyMs: entry.latencyMs,
    ...(entry.inputTokens !== undefined ? { inputTokens: entry.inputTokens } : {}),
    ...(entry.outputTokens !== undefined ? { outputTokens: entry.outputTokens } : {}),
    ...(entry.totalTokens !== undefined ? { totalTokens: entry.totalTokens } : {}),
    ...(entry.chunkIndex !== undefined ? { chunkIndex: entry.chunkIndex } : {}),
    ...(entry.chunkCount !== undefined ? { chunkCount: entry.chunkCount } : {}),
    ...(entry.fallbackReason ? { fallbackReason: entry.fallbackReason } : {}),
  };

  if (entry.fallbackReason) {
    console.warn(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}
