import { BedrockProvider } from './BedrockProvider';
import { DeterministicProvider } from './DeterministicProvider';
import { GeminiProvider } from './GeminiProvider';
import { LlmProvider, LlmProviderName } from './types';

export function resolveProviderName(rawProvider = process.env.LLM_PROVIDER): LlmProviderName {
  const normalized = rawProvider?.trim().toLowerCase();
  if (!normalized || normalized === 'deterministic') return 'deterministic';
  if (normalized === 'bedrock') return 'bedrock';
  if (normalized === 'gemini') return 'gemini';
  console.warn(`Unknown LLM_PROVIDER "${rawProvider}"; defaulting to deterministic.`);
  return 'deterministic';
}

export function createLlmProvider(rawProvider = process.env.LLM_PROVIDER): LlmProvider {
  const providerName = resolveProviderName(rawProvider);
  if (providerName === 'bedrock') return new BedrockProvider();
  if (providerName === 'gemini') return new GeminiProvider();
  return new DeterministicProvider();
}

export function getLlmHealthInfo() {
  const activeProvider = resolveProviderName();
  const bedrockConfigured = Boolean(
    process.env.AWS_REGION?.trim() && process.env.BEDROCK_MODEL_ID?.trim()
  );
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

  return {
    activeProvider,
    bedrockConfigured,
    geminiConfigured,
  };
}
