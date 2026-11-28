# Prior Work & Hackathon Modernization Disclosure

## Disclosure of Prior Work

UdhaarAI began as an earlier personal prototype created on **2026-09-06** (`4f173f8`, `d915027`) to explore cashflow-based micro-credit underwriting and Auto-Skim UPI repayment UX for small Indian merchants.

All AWS cloud migration, Bedrock/Polly integrations, security hardening, reproducible ML scoring retraining, evaluation tooling, DynamoDB persistence, and deployment automation were engineered on **2026-11-28** (on or after `<HACKATHON_START_DATE>`).

---

## What Existed Before (`2026-09-06` Commits: `4f173f8`, `d915027`)

- **Frontend SPA (`src/`):** React 19 + TypeScript + Vite + Tailwind CSS UI featuring Upload, Cashflow, Offer, and Auto-Skim tabs, synthetic merchant personas (`src/data/mockData.ts`), bundled 6-month CSV (`src/data/sample-transaction-export.csv`), Recharts visualizations, Web Speech API TTS (`speechSynthesis`), and simulated UPI Soundbox audio chimes (`soundboxAudio.ts`).
- **Backend Prototype (`server.ts`, `statementParser.ts`, `supabaseAdmin.ts`):** Express server calling `@google/genai` directly without provider abstraction, PII redaction, or Zod schemas; basic `pdf-parse` + CSV parser; optional Supabase Auth & Postgres tables; and an in-memory `Map` fallback for demo loans.
- **Initial Scorer (`mlScorer.ts`, `ml_weights.json`):** Pre-exported logistic regression weight JSON without an in-repo training script, parity suite, or synthetic-label documentation.

---

## Work Completed On or After `<HACKATHON_START_DATE>` (`2026-11-28`)

Commits retrieved from `git log` on `2026-11-28`, grouped by workstream:

### Audit & Zero-Env Hardening
- `50628d1` — `docs: add repository audit in docs/AUDIT.md` (catalogued Express routes, Gemini call sites, ML weights, TTS, persistence, and risks).
- `1e70c8f` — `fix: production build/start, zero-env demo mode, validation, and dead code cleanup` (fixed bundled `dist/server.cjs` startup, removed unused routes, ensured zero-env startup works end to end).
- `a747f95` — Added `helmet`, env-driven CORS (`ALLOWED_ORIGINS`), per-route `express-rate-limit` (`uploadLimiter`, `llmLimiter`, `speakLimiter`), Zod request schemas, 10 MB in-memory upload guards, safe JSON error handler, and PII-redacted `pino` structured logging.

### Deployment Automation (EC2 + nginx + CloudFront + CloudWatch + IAM)
- `55b376a` — `chore(deploy): add EC2 AL2023 setup, systemd, nginx, IAM policy, and DEPLOY.md` (`deploy/ec2-setup.sh`, `deploy/udhaarai.service`, `deploy/nginx.conf`, `deploy/update.sh`, `deploy/iam-policy.json`, `deploy/etc-udhaarai.env.example`, `DEPLOY.md`).
- `a747f95` — Added `deploy/cloudwatch-agent.json` for `journald` -> CloudWatch Logs (`udhaarai-app`).

### Amazon Bedrock Integration & Provider Abstraction
- `64db4a7` — `feat(llm): add Bedrock/Gemini/Deterministic LLM provider layer with PII redaction and tests` (`server/llm/BedrockProvider.ts` using `@aws-sdk/client-bedrock-runtime` `ConverseCommand`, `GeminiProvider.ts`, `DeterministicProvider.ts`, `redactPii()`, strict JSON/script Zod validation, transient retry, fallback metrics, and 9 unit tests).

### Amazon Polly Vernacular Audio
- `a747f95` — `feat: add Amazon Polly TTS with LRU cache and security/observability middleware` (`POST /api/speak`, `server/tts/pollyVoices.ts`, `PollyTtsService` with SHA-256 LRU cache, `422` graceful fallback to browser `speechSynthesis` for `ta`/`bn`/`mr`, Listen button states in UI, and 4 mocked Polly unit tests).

### Scorer Retraining & Fairness/Parity Verification
- `0747f90` — `feat: add reproducible ML training pipeline, parity/monotonicity tests, and statement eval harness` (`ml/train.py` for 12,000 synthetic Indian retail profiles, `ml_weights.json`, `ml_weights.backup.json`, `ml/parity_fixtures.json`, `ml/mlScorer.test.ts` parity + monotonicity checks, `ml/README.md`).

### Evaluation Harness
- `0747f90` — Created `eval/labelled_statements.csv` (`EXAMPLE_*` starter rows), `eval/run_eval.ts` (`npm run eval`), `eval/results.json`, and `eval/RESULTS.md`.
- `50795ac` — Exposed `/api/eval-results` and added the Cashflow Evaluation card.

### AWS Migration (Frontend Alignment & DynamoDB Persistence)
- `50795ac` — `feat(ui): update architecture modal, timeouts/retry UX, mobile polish, demo CSVs, and eval card` (updated `ArchitectureModal.tsx`, added `AbortController` timeouts/retry UI, 3 synthetic Hinglish demo CSVs, mobile 360px polish, synthetic banners).
- `5925940` — `feat(db): add DynamoDB single-table store behind DataStoreRepository` (`server/db/` interface with `InMemoryRepository`, `SupabaseRepository`, `DynamoRepository` single table `udhaarai-data`, anonymous `udhaarai_sid` cookie + 7-day TTL, scoped IAM policy, `deploy/create-dynamodb-table.sh`, `docs/DYNAMODB.md`, and mocked DynamoDB unit tests).
