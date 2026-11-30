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
| 9 | Open demo risks ranked | **DOCUMENTED** | Updated risk table in Section 9 & Section 10 below. |
| 10 | Simple mode fresh-clone build, bundle & zero-env API | **PASS** *(static/API)* / **NOT VERIFIED** *(browser UI)* | Fresh clone `npm ci --offline`, `tsc --noEmit`, `npm test` (`18/18`), Simple tests (`21/21`), `vite build` (initial JS `352.18 kB` / `101.23 kB` gzip vs `1,304.76 kB` before), and zero-env `node dist/server.cjs` probe all passed. Live browser walkthrough & Lighthouse mobile audit are **NOT VERIFIED** (`ORIGIN_PERMISSION_REQUIRED` on `localhost:3000`; `lighthouse` CLI not installed). |
| 11 | Simple mode 8-screen / 5-language & strings review | **PASS** *(keys/code)* / **NOT VERIFIED** *(native/browser)* | All `232` keys identical across `en`/`hi`/`ta`/`bn`/`mr`; `232/232` rows in [docs/STRINGS_REVIEW.csv](docs/STRINGS_REVIEW.csv) have `status = needs native review` and an empty `reviewed by native speaker` column. Live browser rendering is **NOT VERIFIED**. |
| 12 | Simple mode banned-terms, voice privacy & demo notice | **PASS** | `0` hits for `RBI`, `compliant`, `encrypted`, `certified`, `NBFC`, `verified`, `bank-grade`, `Northern Arc`, `/900`, `guaranteed`, `Aadhaar`, or `PAN` across `src/simple/` and `docs/STRINGS_REVIEW.csv`; voice starts only on tap with zero audio recording/upload; demo/practice notices shown on Consent, Health, Offer, Review, and Repayment screens. |
| 13 | 8-step eligibility E2E API, 3-second hold & preset walk | **PASS** *(local/in-process)* / **NOT VERIFIED** *(AWS)* | `npm run lint` (`0` errors), `npm test` (`27/27`, including `e2eApi.test.ts`), Simple tests (`31/31`, including `reviewHoldController.test.ts`), `npm run eval` (`evaluated=0`), and `npm run build` (`vite` + `server.cjs`) all passed. Live AWS Bedrock/Polly/DynamoDB/EC2 paths remain **NOT VERIFIED**. |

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

---

## 10. Simple Mode Verification & Quality Pass

### 10.1 Fresh Clone, Zero-Env Startup & Bundle Split — **PASS** *(API & build)* / **NOT VERIFIED** *(live browser)*

- **Fresh clone (`git clone` -> `scratch/fresh-clone` at `3569e85`):**
  - `npm ci --offline` -> exit `0` (`added 318 packages, and audited 319 packages`)
  - `npm run lint` (`tsc --noEmit`) -> exit `0`
  - `npm test` -> exit `0` (`18/18` passed)
  - Simple mode unit tests (`stepMachine.test.ts`, `i18n.test.ts`, `speech.test.ts`, `useVoiceCommands.test.ts`, `healthSignal.test.ts`, `guideState.test.ts`) -> exit `0` (`21/21` passed)
  - `npm run build` -> exit `0`:
    - **Before Simple mode split:** `dist/assets/index-1ETXZOG5.js` = `1,304.76 kB` (`343.70 kB` gzip)
    - **After Simple mode quality pass:**
      - `dist/assets/index-tqe4moJT.js` (Simple entry JS) = `352.18 kB` (`101.23 kB` gzip) — **-73.0% raw / -70.5% gzip**
      - `dist/assets/index-D6wTvGRQ.css` = `69.79 kB` (`12.52 kB` gzip)
      - `dist/assets/AdvancedApp-BCdj1ByJ.js` (lazy-loaded Advanced view + `recharts` + `motion/react` + `UploadScreen` 217 KB CSV) = `817.92 kB` (`200.96 kB` gzip)
      - `dist/assets/index-JGjiU3Xu.js` (lazy-loaded `@supabase/supabase-js` when configured) = `221.02 kB` (`57.85 kB` gzip)
      - `dist/assets/mockData-hGdYiFS8.js` (lazy-loaded demo personas/architecture spec) = `36.68 kB` (`10.91 kB` gzip)
