# UdhaarAI Pre-Submission Release Checklist

Verified at commit `2fe2a98` (`2026-11-28`) prior to submission. Every status mark reflects observed local verification or explicitly calls out what has not been verified in a live AWS/browser environment.

| # | Check | Status | Summary |
|---|---|---|---|
| 1 | Fresh clone zero-env build, tests & demo startup | **PASS** | `npm ci`, `npm run lint`, `npm test` (`17/17`), `npm run build`, `npm run dev`, and `npm run start` (`node dist/server.cjs`) all passed with zero env vars. *(Browser visual walkthrough on localhost: NOT VERIFIED in headless/real browser here; API flow verified via HTTP requests.)* |
| 2 | Evaluation harness (`npm run eval`) | **PASS** *(0 labelled rows)* | Harness runs cleanly and writes `eval/results.json` + `eval/RESULTS.md`; currently `evaluated=0` (`5` `EXAMPLE_*` rows excluded), so accuracy metrics are `N/A`. |
| 3 | Every API route tested (valid & invalid) | **PASS** *(23 probes)* | All Express routes in `server.ts` returned expected status codes on valid and invalid inputs (`DATA_STORE=memory`, `LLM_PROVIDER=deterministic`). Live AWS Bedrock/Polly (`200 audio/mpeg`) and live DynamoDB/Supabase paths marked **NOT VERIFIED** locally (verified via unit mocks only). |
| 4 | Secrets scan (working tree + full git history + `.env` ignore) | **PASS** | Zero AWS keys, Gemini keys, or JWT/Supabase service-role secrets found in tracked files or git history; `.env*` is ignored by `.gitignore`; `.env.example` and `deploy/etc-udhaarai.env.example` contain empty secret values. |
| 5 | Statement/memo redaction in logs | **PASS** | Server stdout/stderr logs verified free of raw memos, UPI VPAs, phone numbers, and speak text (`Contains CANARY_SECRET_MEMO_99881: false`, etc.). |
| 6 | README commands verified as written | **PASS** *(except `nvm use` / EC2 deploy)* | `npm ci`, `npm run dev`, `npm run build`, `npm run start`, `npm run lint`, `npm test`, `npm run eval`, `python ml/train.py`, and `curl` probes verified locally. EC2 `deploy/ec2-setup.sh` / CloudFront runtime marked **NOT VERIFIED** on live AWS. |
| 7 | `TODO` / `FIXME` / `console.log` / dead code inventory | **PASS** | Zero `TODO`/`FIXME` comments; four non-secret auth debug `console.log` calls in `supabaseAdmin.ts`; unused repo methods `getMerchant`/`upsertMerchant` noted below. |
| 8 | Documentation vs. code discrepancies audited | **FAIL** *(minor drift noted)* | Legacy doc/UI items still diverge from code in minor ways (listed in Section 8 below). |
| 9 | Open demo risks ranked | **DOCUMENTED** | Ranked table included in Section 9 below. |

---

## 1. Fresh Clone Build, Test & Zero-Env Demo Startup — **PASS**

- **Commands run in fresh clone (`git clone "d:/UdhaarAi" "%TEMP%\udhaarai-verify-clone"` with empty env vars):**
  - `npm ci` -> exit `0` (`added 318 packages, and audited 319 packages in 43s`)
  - `npm run lint` (`tsc --noEmit`) -> exit `0`
  - `npm test` (`tsx --test server/llm/*.test.ts server/tts/*.test.ts server/db/*.test.ts ml/*.test.ts`) -> exit `0`:
    ```text
    ℹ tests 17
    ℹ pass 17
    ℹ fail 0
    ℹ skipped 0
    ```
  - `npm run build` (`vite build && esbuild server.ts ...`) -> exit `0` (`dist/index.html 1.46 kB`, `dist/server.cjs`)
  - `npm run start` (`node dist/server.cjs`) with empty env -> started on port `3000`, served SPA HTML (`GET /` -> HTTP `200`) and full demo flow (`/api/health` -> `/api/parse-statement` -> `/api/underwrite` -> `/api/explain` -> `/api/loan/disburse` -> `/api/repayment/skim` -> `200`).
  - **Not Verified:** Interactive click-through in a real desktop/mobile browser from the fresh clone (verified via HTTP probes only).

