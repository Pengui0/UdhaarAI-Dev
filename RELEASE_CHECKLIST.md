# UdhaarAI Pre-Submission Release Checklist

Updated after fixing Item 8 discrepancies, UI compliance/lender wording, scoring consistency, reverse-proxy `trust proxy = 2`, `.gitattributes` LF rules, and `supabaseAdmin.ts` debug logging. Every status mark reflects observed local output; live AWS deployments stay marked **NOT VERIFIED**.

| # | Check | Status | Summary |
|---|---|---|---|
| 1 | Zero-env build, tests & demo startup | **PASS** | `npm ci` (verified in fresh clone at `2fe2a98`), plus post-fix `npm run lint`, `npm test` (`17/17`), `npm run build`, and `node dist/server.cjs` with empty env vars all passed. *(Interactive desktop/mobile browser walkthrough and EC2 runtime remain NOT VERIFIED locally.)* |
| 2 | Evaluation harness (`npm run eval`) | **PASS** *(0 labelled rows)* | Exited `0` and wrote `eval/results.json` + `eval/RESULTS.md` (`evaluated=0`, `excluded_examples=5`, `deterministic` metrics `N/A` pending manual labels). |
| 3 | API route verification (valid, invalid & forged proxy headers) | **PASS** *(local mode)* | All Express routes verified on `memory` + `deterministic`; `/api/parse-statement`, `/api/underwrite`, and `/api/loan/disburse` now return matching ML score (`527`, `ml-logistic-regression`). Forged `X-Forwarded-For` test proved `trust proxy = 2` resolves client IP (`203.0.113.50`) with zero `express-rate-limit` warnings. Live AWS Bedrock/Polly/DynamoDB/Supabase paths are **NOT VERIFIED** locally. |
| 4 | Secrets scan (working tree + git history + `.env` ignore) | **PASS** | Zero AWS/Gemini/JWT secret patterns in tracked files or git history; `.env*` ignored by `.gitignore`; `.env.example` & `deploy/etc-udhaarai.env.example` hold empty secret values. |
| 5 | Statement/memo redaction & clean logs | **PASS** | Server logs emitted during canary CSV (`CANARY_SECRET_MEMO_99881`, `canary99@okaxis`, `9876543210`) and `/api/speak` contained zero raw memo/PII leakage; `supabaseAdmin.ts` debug logs moved to `appLogger.debug` (`NO SUPABASE/GETMERCHANT DEBUG NOISE: true`). |
| 6 | README & deploy script hygiene | **PASS** *(local)* / **NOT VERIFIED** *(AWS)* | `.gitattributes` enforces `eol=lf` on `*.sh`, `*.service`, `*.conf`; all 8 files in `deploy/` verified `hasCRLF=false`. Live EC2/nginx/CloudFront runtime is **NOT VERIFIED** here. |
| 7 | `TODO` / `FIXME` / `console.log` / dead code inventory | **PASS** | Zero `TODO`/`FIXME` comments; zero unredacted `console.log` calls in `supabaseAdmin.ts`; unused repo methods `getMerchant`/`upsertMerchant` noted below. |
| 8 | Documentation vs. code discrepancies | **PASS** | Fixed `DEPLOY.md`, `docs/AUDIT.md` baseline notice, `mlScorer.ts` comment, UI compliance/placeholder lender wording in `src/` & `schemas.ts`, and scoring engine alignment across endpoints. |
| 9 | Open demo risks ranked | **DOCUMENTED** | Updated risk table in Section 9 below. |

---

## 1. Fresh Clone Build, Lint, Test & Zero-Env Startup — **PASS**

- **Fresh clone verification (`git clone` -> `%TEMP%\udhaarai-verify-clone` at `2fe2a98`):**
  - `npm ci` -> exit `0` (`added 318 packages, and audited 319 packages in 43s`)
  - `npm run start` with empty env -> `200 OK` across `/`, `/api/health`, `/api/parse-statement`, `/api/parse-pdf-statement`, `/api/underwrite`, `/api/explain`, `/api/loan/disburse`, `/api/repayment/skim`, `/api/stream/random-tx`.
