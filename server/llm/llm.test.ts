import assert from 'node:assert/strict';
import test from 'node:test';
import type { ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import {
  BedrockProvider,
  createLlmProvider,
  redactPii,
  resolveProviderName,
  type BedrockClientLike,
} from './index';

function mockConverseOutput(
  text: string,
  usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 }
): ConverseCommandOutput {
  return {
    $metadata: { httpStatusCode: 200 },
    stopReason: 'end_turn',
    metrics: { latencyMs: 1 },
    usage,
    output: {
      message: {
        role: 'assistant',
        content: [{ text }],
      },
    },
  };
}

test('redactPii removes UPI IDs, account numbers, and phone numbers while preserving amounts and dates', () => {
  const input =
    '2026-01-05 UPI/COLLECT/Rahul Sharma/rahul98@okaxis A/C No: 123456789012 ph +91 9876543210 amt 449.61 ref 98765432101234';
  const out = redactPii(input);

  assert.equal(out.includes('rahul98@okaxis'), false);
  assert.equal(out.includes('123456789012'), false);
  assert.equal(out.includes('9876543210'), false);
  assert.equal(out.includes('98765432101234'), false);
  assert.match(out, /\[REDACTED_VPA\]/);
  assert.match(out, /\[REDACTED_ACCOUNT\]/);
  assert.match(out, /\[REDACTED_PHONE\]/);
  assert.match(out, /Rahul Sharma/);
  assert.match(out, /2026-01-05/);
  assert.match(out, /449\.61/);
});

test('factory defaults to deterministic when LLM_PROVIDER is unset and selects configured providers', () => {
  assert.equal(resolveProviderName(undefined), 'deterministic');
  assert.equal(resolveProviderName(''), 'deterministic');
  assert.equal(resolveProviderName('unknown-value'), 'deterministic');
  assert.equal(resolveProviderName('bedrock'), 'bedrock');
  assert.equal(resolveProviderName('gemini'), 'gemini');

  assert.equal(createLlmProvider(undefined).name, 'deterministic');
  assert.equal(createLlmProvider('bedrock').name, 'bedrock');
  assert.equal(createLlmProvider('gemini').name, 'gemini');
});

test('BedrockProvider with no AWS config/credentials falls back cleanly without crashing', async () => {
  const provider = new BedrockProvider({ region: '', modelId: '' });
  const parseRes = await provider.parseTransactions([
    { index: 0, direction: 'CREDIT', amount: 250, memo: 'UPI/COLLECT/Deepa/QR/deepa@ybl' },
  ]);
  assert.equal(parseRes.providerUsed, 'deterministic');
  assert.equal(parseRes.items.length, 1);
  assert.equal(parseRes.items[0].category, 'CUSTOMER_QR_INFLOW');
  assert.ok(parseRes.fallbackReason);

  const explainRes = await provider.explainUnderwriting(
    {
      avgMonthlyIncome: 90000,
      avgMonthlyExpenses: 50000,
      volatilityScore: '12%',
      topCustomerConcentration: '8%',
    },
    { eligibleAmount: 160000, interestRate: '1.15%', skimRate: '6%' },
    'Hindi'
  );
  assert.equal(explainRes.providerUsed, 'deterministic');
  assert.equal(explainRes.engine, 'rules-engine-vernacular');
  assert.ok(explainRes.fallbackReason);
});

