import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { parseRawStatement } from '../statementParser';
import {
  BedrockProvider,
  DeterministicProvider,
  GeminiProvider,
  type LlmProvider,
} from '../server/llm';

dotenv.config();

interface LabelledRow {
  id: string;
  raw_memo: string;
  amount: number;
  direction: 'credit' | 'debit';
  category: string;
  counterparty_type: string;
}

interface RowDiff {
  id: string;
  field: string;
  expected: string;
  predicted: string;
  raw_memo: string;
}

interface ProviderEvalSummary {
  provider: string;
  modelId: string;
  evaluatedRows: number;
  directionAccuracy: number | null;
  amountAccuracy: number | null;
  categoryAccuracy: number | null;
  counterpartyTypeAccuracy: number | null;
  jsonValidityRate: number | null;
  fallbackRate: number | null;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
  diffs: RowDiff[];
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function loadLabelledRows(csvPath: string): {
  evalRows: LabelledRow[];
  excludedExamples: number;
} {
  const raw = fs.readFileSync(csvPath, 'utf-8');
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { evalRows: [], excludedExamples: 0 };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const evalRows: LabelledRow[] = [];
  let excludedExamples = 0;

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const id = cells[idx('id')] || `ROW_${i}`;
    if (id.startsWith('EXAMPLE_')) {
      excludedExamples++;
      continue;
    }

    const dirRaw = (cells[idx('direction')] || '').toLowerCase();
    const direction = dirRaw === 'debit' ? 'debit' : 'credit';
    const amount = Number(cells[idx('amount')] || '0');

    evalRows.push({
      id,
      raw_memo: cells[idx('raw_memo')] || '',
      amount: Number.isFinite(amount) ? amount : 0,
      direction,
      category: (cells[idx('category')] || '').trim(),
      counterparty_type: (cells[idx('counterparty_type')] || '').trim().toLowerCase(),
    });
  }

  return { evalRows, excludedExamples };
}

function inferCounterpartyType(category: string, counterparty: string): string {
  const c = counterparty.toLowerCase();
  if (category === 'RENT' || c.includes('landlord')) return 'rent';
  if (category === 'UTILITY_EXPENSE' || c.includes('utility')) return 'utility';
  if (category === 'PERSONAL_TRANSFER') return 'self';
  if (category === 'SUPPLIER_OUTFLOW') return 'supplier';
  if (category === 'CUSTOMER_QR_INFLOW') return 'customer';
  return 'unknown';
}

function percentile(sortedValues: number[], p: number): number | null {
  if (sortedValues.length === 0) return null;
  const pos = Math.ceil((p / 100) * sortedValues.length) - 1;
  const clamped = Math.min(sortedValues.length - 1, Math.max(0, pos));
  return Math.round(sortedValues[clamped] * 100) / 100;
}

function roundPct(hits: number, total: number): number | null {
  if (total === 0) return null;
  return Math.round((hits / total) * 1000) / 10;
}