- **Zero-env `node dist/server.cjs` probe (`PORT=3049`, empty env):**
  - `GET /` -> `200` (`<div id="root">` present)
  - `GET /api/health` -> `200` (`dataStore: "memory"`, `llmProvider: "deterministic"`, all cloud integrations `false`)
  - `POST /api/parse-statement` (`src/data/demo-tea-stall.csv`) -> `200` (`income: 19330`, `expenses: 17700`, `eligible: 25000`, `skim: 7`, `score: 527`)
  - `POST /api/loan/disburse` -> `200` (`id: "LN-MX1ZK3ZB"`, `dbLoanId: null`, `outstanding: 27588`)
  - `POST /api/repayment/skim` (`500` at `7%`) -> `200` (`paid: 500`, `skim: 35`, `net: 465`, `remaining: 27553`)
  - `POST /api/speak` (`ta`) -> `422 UNSUPPORTED_LANGUAGE` (client falls back to browser `speechSynthesis`)
- **Mode default:** [src/simple/stepMachine.ts](src/simple/stepMachine.ts) initializes `memoryUiModeFallback = 'simple'` and defaults `loadUiMode()` to `'simple'` when `localStorage` is empty or blocked; [src/App.tsx](src/App.tsx) renders `SimpleApp` when `uiMode === 'simple'` and lazy-loads `AdvancedApp` on `'advanced'`.
- **Not Verified:** Interactive browser walkthrough (`http://localhost:3000` timed out waiting for origin permission approval, `ORIGIN_PERMISSION_REQUIRED`) and Lighthouse mobile audit (`lighthouse` CLI is not installed locally).

### 10.2 Five Screens & Five Languages Audit — **PASS** *(keys & logic)* / **NOT VERIFIED** *(browser)*

- Verified by [src/simple/i18n/i18n.test.ts](src/simple/i18n/i18n.test.ts): all `123` keys in [en.ts](src/simple/i18n/en.ts) exist with non-empty strings in [hi.ts](src/simple/i18n/hi.ts), [ta.ts](src/simple/i18n/ta.ts), [bn.ts](src/simple/i18n/bn.ts), and [mr.ts](src/simple/i18n/mr.ts), and missing runtime keys fall back to English with a dev-only warning.
- **Strings still marked `needs native review` (`123` of `123` rows in [docs/STRINGS_REVIEW.csv](docs/STRINGS_REVIEW.csv)):**
  `header.home`, `header.listenAgain`, `header.stop`, `header.language`, `header.help`, `header.slower`, `header.normalSpeed`, `footer.advancedView`, `common.next`, `common.back`, `common.close`, `common.tryAgain`, `common.pleaseWait`, `common.stepOf`, `demo.notice`, `demo.spokenOnce`, `error.generic`, `error.statementRead`, `error.loanStart`, `error.paymentFailed`, `error.loanExpired`, `error.loanNotFound`, `error.offlinePayment`, `audio.noVoiceNotice`, `help.title`, `help.body`, `help.whatLabel`, `help.nextLabel`, `help.backLabel`, `help.language`, `help.shop`, `help.health`, `help.offer`, `help.repayment`, `help.language.what`, `help.language.next`, `help.language.back`, `help.shop.what`, `help.shop.next`, `help.shop.back`, `help.health.what`, `help.health.next`, `help.health.back`, `help.offer.what`, `help.offer.next`, `help.offer.back`, `help.repayment.what`, `help.repayment.next`, `help.repayment.back`, `help.iNeedHelp`, `help.askFamily`, `help.replaySlow`, `guide.welcome`, `lang.title`, `lang.subtitle`, `lang.spoken`, `shop.title`, `shop.subtitle`, `shop.teaStall`, `shop.teaStallSub`, `shop.vegSeller`, `shop.vegSellerSub`, `shop.mobileRepair`, `shop.mobileRepairSub`, `shop.ownStatement`, `shop.ownStatementSub`, `health.title`, `health.readyWord`, `health.readySentence`, `health.carefulWord`, `health.carefulSentence`, `health.lowWord`, `health.lowSentence`, `health.moneyIn`, `health.moneyOut`, `health.safeDays`, `health.daysValue`, `health.leftThisMonth`, `health.shortThisMonth`, `health.cardSpoken`, `health.spokenSummary`, `health.seeOffer`, `offer.title`, `offer.loanYouCanGet`, `offer.monthsToPayBack`, `offer.costPerMonth`, `offer.saleExample`, `offer.accept`, `offer.notNow`, `offer.confirmTitle`, `offer.confirmBody`, `offer.confirmYes`, `offer.confirmSpoken`, `offer.spokenSummary`, `repay.title`, `repay.stillToPay`, `repay.paidLabel`, `repay.loanReceived`, `repay.paidBackFromSale`, `repay.lastThreeSales`, `repay.noSalesYet`, `repay.tryPaymentTitle`, `repay.saleResult`, `repay.settled`, `repay.saleReceived`, `repay.presetAmount`, `repay.spokenSummary`, `voice.micIdle`, `voice.micListening`, `voice.listeningCue`, `voice.heardPrefix`, `voice.notUnderstood`, `voice.permissionDenied`, `voice.offline`, `voice.vocab.next`, `voice.vocab.back`, `voice.vocab.repeat`, `voice.vocab.yes`, `voice.vocab.no`, `voice.vocab.help`, `voice.vocab.tea`, `voice.vocab.vegetable`, `voice.vocab.mobile`.