test('BedrockProvider parseTransactions handles valid JSON across chunks and redacts PII in prompts', async () => {
  const seenPrompts: string[] = [];
  const mockClient: BedrockClientLike = {
    async send(command) {
      const promptText = command.input.messages?.[0]?.content?.[0]?.text || '';
      seenPrompts.push(promptText);
      const match = promptText.match(/Transactions to classify:\n([\s\S]+)\n\nReturn ONLY/);
      const chunk = JSON.parse(match![1]) as Array<{ index: number }>;
      return mockConverseOutput(
        JSON.stringify({
          transactions: chunk.map((m) => ({
            index: m.index,
            counterparty: `Party ${m.index}`,
            category: m.index === 1 ? 'RENT' : 'CUSTOMER_QR_INFLOW',
          })),
        }),
        { inputTokens: 100, outputTokens: 50, totalTokens: 150 }
      );
    },
  };

  const provider = new BedrockProvider({
    client: mockClient,
    region: 'us-east-1',
    modelId: 'test-model',
    chunkSize: 2,
  });

  const result = await provider.parseTransactions([
    { index: 0, direction: 'CREDIT', amount: 450, memo: 'UPI/rahul@okaxis/+91 9876543210' },
    { index: 1, direction: 'DEBIT', amount: 12000, memo: 'RENT A/C 123456789012' },
    { index: 2, direction: 'CREDIT', amount: 300, memo: 'QR SALE deepa@ybl' },
  ]);

  assert.equal(result.providerUsed, 'bedrock');
  assert.equal(seenPrompts.length, 2); // 3 items split into chunks of 2 and 1
  assert.equal(result.items.length, 3);
  assert.equal(result.items[1].category, 'RENT');

  for (const prompt of seenPrompts) {
    assert.equal(prompt.includes('rahul@okaxis'), false);
    assert.equal(prompt.includes('9876543210'), false);
    assert.equal(prompt.includes('123456789012'), false);
    assert.equal(prompt.includes('deepa@ybl'), false);
  }
});

test('BedrockProvider retries once on malformed JSON then succeeds, and falls back after second malformed JSON', async () => {
  let calls = 0;
  const retrySuccessClient: BedrockClientLike = {
    async send() {
      calls++;
      if (calls === 1) {
        return mockConverseOutput('not valid json {');
      }
      return mockConverseOutput(
        JSON.stringify({
          transactions: [
            { index: 0, counterparty: 'Anand', category: 'CUSTOMER_QR_INFLOW' },
          ],
        })
      );
    },
  };

  const providerRetryOk = new BedrockProvider({
    client: retrySuccessClient,
    region: 'us-east-1',
    modelId: 'test-model',
  });
  const okRes = await providerRetryOk.parseTransactions([
    { index: 0, direction: 'CREDIT', amount: 100, memo: 'UPI/Anand' },
  ]);
  assert.equal(calls, 2);
  assert.equal(okRes.providerUsed, 'bedrock');
  assert.equal(okRes.items[0].counterparty, 'Anand');

  let badCalls = 0;
  const alwaysMalformedClient: BedrockClientLike = {
    async send() {
      badCalls++;
      return mockConverseOutput('still broken json');
    },
  };

  const providerFallback = new BedrockProvider({
    client: alwaysMalformedClient,
    region: 'us-east-1',
    modelId: 'test-model',
  });
  const fbRes = await providerFallback.parseTransactions([
    { index: 0, direction: 'DEBIT', amount: 12000, memo: 'SHOP RENT LANDLORD' },
  ]);
  assert.equal(badCalls, 2); // initial + 1 strict retry, then fallback
  assert.equal(fbRes.providerUsed, 'deterministic');
  assert.equal(fbRes.items[0].category, 'RENT');
  assert.ok(fbRes.fallbackReason);
});