---

## 2. Evaluation Harness (`npm run eval`) — **PASS** *(pending human labels)*

- **Command:** `npm run eval` (run in fresh clone at commit `2fe2a98`)
- **Output:**
  ```text
  Statement Parsing Eval | date=2026-11-28T16:34:42.075Z | commit=2fe2a98 | evaluated=0 | excluded_examples=5
  provider='deterministic', modelId='rules-engine', rows=0, dirAcc='N/A', amtAcc='N/A', catAcc='N/A', cpTypeAcc='N/A', jsonValid='N/A', fallback='N/A', p50='N/A', p95='N/A'
  Wrote ...\eval\RESULTS.md and ...\eval\results.json
  ```

---

## 3. API Route Verification (Valid & Invalid Requests) — **PASS** *(local default mode)*

Executed against `node dist/server.cjs` with zero environment variables (`DATA_STORE=memory`, `LLM_PROVIDER=deterministic`, `polly=false`):

| Route | Valid Case -> Status | Invalid / Fallback Case -> Status |
|---|---|---|
| `GET /` (SPA fallback) | `GET /` -> **200** (`<!doctype html>...`) | N/A |
| `GET /api/health` | `GET /api/health` -> **200** (`dataStore:"memory"`, `llmProvider:"deterministic"`) | N/A |
| `GET /api/eval-results` | `GET /api/eval-results` -> **200** (`exists:true`, `evaluatedRows:0`) | **NOT VERIFIED** (`404 EVAL_RESULTS_NOT_FOUND` branch when `eval/results.json` removed) |
| `POST /api/parse-statement` | `samples/tea-stall.csv` + canary row -> **200** (`transactionCount:30`) | Empty `rawText` -> **400** (`VALIDATION_ERROR`); `.exe` / `application/octet-stream` -> **415** (`UNSUPPORTED_MEDIA_TYPE`) |
| `POST /api/parse-pdf-statement` | Minimal synthetic PDF with 6 CR/DR lines -> **200** (`transactionCount:6`) | Non-PDF bytes -> **415** (`UNSUPPORTED_MEDIA_TYPE`); `{}` -> **400** (`VALIDATION_ERROR`) |
| `GET /api/my-latest-report` | `GET /api/my-latest-report` (unauthenticated memory) -> **200** (`report:null,loan:null`) | Live DynamoDB without AWS creds/table (`DATA_STORE=dynamodb`) -> sets `HttpOnly` `udhaarai_sid` cookie & returns safe **500** (`INTERNAL_ERROR`) |
| `POST /api/underwrite` | `{monthlyInflow:85000,monthlyOutflow:61200,...}` -> **200** (`eligibleAmount:125000`, `creditScoreEstimate:663`) | `{monthlyInflow:-500}` -> **400** (`VALIDATION_ERROR`) |
| `POST /api/explain` | `{merchantName:'Ramesh Patel',language:'Hindi',...}` -> **200** | `{language:''}` -> **400** (`VALIDATION_ERROR`) |
| `POST /api/speak` | `ta` (unsupported by Polly) -> **422** (`UNSUPPORTED_LANGUAGE`); `en` without `AWS_REGION` -> **503** (`POLLY_NOT_CONFIGURED`) | `{text:'Test',language:'fr'}` -> **400** (`VALIDATION_ERROR`); Live AWS Polly `200 audio/mpeg` covered by mocked unit tests (**NOT VERIFIED** against live AWS Polly) |
| `POST /api/loan/disburse` | Valid ₹50,000 loan payload -> **200** (`totalRepayable:54500`) | `{disbursedAmount:-10}` -> **400** (`VALIDATION_ERROR`) |
| `POST /api/repayment/skim` | Active loanId + ₹1,000 QR inflow -> **200** (`autoSkimDeduction:100`, `loanBalanceAfter:54400`) | Unknown `loanId` -> **404** (`LOAN_NOT_FOUND`) |
| `GET /api/stream/random-tx` | `GET /api/stream/random-tx` -> **200** (`{success:true,transaction:{...}}`) | N/A |
| `ALL /api/*` | Known routes handled above | `GET /api/does-not-exist` -> **404** (`NOT_FOUND`) |

---

## 4. Secrets & Environment Hygiene Scan — **PASS**