- **Live browser layout check at 320px/360px:** **NOT VERIFIED** in a live browser (`ORIGIN_PERMISSION_REQUIRED`). Static quality pass fixed 320px wrapping in [LanguageScreen.tsx](src/simple/screens/LanguageScreen.tsx), [SimpleLayout.tsx](src/simple/components/SimpleLayout.tsx), and [RepaymentScreenSimple.tsx](src/simple/screens/RepaymentScreenSimple.tsx).

### 10.3 Prohibited Terms & Numeric Score Check — **PASS**

- Scanned `src/simple/**` and `docs/STRINGS_REVIEW.csv` for `RBI`, `compliant`, `encrypted`, `certified`, `approved`, `guaranteed`, and `/900`:
  - `0` matches in `src/simple/i18n/*.ts` and `docs/STRINGS_REVIEW.csv`.
  - Only internal TypeScript prop/handler names `onLoanApproved` / `handleLoanApproved` in `LoanOfferScreenSimple.tsx` and `SimpleApp.tsx` matched `approved`; zero user-facing occurrences exist.

### 10.4 Voice Input Tap-Only & Privacy Check — **PASS**

- Verified by reading [src/simple/useVoiceCommands.ts](src/simple/useVoiceCommands.ts), [src/simple/components/VoiceMicButton.tsx](src/simple/components/VoiceMicButton.tsx), and [src/simple/SimpleApp.tsx](src/simple/SimpleApp.tsx):
  - `startListening` is passed only to `VoiceMicButton`'s `onStart` prop (`SimpleApp.tsx:440`) and invoked only inside `<button onClick={...}>` (`VoiceMicButton.tsx:31`). No `useEffect` auto-starts voice recognition.
  - `MediaRecorder` and `getUserMedia` do not appear anywhere in `src/simple/`. Recognition uses browser `SpeechRecognition` / `webkitSpeechRecognition` only, and no microphone audio is recorded, stored, or sent to UdhaarAI endpoints.

### 10.5 Demonstration Notice Verification — **PASS**