test('BedrockProvider retries at most once on throttling and falls back cleanly when throttling persists', async () => {
  let throttleCalls = 0;
  const recoverAfterThrottleClient: BedrockClientLike = {
    async send() {
      throttleCalls++;
      if (throttleCalls === 1) {
        const err = new Error('Rate exceeded') as Error & { name: string };
        err.name = 'ThrottlingException';
        throw err;
      }
      return mockConverseOutput(
        JSON.stringify({
          summary: 'आपकी मासिक आय ₹90,000 है।',
          keyHighlights: ['नियमित बिक्री', 'कम जोखिम', '6% ऑटो-स्किम'],
          audioTranscript: 'आपका ₹1,50,000 लोन स्वीकृत है।',
        }),
        { inputTokens: 80, outputTokens: 40, totalTokens: 120 }
      );
    },
  };

  const provider = new BedrockProvider({
    client: recoverAfterThrottleClient,
    region: 'us-east-1',
    modelId: 'test-model',
  });
  const res = await provider.explainUnderwriting(
    {
      avgMonthlyIncome: 90000,
      avgMonthlyExpenses: 50000,
      volatilityScore: '10%',
      topCustomerConcentration: '5%',
    },
    { eligibleAmount: 150000, interestRate: '1.15%', skimRate: '6%' },
    'Hindi'
  );
  assert.equal(throttleCalls, 2);
  assert.equal(res.providerUsed, 'bedrock');
  assert.equal(res.engine, 'bedrock-converse-vernacular');

  let alwaysThrottleCalls = 0;
  const alwaysThrottleClient: BedrockClientLike = {
    async send() {
      alwaysThrottleCalls++;
      const err = new Error('Throttled') as Error & { name: string };
      err.name = 'ThrottlingException';
      throw err;
    },
  };
  const fallbackProvider = new BedrockProvider({
    client: alwaysThrottleClient,
    region: 'us-east-1',
    modelId: 'test-model',
  });
  const fbRes = await fallbackProvider.explainUnderwriting(
    {
      avgMonthlyIncome: 90000,
      avgMonthlyExpenses: 50000,
      volatilityScore: '10%',
      topCustomerConcentration: '5%',
    },
    { eligibleAmount: 150000, interestRate: '1.15%', skimRate: '6%' },
    'Hindi'
  );
  assert.equal(alwaysThrottleCalls, 2); // max 1 retry
  assert.equal(fbRes.providerUsed, 'deterministic');
  assert.ok(fbRes.fallbackReason);
});

test('BedrockProvider retries at most once on timeout and falls back cleanly', async () => {
  let timeoutCalls = 0;
  const slowClient: BedrockClientLike = {
    send(_command, options) {
      timeoutCalls++;
      return new Promise((_resolve, reject) => {
        options?.abortSignal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted') as Error & { name: string };
          err.name = 'AbortError';
          reject(err);
        });
      });
    },
  };

  const provider = new BedrockProvider({
    client: slowClient,
    region: 'us-east-1',
    modelId: 'test-model',
    timeoutMs: 30,
  });

  const res = await provider.parseTransactions([
    { index: 0, direction: 'CREDIT', amount: 200, memo: 'UPI/COLLECT/Test/QR' },
  ]);

  assert.equal(timeoutCalls, 2); // initial + 1 retry
  assert.equal(res.providerUsed, 'deterministic');
  assert.match(res.fallbackReason || '', /AbortError|aborted/i);
});

test('BedrockProvider explainUnderwriting falls back when model replies in wrong script', async () => {
  const wrongScriptClient: BedrockClientLike = {
    async send() {
      return mockConverseOutput(
        JSON.stringify({
          summary: 'This is English instead of Hindi.',
          keyHighlights: ['Point 1', 'Point 2', 'Point 3'],
          audioTranscript: 'Approved for 150000.',
        })
      );
    },
  };

  const provider = new BedrockProvider({
    client: wrongScriptClient,
    region: 'us-east-1',
    modelId: 'test-model',
  });

  const res = await provider.explainUnderwriting(
    {
      avgMonthlyIncome: 90000,
      avgMonthlyExpenses: 50000,
      volatilityScore: '10%',
      topCustomerConcentration: '5%',
    },
    { eligibleAmount: 150000, interestRate: '1.15%', skimRate: '6%' },
    'Hindi'
  );

  assert.equal(res.providerUsed, 'deterministic');
  assert.match(res.fallbackReason || '', /script mismatch/i);
});