- **Post-fix local verification (after all fixes on working tree):**
  - `npm run lint` (`tsc --noEmit`) -> exit `0`
  - `npm test` (`tsx --test server/llm/*.test.ts server/tts/*.test.ts server/db/*.test.ts ml/*.test.ts`) -> exit `0`:
    ```text
    ℹ tests 17
    ℹ pass 17
    ℹ fail 0
    ℹ skipped 0
    ```
  - `npm run build` (`vite build && esbuild server.ts ...`) -> exit `0` (`dist/index.html 1.43 kB`, `dist/server.cjs 115.6kb`)
- **Not Verified:** Visual walkthrough in a real mobile/desktop browser UI against EC2/CloudFront.

---

## 2. Evaluation Harness (`npm run eval`) — **PASS** *(pending human labels)*

- **Command:** `npm run eval`
- **Output:**
  ```text
  Statement Parsing Eval | date=2026-11-28T16:51:24.470Z | commit=8a9e130 | evaluated=0 | excluded_examples=5
  provider='deterministic', modelId='rules-engine', rows=0, dirAcc='N/A', amtAcc='N/A', catAcc='N/A', cpTypeAcc='N/A', jsonValid='N/A', fallback='N/A', p50='N/A', p95='N/A'
  Wrote D:\UdhaarAi\eval\RESULTS.md and D:\UdhaarAi\eval\results.json
  ```

---

## 3. Scoring Consistency, Route Probes & Reverse Proxy Verification — **PASS** *(local default mode)*

### Scoring Consistency Before vs. After (`samples/tea-stall.csv`)
- **Before (`dist/server.cjs` pre-fix):**
  - `POST /api/parse-statement` -> `creditScoreEstimate: 527`, `scoringEngine: "ml-logistic-regression"`
  - `POST /api/underwrite` -> `creditScoreEstimate: 668`, `scoringEngine: null`
  - `POST /api/loan/disburse` -> `creditScore: 632`, `scoringEngine: null`, `lenderName: "Northern Arc Capital"`
- **After (`dist/server.cjs` post-fix):**
  - `POST /api/parse-statement` -> `creditScoreEstimate: 527`, `scoringEngine: "ml-logistic-regression"`
  - `curl.exe -sS -X POST http://127.0.0.1:3036/api/underwrite ...` -> `creditScoreEstimate: 527`, `scoringEngine: "ml-logistic-regression"`
  - `curl.exe -sS -X POST http://127.0.0.1:3036/api/loan/disburse ...` -> `creditScore: 527`, `scoringEngine: "ml-logistic-regression"`, `lenderName: "Partner lender (simulated)"`

### Forged `X-Forwarded-For` Test (`app.set('trust proxy', 2)`)
Simulating `Client -> CloudFront (13.32.0.1) -> nginx (127.0.0.1) -> Express`:
- `curl.exe ... -H "X-Forwarded-For: 9.9.9.9, 203.0.113.50, 13.32.0.1"` -> `RateLimit-Remaining: 29`, Pino log `"ip":"203.0.113.50"`
- `curl.exe ... -H "X-Forwarded-For: 8.8.4.4, 203.0.113.50, 13.32.0.1"` -> `RateLimit-Remaining: 28`, Pino log `"ip":"203.0.113.50"` (attacker rotating forged leftmost IP `8.8.4.4` could not reset the rate-limit bucket)
- `curl.exe ... -H "X-Forwarded-For: 9.9.9.9, 198.51.100.77, 13.32.0.1"` -> `RateLimit-Remaining: 29`, Pino log `"ip":"198.51.100.77"`
- `stderr`: `(empty)` (no `express-rate-limit` `ValidationError` warnings).
- **Live AWS Integrations:** Live AWS Bedrock (`ConverseCommand`), live AWS Polly (`200 audio/mpeg`), live DynamoDB (`DATA_STORE=dynamodb`), and live Supabase Postgres remain **NOT VERIFIED** locally (verified via mocked unit tests).

---

## 4. Secrets Scan & `.gitattributes` / LF Check — **PASS**