function getGitCommitHash(): string {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function evaluateProvider(
  provider: LlmProvider,
  modelId: string,
  rows: LabelledRow[]
): Promise<ProviderEvalSummary> {
  if (rows.length === 0) {
    return {
      provider: provider.name,
      modelId,
      evaluatedRows: 0,
      directionAccuracy: null,
      amountAccuracy: null,
      categoryAccuracy: null,
      counterpartyTypeAccuracy: null,
      jsonValidityRate: null,
      fallbackRate: null,
      latencyP50Ms: null,
      latencyP95Ms: null,
      diffs: [],
    };
  }

  let directionHits = 0;
  let amountHits = 0;
  let categoryHits = 0;
  let counterpartyTypeHits = 0;
  let validJsonCount = 0;
  let fallbackCount = 0;
  const latencies: number[] = [];
  const diffs: RowDiff[] = [];

  for (const row of rows) {
    const dirUpper = row.direction.toUpperCase() as 'CREDIT' | 'DEBIT';
    const csvLine = `2026-01-15,${dirUpper},${row.amount},${row.raw_memo}`;
    const parsedFromCsv = parseRawStatement(csvLine);
    const parsedDirection = parsedFromCsv[0]?.direction.toLowerCase() ?? 'missing';
    const parsedAmount = parsedFromCsv[0]?.amount ?? NaN;

    if (parsedDirection === row.direction) {
      directionHits++;
    } else {
      diffs.push({
        id: row.id,
        field: 'direction',
        expected: row.direction,
        predicted: parsedDirection,
        raw_memo: row.raw_memo,
      });
    }

    if (Number.isFinite(parsedAmount) && Math.abs(parsedAmount - row.amount) < 0.01) {
      amountHits++;
    } else {
      diffs.push({
        id: row.id,
        field: 'amount',
        expected: String(row.amount),
        predicted: String(parsedAmount),
        raw_memo: row.raw_memo,
      });
    }

    const startNs = process.hrtime.bigint();
    const res = await provider.parseTransactions([
      {
        index: 0,
        direction: dirUpper,
        amount: row.amount,
        memo: row.raw_memo,
      },
    ]);
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    latencies.push(elapsedMs);

    const fellBack = Boolean(res.fallbackReason) || res.providerUsed !== provider.name;
    if (fellBack) {
      fallbackCount++;
    } else {
      validJsonCount++;
    }

    const pred = res.items[0];
    const predCategory = pred?.category ?? 'MISSING';
    const predCounterpartyType = pred
      ? inferCounterpartyType(pred.category, pred.counterparty)
      : 'missing';

    if (predCategory === row.category) {
      categoryHits++;
    } else {
      diffs.push({
        id: row.id,
        field: 'category',
        expected: row.category,
        predicted: predCategory,
        raw_memo: row.raw_memo,
      });
    }

    if (predCounterpartyType === row.counterparty_type) {
      counterpartyTypeHits++;
    } else {
      diffs.push({
        id: row.id,
        field: 'counterparty_type',
        expected: row.counterparty_type,
        predicted: predCounterpartyType,
        raw_memo: row.raw_memo,
      });
    }
  }

  const sortedLat = [...latencies].sort((a, b) => a - b);
  return {
    provider: provider.name,
    modelId,
    evaluatedRows: rows.length,
    directionAccuracy: roundPct(directionHits, rows.length),
    amountAccuracy: roundPct(amountHits, rows.length),
    categoryAccuracy: roundPct(categoryHits, rows.length),
    counterpartyTypeAccuracy: roundPct(counterpartyTypeHits, rows.length),
    jsonValidityRate: roundPct(validJsonCount, rows.length),
    fallbackRate: roundPct(fallbackCount, rows.length),
    latencyP50Ms: percentile(sortedLat, 50),
    latencyP95Ms: percentile(sortedLat, 95),
    diffs,
  };
}

function fmtPct(v: number | null): string {
  return v === null ? 'N/A' : `${v.toFixed(1)}%`;
}

function fmtMs(v: number | null): string {
  return v === null ? 'N/A' : `${v.toFixed(2)}ms`;
}

async function main() {
  const csvPath = path.resolve(process.cwd(), 'eval', 'labelled_statements.csv');
  const resultsJsonPath = path.resolve(process.cwd(), 'eval', 'results.json');
  const resultsMdPath = path.resolve(process.cwd(), 'eval', 'RESULTS.md');

  const { evalRows, excludedExamples } = loadLabelledRows(csvPath);
  const runDate = new Date().toISOString();
  const commitHash = getGitCommitHash();
  const lowSampleWarning =
    evalRows.length < 30
      ? `WARNING: Only ${evalRows.length} labelled row(s) found (minimum 30 recommended). Evaluation metrics are not statistically meaningful.`
      : null;

  if (lowSampleWarning) {
    console.warn(`\n⚠️  ${lowSampleWarning}\n`);
  }

  const providers: Array<{ provider: LlmProvider; modelId: string }> = [
    { provider: new DeterministicProvider(), modelId: 'rules-engine' },
  ];

  if (process.env.AWS_REGION?.trim() && process.env.BEDROCK_MODEL_ID?.trim()) {
    providers.push({
      provider: new BedrockProvider(),
      modelId: process.env.BEDROCK_MODEL_ID.trim(),
    });
  }

  if (process.env.GEMINI_API_KEY?.trim()) {
    providers.push({
      provider: new GeminiProvider(),
      modelId: 'gemini-2.0-flash / gemini-1.5-flash',
    });
  }

  const summaries: ProviderEvalSummary[] = [];
  for (const entry of providers) {
    summaries.push(await evaluateProvider(entry.provider, entry.modelId, evalRows));
  }

  console.log(
    `Statement Parsing Eval | date=${runDate} | commit=${commitHash} | evaluated=${evalRows.length} | excluded_examples=${excludedExamples}`
  );
  console.table(
    summaries.map((s) => ({
      provider: s.provider,
      modelId: s.modelId,
      rows: s.evaluatedRows,
      dirAcc: fmtPct(s.directionAccuracy),
      amtAcc: fmtPct(s.amountAccuracy),
      catAcc: fmtPct(s.categoryAccuracy),
      cpTypeAcc: fmtPct(s.counterpartyTypeAccuracy),
      jsonValid: fmtPct(s.jsonValidityRate),
      fallback: fmtPct(s.fallbackRate),
      p50: fmtMs(s.latencyP50Ms),
      p95: fmtMs(s.latencyP95Ms),
    }))
  );

  for (const s of summaries) {
    if (s.diffs.length > 0) {
      console.log(`\nPer-row diffs for provider "${s.provider}":`);
      for (const d of s.diffs) {
        console.log(
          `  [${d.id}] ${d.field}: expected="${d.expected}" predicted="${d.predicted}" | memo="${d.raw_memo}"`
        );
      }
    }
  }

  const reportPayload = {
    date: runDate,
    commitHash,
    evaluatedRows: evalRows.length,
    excludedExampleRows: excludedExamples,
    warning: lowSampleWarning,
    providers: summaries,
  };
  fs.writeFileSync(resultsJsonPath, JSON.stringify(reportPayload, null, 2) + '\n', 'utf-8');

  const mdLines: string[] = [
    '# Statement Parsing Evaluation Results',
    '',
    `- **Date:** ${runDate}`,
    `- **Commit:** \`${commitHash}\``,
    `- **Evaluated Rows:** ${evalRows.length} (excluded \`EXAMPLE_*\` rows: ${excludedExamples})`,
    '',
  ];

  if (lowSampleWarning) {
    mdLines.push(`> **Warning:** ${lowSampleWarning}`, '');
  }

  mdLines.push(
    '| Provider | Model ID | Rows | Direction Acc | Amount Acc | Category Acc | Counterparty-Type Acc | JSON Validity | Fallback Rate | Latency p50 | Latency p95 |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|'
  );

  for (const s of summaries) {
    mdLines.push(
      `| ${s.provider} | \`${s.modelId}\` | ${s.evaluatedRows} | ${fmtPct(s.directionAccuracy)} | ${fmtPct(s.amountAccuracy)} | ${fmtPct(s.categoryAccuracy)} | ${fmtPct(s.counterpartyTypeAccuracy)} | ${fmtPct(s.jsonValidityRate)} | ${fmtPct(s.fallbackRate)} | ${fmtMs(s.latencyP50Ms)} | ${fmtMs(s.latencyP95Ms)} |`
    );
  }

  mdLines.push('', '## Per-Row Mismatches', '');
  const anyDiffs = summaries.some((s) => s.diffs.length > 0);
  if (!anyDiffs) {
    mdLines.push('No mismatches recorded (or 0 evaluated rows).');
  } else {
    for (const s of summaries) {
      if (s.diffs.length === 0) continue;
      mdLines.push(`### ${s.provider}`, '');
      for (const d of s.diffs) {
        mdLines.push(
          `- \`${d.id}\` (${d.field}): expected \`${d.expected}\`, predicted \`${d.predicted}\` — \`${d.raw_memo}\``
        );
      }
      mdLines.push('');
    }
  }

  fs.writeFileSync(resultsMdPath, mdLines.join('\n') + '\n', 'utf-8');
  console.log(`\nWrote ${resultsMdPath} and ${resultsJsonPath}`);
}

main().catch((err) => {
  console.error('Eval failed:', err);
  process.exit(1);
});