- **Working tree scan:** `git grep -n -E "(AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|sb_secret_[A-Za-z0-9_-]+|eyJhbGciOi)"` -> exit `1` (0 matches).
- **Git history diff scan:** `git log -p --all -G "(AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|sb_secret_|eyJhbGciOi)" --oneline` -> exit `0` (empty output, 0 matches across all commits).
- **Tracked `.env*` check:** `git log --all --name-only --pretty=format:"" | findstr /I "env"` returned only `.env.example`, `deploy/etc-udhaarai.env.example`, and `src/vite-env.d.ts`.
- **Git ignore check:** `git check-ignore -v .env .env.local .env.production` confirmed rule `.gitignore:7:.env*` ignores all `.env*` files.
- **Example templates:** Inspected [.env.example](.env.example) and [deploy/etc-udhaarai.env.example](deploy/etc-udhaarai.env.example) — all credential/key variables (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_ANON_KEY`, `BEDROCK_MODEL_ID`) have empty values.

---

## 5. Log Privacy Check (No Raw Memos / PII in Logs) — **PASS**

Sent `samples/tea-stall.csv` appended with canary row `2026-03-26,CREDIT,555.00,CANARY_SECRET_MEMO_99881/canary99@okaxis/9876543210` to `POST /api/parse-statement` and `CANARY_SPEAK_TEXT_77123` to `POST /api/speak`, while capturing all `stdout`/`stderr`:
- `Contains CANARY_SECRET_MEMO_99881: false`
- `Contains canary99@okaxis: false`
- `Contains 9876543210: false`
- `Contains CANARY_SPEAK_TEXT_77123: false`
- `Contains Amul Dairy: false`
- Pino emitted only structured metadata (`service`, `reqId`, `method`, `path`, `status`, `duration`, optional `providerUsed`).

---

## 6. README Commands Verification — **PASS** *(local commands)* / **NOT VERIFIED** *(EC2 deploy)*

| Command in `README.md` | Result |
|---|---|
| `npm ci` | **PASS** (exit `0` in fresh clone) |
| `npm run dev` | **PASS** (`GET /api/health` HTTP `200` on local probe) |
| `npm run build` | **PASS** (exit `0`) |
| `npm run start` | **PASS** (`GET /api/health` HTTP `200` on port `3000`) |
| `npm run lint` | **PASS** (`tsc --noEmit` exit `0`) |
| `npm test` | **PASS** (`17/17` tests passing) |
| `npm run eval` | **PASS** (wrote `eval/results.json` & `eval/RESULTS.md`) |
| `python ml/train.py` | **PASS** (trained 12,000 synthetic profiles, `seed=42`, wrote `ml_weights.json` & `ml/parity_fixtures.json`) |
| `curl -sS http://127.0.0.1:3000/api/health` | **PASS** (HTTP `200`) |
| `curl -sS -X POST http://127.0.0.1:3000/api/underwrite ...` | **PASS** (`200`, verified via `fetch` on port `3000` with identical payload) |
| `DEPLOY.md` EC2/nginx/CloudFront steps | **NOT VERIFIED** on a live EC2 instance in this local check |

---

## 7. `TODO`, `FIXME`, `console.log`, and Dead Code Inventory — **PASS**

- **`TODO` / `FIXME`:** `git grep -n -E "TODO|FIXME"` across source dirs returned **0 matches**.
- **`console.log` calls:**
  - `server.ts:844`: startup bind notice (`UdhaarAI server active on http://0.0.0.0:${requestedPort}`) — safe.
  - `eval/run_eval.ts:323,344,346,405`: CLI evaluation summary output — safe.
  - `supabaseAdmin.ts:9,18,22,28`: Debug logs (`SUPABASEADMIN DEBUG — url present: ...`, `GETMERCHANTID DEBUG — no Bearer prefix...`, `supabaseAdmin is null...`, `getUser error: ...`). **No secrets, bearer tokens, or statement memos are logged**, though these bypass `pino` JSON formatting.
- **Dead / unused code:**
  - `DataStoreRepository.getMerchant` & `upsertMerchant` ([server/db/types.ts](server/db/types.ts), [inMemoryRepo.ts](server/db/inMemoryRepo.ts), [supabaseRepo.ts](server/db/supabaseRepo.ts), [dynamoRepo.ts](server/db/dynamoRepo.ts)) are implemented and unit-tested (`dynamoRepo.test.ts`), but no Express route in `server.ts` invokes them yet (profile edits stay client-side in `useAuth.ts`).

---

## 8. Documentation vs. Code Mismatches — **FAIL** *(minor discrepancies identified)*

1. **[DEPLOY.md](DEPLOY.md#L18)** mentions removing `"OptionalDynamoDBPersistence"` from `deploy/iam-policy.json`; the actual Sid in [deploy/iam-policy.json](deploy/iam-policy.json#L36) is `"DynamoDBTableAccess"` (updated in `5925940`).
2. **[DEPLOY.md](DEPLOY.md#L69-L77)** `/etc/udhaarai.env` snippets omit `DATA_STORE` and `DYNAMODB_TABLE_NAME` (present in [deploy/etc-udhaarai.env.example](deploy/etc-udhaarai.env.example)).
3. **[docs/AUDIT.md](docs/AUDIT.md)** is a point-in-time baseline audit captured at `50628d1` prior to Bedrock, Polly, `ml/train.py`, security middleware, and DynamoDB additions.
4. **[mlScorer.ts](mlScorer.ts#L2)** top comment still references `train_credit_model.py`; the actual training script is [ml/train.py](ml/train.py).
5. **[UploadScreen.tsx](src/components/UploadScreen.tsx#L445)** displays prototype UI text `"256-bit encrypted • RBI data privacy compliant"` (and line 518 `"Try Verified Merchant Statements"`), and **[mockData.ts](src/data/mockData.ts#L362-L366)** includes sample NBFC names with placeholder RBI registration numbers (`Northern Arc Capital`, etc.)—this should be presented strictly as UI mockup copy during the demo.
6. **[server.ts](server.ts#L482,L604)**: `/api/underwrite` and `/api/loan/disburse` still call rules-based `computeCreditScore(...)` instead of `computeCreditScoreWithEngine(...)` (`mlScorer.ts`), whereas `/api/parse-statement` and `/api/parse-pdf-statement` call `computeCreditScoreWithEngine(...)`.

---

## 9. Open Demo Risks (Ranked High -> Low Embarrassment Likelihood)

| Rank | Risk | Impact in Demo | Mitigation |
|---|---|---|---|
| **1 (High)** | Demoing `eval` card on Cashflow tab shows **`0` evaluated rows** | Judges see `0 rows / N/A` unless real rows are added to `eval/labelled_statements.csv` | Populate ≥ 30 manually labelled rows in `eval/labelled_statements.csv` and re-run `npm run eval` before judging, OR explain clearly that `eval/` awaits human labels. |
| **2 (High)** | Running `DATA_STORE=dynamodb` without pre-creating the `udhaarai-data` table or EC2 IAM permission | Every `/api/my-latest-report` or `/api/loan/disburse` fails with HTTP `500` | Run `deploy/create-dynamodb-table.sh` first and verify `curl -i https://<domain>/api/my-latest-report` returns `200`, or stick to `DATA_STORE=memory` if table isn't ready. |
| **3 (Medium)** | Calling out `"RBI data privacy compliant"` / placeholder NBFC Reg IDs in `UploadScreen` / `LoanOfferScreen` | Fintech/compliance judges may challenge unverified regulatory claims | Proactively frame UI badges/lenders as synthetic UX placeholders matching the demo banner. |
| **4 (Medium)** | Calling out `mlScorer` inconsistency between tabs | `/api/parse-statement` uses ML logistic regression (`663` vs rules), while Custom Builder `/api/underwrite` and `/api/loan/disburse` call deterministic rules `computeCreditScore` | Stick to CSV statement personas in the demo, or note custom slider builder uses simplified rules. |
| **5 (Low)** | Live Bedrock throttling/credentials failure or Tamil/Bengali/Marathi Polly `422` | Latency or missing mobile browser TTS voice for `ta`/`bn`/`mr` | Both have automatic fallbacks (`BedrockProvider` -> deterministic rules; Polly `422` -> browser `speechSynthesis`), and LRU cache makes repeated `en`/`hi` clicks instant. Test device audio once beforehand. |