- **Secret scan:** Zero `AKIA`/`ASIA`, `AIza`, `sb_secret_`, or `eyJhbGciOi` matches in tracked files or git history; `.env*` ignored by `.gitignore`.
- **Line endings check (`deploy/`):** Verified via Node byte check after adding `.gitattributes` (`*.sh`, `*.service`, `*.conf` -> `eol=lf`):
  ```text
  cloudwatch-agent.json hasCRLF=false
  create-dynamodb-table.sh hasCRLF=false
  ec2-setup.sh hasCRLF=false
  etc-udhaarai.env.example hasCRLF=false
  iam-policy.json hasCRLF=false
  nginx.conf hasCRLF=false
  udhaarai.service hasCRLF=false
  update.sh hasCRLF=false
  ```

---

## 5. Log Privacy & Quiet Auth Logging — **PASS**

- Canary memos/VPAs/phones never appeared in `stdout`/`stderr` request logs.
- `supabaseAdmin.ts` 4 `console.log` calls moved to `appLogger.debug(...)`; runtime check confirmed `NO SUPABASE/GETMERCHANT DEBUG NOISE: true` at default log level.

---

## 6. UI Claims Audit (`git grep` on `src/`) — **PASS**

Command: `git grep -ni -E "RBI|compliant|encrypted|certified|NBFC|verified|bank-grade|Northern Arc" -- src/`
- Result after fixes: Only `Binary file src/assets/udhaarai-logo-icon.png matches` (`0` source-code hits).

---

## 7. `TODO`, `FIXME`, `console.log`, and Dead Code Inventory — **PASS**

- **`TODO` / `FIXME`:** `0` matches.
- **`console.log` calls remaining:** Only Express startup bind banner (`server.ts`) and CLI output (`eval/run_eval.ts`).
- **Unused repository methods:** `DataStoreRepository.getMerchant` & `upsertMerchant` in `server/db/` remain implemented and unit-tested (`dynamoRepo.test.ts`), awaiting server-side merchant profile endpoints if needed later.

---

## 8. Documentation vs. Code Alignment — **PASS**

- [DEPLOY.md](DEPLOY.md) updated (`DynamoDBTableAccess` Sid + `DATA_STORE` / `DYNAMODB_TABLE_NAME` env snippets).
- [docs/AUDIT.md](docs/AUDIT.md) prefixed with `50628d1` historical baseline banner.
- [mlScorer.ts](mlScorer.ts#L2) comment updated from `train_credit_model.py` -> `ml/train.py`.
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) and UI/schema copy aligned with actual `computeUnderwriting` logic (`eligibleAmount` & `recommendedSkimRate` scale with inflow & volatility; interest rate `1.15%/mo` and tenure `9 months` are fixed demo baselines; ML score is consistent across parse, underwrite, and disburse).

---

## 9. Open Demo Risks (Ranked High -> Low Embarrassment Likelihood)

| Rank | Risk | Impact in Demo | Mitigation |
|---|---|---|---|
| **1 (High)** | Cashflow Evaluation card displays **`0` evaluated rows / `N/A`** | Judges see empty accuracy metrics on the Cashflow screen | Add >= 30 manually labelled rows to `eval/labelled_statements.csv` and re-run `npm run eval`, or explain clearly that `eval/` awaits human ground-truth labels. |
| **2 (High)** | Enabling `DATA_STORE=dynamodb` on EC2 without running `deploy/create-dynamodb-table.sh` first | Report/loan endpoints return HTTP `500` | Run `deploy/create-dynamodb-table.sh` and attach updated `deploy/iam-policy.json` before switching `DATA_STORE=dynamodb`, or run in `DATA_STORE=memory`. |
| **3 (Low)** | Live Bedrock throttling/network issue or `ta`/`bn`/`mr` mobile browser `speechSynthesis` voice absence | Delayed explanation or missing regional browser voice pack | BedrockProvider automatically falls back to deterministic rules; Polly `422` automatically triggers browser `speechSynthesis`, and `en`/`hi` hit Polly LRU cache. Test target demo device beforehand. |