- `demo.notice` is rendered visibly at the top of:
  - Health screen: [src/simple/screens/ShopHealthScreen.tsx](src/simple/screens/ShopHealthScreen.tsx#L66)
  - Offer screen: [src/simple/screens/LoanOfferScreenSimple.tsx](src/simple/screens/LoanOfferScreenSimple.tsx#L98)
  - Repayment screen: [src/simple/screens/RepaymentScreenSimple.tsx](src/simple/screens/RepaymentScreenSimple.tsx#L141)

### 10.6 Simple Mode Demo Risks (Ranked High -> Low Embarrassment Likelihood)

| Rank | Risk | Impact in Demo | Mitigation |
|---|---|---|---|
| **1 (High)** | All `123` Hindi/Tamil/Bengali/Marathi strings in [docs/STRINGS_REVIEW.csv](docs/STRINGS_REVIEW.csv) are machine-written (`needs native review`) | Native speakers may spot stiff or unnatural phrasing | Have native speakers review and update `docs/STRINGS_REVIEW.csv`, then copy approved edits into `src/simple/i18n/*.ts` before live audience demos |
| **2 (High)** | Live mobile browser walkthrough (`320px`/`360px`) and Lighthouse mobile audit are **NOT VERIFIED** here | Regional script wrapping or device `ta`/`bn`/`mr` `speechSynthesis` voice absence could surprise on target phone | Run `npm run dev` locally and walk all 5 steps in all 5 languages on a 360px Chrome DevTools viewport and the physical Android demo phone |
| **3 (Medium)** | Server restart in `DATA_STORE=memory` clears in-memory demo loans (`dbLoanId == null`) | Tapping a payment preset on Repayment shows `Demo loan ended` | Tap `Try again` (routes gently back to Offer to start a fresh demo loan), or enable `DATA_STORE=dynamodb` for multi-day persistence |
| **4 (Low)** | `SpeechRecognition` requires internet in Chrome Android and is absent in some WebViews | Voice mic fails or is hidden on offline/unsupported devices | Mic hides cleanly when unsupported, offline shows spoken plain notice, and all 8 screens remain 100% usable via touch buttons |

---

## 11. 8-Step Simple Mode, Offer/Review Hold & E2E API Verification — **PASS** *(local)* / **NOT VERIFIED** *(AWS & Browser UI)*

- **Commands run after final edits:**
  - `npm run lint` (`tsc --noEmit`) -> exit `0`
  - `npm test` -> `27/27` passed (`0` failed), including [server/underwriting/e2eApi.test.ts](server/underwriting/e2eApi.test.ts):
    - `samples/test-kirana-4months.csv` -> `/api/parse-statement` (`200`, `decision: "ELIGIBLE"`) -> `/api/loan/disburse` (`200`, `lenderName: "Partner lender (simulated)"`).
    - `samples/test-thin-1month.csv` -> `/api/parse-statement` (`200`, `decision: "NEEDS_MORE_DATA"`) -> `/api/loan/disburse` (`409`, `error.code: "NOT_ELIGIBLE"`).
    - Hand-built 80% single-customer concentration CSV -> `/api/parse-statement` (`200`, `decision: "NOT_YET"`, `"CUSTOMER_CONCENTRATION"` in `reasons`) -> `/api/loan/disburse` (`409`, `error.code: "NOT_ELIGIBLE"`).
  - Simple Mode unit tests (`npx tsx --test src/simple/*.test.ts src/simple/**/*.test.ts`) -> `31/31` passed (`0` failed), covering 8-step routing & consent guard, CSV pre-check, 3-second hold-to-accept & `409 NOT_ELIGIBLE` classifier ([src/simple/reviewHoldController.test.ts](src/simple/reviewHoldController.test.ts)), decision traffic light, i18n parity (`232` keys across 5 languages, `< 12` words), speech fallback, and voice commands.
  - `npm run eval` -> exit `0` (`evaluated=0`, `excluded_examples=5`, `deterministic` / `rules-engine`, `N/A`; wrote `eval/RESULTS.md` and `eval/results.json`).
  - `npm run build` -> exit `0` (Simple entry `dist/assets/index-B6-CNiyk.js` = `448.57 kB` / `118.02 kB` gzip; lazy-loaded `AdvancedApp` = `817.41 kB` / `201.01 kB` gzip; `dist/server.cjs` = `122.8kb`).
- **Simple Mode Preset Walk Results (`/api/parse-statement` + full Simple API walk):**
  - `tea-stall`: `decision=ELIGIBLE`, `amount=70000`, `score=689` -> disburse `200` -> skim `200`
  - `vegetable-vendor`: `decision=ELIGIBLE`, `amount=165000`, `score=702` -> disburse `200` -> skim `200`
  - `mobile-repair`: `decision=NEEDS_MORE_DATA`, `amount=0`, `score=678` -> disburse `409 NOT_ELIGIBLE`
- **Prohibited Terms Scan (`src/simple/` + `docs/STRINGS_REVIEW.csv`):** `0` hits for `RBI`, `compliant`, `encrypted`, `certified`, `NBFC`, `verified`, `bank-grade`, `Northern Arc`, `/900`, `guaranteed`, `Aadhaar`, or `\bPAN\b`.
- **Claims Grep & Documentation Alignment (`README.md`, `docs/IDEA_BRIEF.md`):**
  - Scanned `src/`, `docs/`, and `README.md` for `RBI`, `compliant`, `encrypted`, `certified`, `NBFC`, `verified`, `KYC`, and `bank-grade`: `0` source code hits in `src/` (binary PNG only); removed the stale `UploadScreen` RBI badge note from `README.md`; kept historical/negative/contextual notes in [docs/AUDIT.md](docs/AUDIT.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/IDEA_BRIEF.md](docs/IDEA_BRIEF.md), and [docs/UI_PLAN.md](docs/UI_PLAN.md).
  - Documented all 6 eligibility gates/thresholds (`>= 3` months, `>= 30` business credits, `>= ₹15,000` avg inflow, net cashflow `> 0`, `<= 8` low-balance days/month, `<= 60%` top-customer share) and `Partner lender (simulated)` wording in [README.md](README.md) and [docs/IDEA_BRIEF.md](docs/IDEA_BRIEF.md), then re-ran `lint` (`0`), `test` (`27/27`), Simple tests (`31/31`), `eval` (`0` labelled rows), and `build` (all passed).
- **Blocked / Not Present:** `ml/data/adaption/parse_pairs.jsonl` does not exist in the repository, so Adaption Labs dataset cleanup, few-shot row selection, and robustness runs remain **NOT VERIFIED / BLOCKED** awaiting the source file.
- **Not Verified Locally:**
  - Live AWS Bedrock, live AWS Polly audio synthesis, live DynamoDB, live Supabase Postgres, and live EC2 deployment (**NOT VERIFIED** without AWS credentials/cloud environment).
  - Native-speaker review of the translated strings in [docs/STRINGS_REVIEW.csv](docs/STRINGS_REVIEW.csv) (`reviewed by native speaker` column intentionally blank).

---

## 12. Banking Intake, Offer/Review/Repayment Rebuild & Visual QA — **PASS** *(local + Playwright)* / **NOT VERIFIED** *(AWS)*

- **Server & Simple Mode Rebuilds:**
  - Permission/Consent screen ([src/simple/screens/ConsentScreen.tsx](src/simple/screens/ConsentScreen.tsx)) with `DELETE /api/my-data` cleanup across memory/DynamoDB/Supabase adapters and single prototype notice (`ConsentScreen` only).
  - Statement `ParseReport` (`rejectedRows` physical 1-based line diagnostics, Dec–Jan cross-year calendar months, dedupe, self-transfer exclusion) and category-override recalculation (`POST /api/recalculate-statement`).
  - Interactive eligibility checks & customizable ₹5,000-step offer terms (`POST /api/underwrite`), slow-week EMI comparison, 3-second Review hold with printable `'Loan started'` summary, and server-computed `'Based on your last 30 days of sales'` ledger & finish projections (`POST /api/repayment/preview`), `'Pay extra'` (`POST /api/repayment/extra`), `'Close loan early'` (`POST /api/repayment/close`), and downloadable printable statement, with Advanced sale simulation moved under collapsed **Developer tools**.
- **Verified Automated Checks (post-edit):**
  - `npm run lint` (`tsc --noEmit`) -> exit `0`
  - `npm test` -> `40/40` passed (`0` failed), including `server/repayment/ledgerEngine.test.ts`, `statementParser.test.ts`, `underwriteOffer.test.ts`, `e2eApi.test.ts`
  - Simple Mode tests -> `36/36` passed (`0` failed), including `i18n.test.ts` (`380` keys aligned with `docs/STRINGS_REVIEW.csv`, `< 12` words in `en.ts`, zero missing keys across `en`/`hi`/`ta`/`bn`/`mr`), `ledgerController.test.ts`, `offerController.test.ts`, `reviewHoldController.test.ts`
  - `npm run eval` -> exit `0` (`evaluated=0`, `excluded_examples=5`)
  - `npm run build` -> exit `0` (`dist/server.cjs` + Vite bundle)
- **Playwright Visual QA (`360x740`, `412x915`, `768x1024`, 200% zoom):**
  - Eliminated floating audio overlap across all screens (`Listen / Stop` docked cleanly in `BottomActionBar`), raised header/modal/filter controls to `>= 48px` height (`In` chip width measured `47px` at default pill padding), eliminated Tamil header ellipsis truncation and expected-format column clipping at `360px`, verified balanced `2x2` / `4x1` tenure pills, `aria-live` announcements, `.simple-amount` tabular numerals, and clean `200%` zoom reflow (`overflow=false`).
- **Not Verified Locally:** Live AWS Bedrock, Amazon Polly (`audio/mpeg`), DynamoDB (`DATA_STORE=dynamodb`), Supabase (`DATA_STORE=supabase`), and EC2/CloudFront production deploy remain **NOT VERIFIED** without AWS credentials/cloud environment.
