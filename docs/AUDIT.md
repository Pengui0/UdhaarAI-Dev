# UdhaarAI Repository Audit

> **Historical Baseline Snapshot:** This document was recorded at commit `50628d1` (pre-AWS-migration baseline) prior to adding Amazon Bedrock, Amazon Polly, `ml/train.py`, security/rate-limit middleware, and Amazon DynamoDB support. For the current architecture, see [README.md](../README.md) and [docs/BUILD_SUMMARY.md](BUILD_SUMMARY.md).

## 1. Architecture

### Development (`npm run dev`)
- `package.json:7` defines `"dev": "tsx server.ts"`. It runs `server.ts` directly via `tsx` without setting `NODE_ENV`.
- `server.ts:824-832` checks `if (process.env.NODE_ENV !== 'production')`. When true, it calls `createViteServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' })` (`server.ts:3, 825-831`) and mounts `app.use(vite.middlewares)` (`server.ts:832`) after all `/api/*` route handlers.
- `vite.config.ts:6-21` configures `@vitejs/plugin-react`, `@tailwindcss/vite`, path alias `@` -> project root (`vite.config.ts:10-12`), and `server: { host: '0.0.0.0', port: Number(process.env.PORT) || 3000, strictPort: false, hmr: false, watch: null }` (`vite.config.ts:14-20`).
- `index.html:16` loads `/src/main.tsx`, which mounts `src/App.tsx` into `#root` (`src/main.tsx:6-9`).

### Production (`npm run build` and `npm run start`)
- `package.json:8` defines `"build": "vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs"`.
  - `vite build` compiles the React + Tailwind v4 frontend into `dist/` (Vite default output directory).
  - `esbuild` bundles `server.ts` (and its local imports `statementParser.ts`, `mlScorer.ts`, `supabaseAdmin.ts`) as CommonJS into `dist/server.cjs`, keeping npm packages external (`--packages=external`).
- `package.json:9` defines `"start": "node dist/server.cjs"`. Note that this script does **not** set `NODE_ENV=production`.
- When `process.env.NODE_ENV === 'production'`, `server.ts:833-839` skips Vite middleware and serves static files from `path.join(process.cwd(), 'dist')` via `express.static(distPath)` (`server.ts:834-835`), with a catch-all SPA fallback `app.get('*', ...)` sending `path.join(distPath, 'index.html')` (`server.ts:836-838`).
- If `NODE_ENV` is not `'production'` when running `node dist/server.cjs`, `server.ts:824` enters the dev branch and invokes `createViteServer(...)` instead of serving `dist/`.
- `package.json:10` also defines `"preview": "vite preview"`, which previews the Vite build only without the Express backend.

### Port & Request Parsing
- `server.ts:75, 78, 841` reads `Number(process.env.PORT) || 3000` and binds to `'0.0.0.0'`.
- `server.ts:82-90` listens for `EADDRINUSE` and recursively retries on `port + 1`.
- `server.ts:93` registers `app.use(express.json({ limit: '15mb' }))`.
- `public/udhaarai-logo-icon.png` is referenced at `/udhaarai-logo-icon.png` (`index.html:6`), and `src/assets/udhaarai-logo-icon.png` is bundled by Vite via import in `src/components/Navbar.tsx:15`.

---

## 2. API Routes (`server.ts`)

| Method & Path | Request Body | Response Shape | External Services | Failure Behavior |
|---|---|---|---|---|
| `GET /api/health` (`server.ts:109-118`) | None | `{ status: 'ok', service: string, version: '2.0.0', aiConfigured: boolean, activeLoansCount: number, timestamp: string }` | None (reads `!!ai` and `activeLoansStore.size`) | No `try/catch`; synchronous JSON response. |
| `POST /api/parse-statement` (`server.ts:121-207`) | `{ rawText: string }` (plus optional `Authorization: Bearer <token>` header) | **200**: `{ success: true, transactionCount: number, transactions: ParsedTxn[] (max 500), analytics: ParsedAnalytics, creditScoreEstimate: number, underwriting: UnderwritingMetrics, savedReport: object \| null, scoringEngine: 'ml-logistic-regression' \| 'rules-engine-fallback' }` | `supabaseAdmin.auth.getUser` (`supabaseAdmin.ts:26`); Supabase `cashflow_reports` insert (`server.ts:149-170`) and `transactions` insert (`server.ts:178-189`) when `merchantId && supabaseAdmin` | `400` if `rawText` missing/blank (`server.ts:125-127`). `422` if `< 5` parsed rows (`server.ts:130-135`). `cashflow_reports` insert error is logged (`server.ts:173-175`) and returns `200` with `savedReport: null`; `transactions` insert error is unchecked. Uncaught errors return `500` `{ success: false, error }`. |
| `POST /api/parse-pdf-statement` (`server.ts:211-314`) | `{ fileBase64: string }` (plus optional `Authorization: Bearer <token>` header) | **200**: Same shape as `POST /api/parse-statement` (`server.ts:295-304`) | `pdf-parse` (`PDFParse`, `server.ts:229-230`); `supabaseAdmin.auth.getUser`; Supabase `cashflow_reports` insert (`server.ts:251-272`) and `transactions` insert (`server.ts:280-291`) when `merchantId && supabaseAdmin` | `400` if `fileBase64` missing/non-string or bytes empty / lack `%PDF-` header (`server.ts:216-224`). `413` if decoded bytes `> 8 MB` (`server.ts:225-227`). `422` if `< 5` parsed rows (`server.ts:232-237`). Same Supabase error handling as `/api/parse-statement`. Any thrown error (including PDF parse failures) returns `422` `{ success: false, error }`; `finally` calls `parser?.destroy()` (`server.ts:311-313`). |
| `GET /api/my-latest-report` (`server.ts:317-400`) | None (reads `Authorization: Bearer <token>` header) | **200** (unauthenticated or no `supabaseAdmin`): `{ success: true, report: null, loan: null }` (`server.ts:320-322`). **200** (authenticated): `{ success: true, report: object \| null, loan: object \| null, skimEvents: object[] }` (`server.ts:395`) | `supabaseAdmin.auth.getUser`; Supabase `cashflow_reports` select & conditional backfill update (`server.ts:324-356`), `loans` select & conditional reconciliation update (`server.ts:358-393`), `skim_events` select up to 100 rows (`server.ts:367-374`) | Supabase `{ error }` fields on individual queries are not checked. Uncaught exceptions return `500` `{ success: false, error }`. |
| `POST /api/underwrite` (`server.ts:403-460`) | `{ monthlyInflow?, monthlyOutflow?, dailyTxnCount?, volatilityScore?, lowBalanceDays?, topCustomerConcentration?, category?, merchantName?, language? }` (all defaulted at `server.ts:406-415`) | **200**: `{ success: true, underwritingId: string, metrics: { monthlyInflow, monthlyOutflow, netMonthlyCashflow, savingsRate, eligibleAmount, interestRateMonthly, annualInterestRate: '13.8% p.a.', recommendedTenureMonths, recommendedSkimRate, riskTier, dailyTxnCount, lowBalanceDays, topCustomerConcentration, volatilityScore, creditScoreEstimate } }` | None | Uncaught exceptions return `500` `{ error }` (`server.ts:456-459`). |
| `POST /api/explain` (`server.ts:463-571`) | `{ merchantName?, businessType?, language = 'English', analytics? }` (`server.ts:465`) | **200**: `{ success: true, data: { summary: string, keyHighlights: string[], audioTranscript: string }, engine: 'adaptive-vernacular-service' \| 'rules-engine-vernacular' }` | Google Gemini (`@google/genai`) via `ai.models.generateContent` (`server.ts:494-498`) if `GEMINI_API_KEY` is configured | Falls back to deterministic `rules-engine-vernacular` (`server.ts:510-566`) if `ai` is `null`, models throw, or response JSON lacks `summary` and `keyHighlights`. Uncaught errors return `500` `{ error }` (`server.ts:567-570`). |
| `POST /api/loan/disburse` (`server.ts:574-662`) | `{ merchantName?, shopName?, lenderName?, disbursedAmount?, tenureMonths?, interestRateMonthly?, skimPercentage?, analytics? }` (defaults at `server.ts:582-589`, plus `Authorization` header) | **200**: `{ success: true, loan: { ...StoredLoan, dbLoanId: string \| null } }` (`server.ts:655-658`) | `supabaseAdmin.auth.getUser`; Supabase `loans` insert (`server.ts:635-652`) when `merchantId` is truthy. Always stores in in-memory `activeLoansStore` (`server.ts:631`) | `401` `{ error: 'Sign in is required to create a loan.' }` if `supabaseAdmin && !merchantId` (`server.ts:577-579`). Supabase insert `{ error }` is not checked (`dbLoanId` becomes `null`). Uncaught errors return `500` `{ error }`. |
| `POST /api/repayment/skim` (`server.ts:665-801`) | `{ loanId?, dbLoanId?, incomingAmount = 500, customerName?, customerVpa?, skimRatePercent = 6.0, repaymentType = 'AUTO_SKIM' }` (plus `Authorization` header when `dbLoanId` is sent) | **200**: `{ success: true, event: 'INCOMING_UPI_SKIM_SETTLED', timestamp: string, split: { incomingCustomerPayment, autoSkimDeduction, netMerchantBankSettled, skimRatePercent, loanBalanceAfter }, skimEvent: object, loan: { amountRepaid, outstandingBalance, status: 'ACTIVE' \| 'SETTLED' } }` (`server.ts:784-797`) | `supabaseAdmin.auth.getUser` and Supabase `loans` select/update + `skim_events` insert when `dbLoanId` is truthy (`server.ts:721-778`). Updates in-memory `activeLoansStore` if `loanId` matches (`server.ts:690-719`) | `400` if `incomingAmount <= 0` / non-finite or `skimRatePercent` outside `0..100` (`server.ts:677-682`). `401` if `dbLoanId` sent and `supabaseAdmin && !merchantId` (`server.ts:723-725`). If `dbLoanId` is sent while `supabaseAdmin` is `null`, `supabaseAdmin.from(...)` throws `TypeError` (`500`). `404` if no matching loan found (`server.ts:780-782`). Supabase `{ error }` fields are unchecked. |
| `GET /api/stream/random-tx` (`server.ts:804-821`) | None | **200**: `{ success: true, transaction: { name: string, vpa: string, amt: number } }` | None (picks randomly from 8 hardcoded entries at `server.ts:805-814`) | No `try/catch`; static array lookup. |

---

## 3. Gemini (`@google/genai`) Usage

`@google/genai` is imported and called in **one** place in the repository: `server.ts`. (Note: `README.md:13, 47` states Gemini is used for memo parsing as well, but `statementParser.ts` uses only local regex/keyword rules and never calls Gemini.)

- **Client initialization**: `server.ts:4, 96-106` creates `new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } })` only when `process.env.GEMINI_API_KEY` is truthy; otherwise `ai` is `null`.
- **Call site**: `POST /api/explain` route handler in `server.ts:467-508`.
  - Tries `candidateModels = ['gemini-2.0-flash', 'gemini-1.5-flash']` sequentially (`server.ts:491-507`), calling `ai.models.generateContent({ model: modelName, contents: prompt, config: { responseMimeType: 'application/json' } })` (`server.ts:494-498`).
- **Prompt summary** (`server.ts:468-489`):
  - Instructs the model as UdhaarAI's credit underwriting assistant for small Indian informal retail businesses to explain the cashflow underwrite for `merchantName` running `businessType` in `language` (requesting colloquial vernacular terms for Hindi and simple direct vocabulary for others).
  - Embeds `analytics` fields (`avgMonthlyIncome`, `avgMonthlyExpenses`, `volatilityScore`, `volatilityLabel`, `topCustomerConcentration`, `eligibleAmount`, `interestRate`, `skimRate`), substituting hardcoded defaults (`85,000`, `51,200`, `14.2%`, `Low Risk`, `8.4%`, `1,50,000`, `1.15%`, `6%`) if omitted.
  - Asks for a warm summary, 3 bullet highlights, and a short spoken voice transcript for Soundbox/speech audio.
- **Expected JSON shape** (`server.ts:484-489, 500-501`):
  ```json
  {
    "summary": "...",
    "keyHighlights": ["...", "...", "..."],
    "audioTranscript": "..."
  }
  ```
  Validated via `const parsed = JSON.parse(response.text || '{}');` and `if (parsed && (parsed.summary || parsed.keyHighlights))`.
- **Deterministic fallback trigger**:
  1. Server-side (`server.ts:467, 504-566`): Triggered when `ai` is `null` (no `GEMINI_API_KEY`), or when both `gemini-2.0-flash` and `gemini-1.5-flash` throw an error / return invalid JSON (caught by `catch (modelErr) { continue; }` at `server.ts:504-506`), or when `parsed` lacks both `summary` and `keyHighlights`. Execution falls through to the template-based `rules-engine-vernacular` block (`server.ts:510-566`), which generates copy for English, Hindi, Tamil, Bengali, or Marathi.
  2. Client-side (`src/services/api.ts:73-115, 186-193, 225-268`): `apiService.generateFullReport` pre-populates `report.explanation` using `buildDataDerivedExplanation(...)` and keeps it if the `fetch('/api/explain')` call fails or returns non-OK. Note that `src/components/CashflowReportScreen.tsx:49-51` ignores `report.explanation` and always renders `buildDataDerivedExplanation(report, selectedLanguage)` directly.

---

## 4. Supabase Usage & Demo Mode Detection

### Server-side Supabase (`supabaseAdmin.ts` and `server.ts`)
- `supabaseAdmin.ts:6-14` reads `process.env.SUPABASE_URL?.trim()` and `process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()`. If both are non-empty, it creates `supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } })`; otherwise `supabaseAdmin = null`.
- `getMerchantIdFromRequest(authHeader?)` (`supabaseAdmin.ts:16-32`) returns `null` if `authHeader` does not start with `'Bearer '` or `!supabaseAdmin`; otherwise it calls `supabaseAdmin.auth.getUser(token)` and returns `data.user.id` (or `null` on error).
- Routes in `server.ts` using `supabaseAdmin`:
  - `POST /api/parse-statement` (`server.ts:123, 148-191`): inserts into `cashflow_reports` and `transactions` if `merchantId && supabaseAdmin`.
  - `POST /api/parse-pdf-statement` (`server.ts:214, 250-293`): inserts into `cashflow_reports` and `transactions` if `merchantId && supabaseAdmin`.
  - `GET /api/my-latest-report` (`server.ts:319-393`): selects/updates `cashflow_reports`, selects/updates `loans`, selects `skim_events` (returns `{ success: true, report: null, loan: null }` early if `!merchantId || !supabaseAdmin`).
  - `POST /api/loan/disburse` (`server.ts:576-579, 634-653`): returns `401` if `supabaseAdmin && !merchantId`; inserts into `loans` if `merchantId`.
  - `POST /api/repayment/skim` (`server.ts:721-778`): when `dbLoanId` is provided, returns `401` if `supabaseAdmin && !merchantId`, then selects/updates `loans` and inserts into `skim_events`.

### Client-side Supabase (`src/lib/supabaseClient.ts`, `src/hooks/useAuth.ts`, `src/services/api.ts`, `src/App.tsx`)
- `src/lib/supabaseClient.ts:3-14`:
  - Reads `import.meta.env.VITE_SUPABASE_URL || ''` and `import.meta.env.VITE_SUPABASE_ANON_KEY || ''`.
  - Exports `isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)` (`src/lib/supabaseClient.ts:6`).
  - Calls `createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })` unconditionally (`src/lib/supabaseClient.ts:8-14`). **UNSURE** whether `@supabase/supabase-js` `^2.112.3` throws at module load if `supabaseUrl` is `''` (observed in code: no guard around `createClient`).
- `src/hooks/useAuth.ts`:
  - `useEffect` (`src/hooks/useAuth.ts:83-102`): if `isSupabaseConfigured`, calls `supabase.auth.getSession()`, subscribes to `supabase.auth.onAuthStateChange(...)`, and loads the profile via `supabase.from('merchants').select('*').eq('id', userId).single()` (`src/hooks/useAuth.ts:68-81`), wrapped in `withAuthTimeout` (8,000 ms, `src/hooks/useAuth.ts:11-31`).
  - `signIn` (`src/hooks/useAuth.ts:104-116`): calls `supabase.auth.signInWithPassword`.
  - `signUp` (`src/hooks/useAuth.ts:118-152`): calls `supabase.auth.signUp` with user metadata (`name`, `shop_name`, `category`, `city`, `state`, `vpa`).
  - `updateProfile` (`src/hooks/useAuth.ts:154-181`): updates `merchants` row for `state.merchant.id`.
  - `signOut` (`src/hooks/useAuth.ts:183-191`): calls `supabase.auth.signOut()`.
- `src/services/api.ts:4, 6-13`: `authHeaders()` calls `supabase.auth.getSession()` to attach `Authorization: Bearer <access_token>` to `/api/parse-statement`, `/api/parse-pdf-statement`, `/api/loan/disburse`, `/api/repayment/skim`, and `/api/my-latest-report`.
- `src/App.tsx:30, 250`: imports `isSupabaseConfigured` for `handleResetDemo` (which is unused).

### How Demo Mode Is Decided
- **Frontend**: Decided strictly by `isSupabaseConfigured` in `src/lib/supabaseClient.ts:6` (`Boolean(VITE_SUPABASE_URL && VITE_SUPABASE_ANON_KEY)`). When `false`, `useAuth` (`src/hooks/useAuth.ts:84-87`) skips all Supabase auth calls and sets `{ merchant: DEMO_MERCHANT, loading: false, isAuthenticated: true }` (`DEMO_MERCHANT` at `src/hooks/useAuth.ts:33-46`). `signIn`, `signUp`, and `signOut` are no-ops/demo-reset (`src/hooks/useAuth.ts:105-107, 128-130, 184-187`), `updateProfile` returns `{ success: false, error: 'Not signed in.' }` (`src/hooks/useAuth.ts:155-157`), and `App.tsx:67-86, 201-205` persists report/loan state in `localStorage` under `udhaarai-state:demo-merchant`.
- **Backend**: Decided independently by `supabaseAdmin === null` (`supabaseAdmin.ts:11-14`, when `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing/empty). When `null`, `getMerchantIdFromRequest` returns `null`, Supabase reads/writes are bypassed, `/api/loan/disburse` skips the `401` check and uses `activeLoansStore` (`server.ts:71, 631`), and `/api/repayment/skim` operates on `activeLoansStore` when `loanId` is provided without `dbLoanId`.

---

## 5. Credit Scoring Model (`mlScorer.ts`, `ml_weights.json`, `statementParser.ts`, `server.ts`)

### Expected Features in Order (`mlScorer.ts:53-69`, `ml_weights.json:2`)
`ml_weights.json:2` defines `"featureOrder": ["savingsRate", "volatilityScore", "lowBalanceDays", "topCustomerConcentration"]`:
1. `savingsRate`: `(m.avgMonthlyIncome - m.avgMonthlyExpenses) / m.avgMonthlyIncome` when `m.avgMonthlyIncome > 0`, else `0` (`mlScorer.ts:53-54`). Unlike the rules fallback (`statementParser.ts:437`), this is not clamped at `0`.
2. `volatilityScore`: `m.volatilityScore` (coefficient of variation of monthly inflows in `%`, `statementParser.ts:346-350`).
3. `lowBalanceDays`: `m.lowBalanceDays` (count of distinct dates where simulated running end-of-day balance, starting from `openingBalance = 5000`, falls below `LOW_BALANCE_THRESHOLD = 1000`, `statementParser.ts:374-386`).
4. `topCustomerConcentration`: `m.topCustomerConcentration` (percentage of total `CUSTOMER_QR_INFLOW` attributed to the single highest-value counterparty, `statementParser.ts:355-371`).

### Structure of `ml_weights.json` (`ml_weights.json:1-10`)
- `featureOrder`: `string[4]` — feature names listed above.
- `scalerMean`: `number[4]` — `[0.14843399247102626, 16.130335647878898, 4.0213125, 28.490025026238342]`
- `scalerScale`: `number[4]` — `[0.14924402885559127, 11.421770585120168, 1.998870500393709, 15.950045412573674]`
- `coefficients`: `number[4]` — `[-0.41077517814945075, 0.37954318573669704, 0.16105911240308488, 0.18937028126217142]`
- `intercept`: `number` — `-0.0950607772710059`
- `trainedOn`: `string` — description of synthetic training dataset
- `testAUC`: `number` — `0.669`
- `testAccuracy`: `number` — `0.631`

### Score Calculation & Fallback
- `computeMlCreditScore` (`mlScorer.ts:44-87`) standardizes each feature `x[i] = (value - scalerMean[i]) / scalerScale[i]`, computes `z = intercept + sum(x[i] * coefficients[i])`, computes `defaultProbability = 1 / (1 + Math.exp(-z))`, and maps to `[300, 900]` via `Math.round(Math.min(900, Math.max(300, 900 - defaultProbability * 600)))` (`mlScorer.ts:75`).
- `computeCreditScoreWithEngine` (`statementParser.ts:413-427`) calls `computeMlCreditScore` and falls back to `computeCreditScore` (`statementParser.ts:430-446`) if an error is thrown.
- **Route usage discrepancy**: Only `/api/parse-statement` (`server.ts:138`) and `/api/parse-pdf-statement` (`server.ts:240`) call `computeCreditScoreWithEngine`. Both `/api/underwrite` (`server.ts:427`) and `/api/loan/disburse` (`server.ts:600`) call `computeCreditScore(...)` (the deterministic rules formula) directly, bypassing `mlScorer.ts`.

### Mapping from Score to Offer Terms (`server.ts:12-38`)
The credit score is **not** used to compute eligible amount, interest rate, tenure, or skim rate. `computeUnderwriting` (`server.ts:12-38`, used by `/api/parse-statement`, `/api/parse-pdf-statement`, `/api/my-latest-report` backfill, and `/api/underwrite`) takes only `{ monthlyInflow, monthlyOutflow, volatilityScore, lowBalanceDays }`:
- `eligibleAmount` (`server.ts:21-23`): `baseCreditCapacity = Math.round((monthlyInflow * 1.75) / 10000) * 10000`; `volatilityDiscount = Math.max(0.75, 1 - volatilityScore / 100)`; `eligibleAmount = Math.max(25000, Math.round((baseCreditCapacity * volatilityDiscount) / 5000) * 5000)`.
- `interestRateMonthly` (`server.ts:25`): hardcoded `1.15` (`1.15%` per month).
- `recommendedTenureMonths` (`server.ts:26`): hardcoded `9` months.
- `recommendedSkimRate` (`server.ts:24`): `5.0` if `monthlyInflow > 120000`, `6.0` if `monthlyInflow > 80000`, else `7.0`.
- `riskTier` (`server.ts:27`): `'Tier 1 (Prime Informal)'` if `volatilityScore < 16 && lowBalanceDays <= 2`, else `'Tier 2 (Standard)'`.

### Provenance of `ml_weights.json`
- `mlScorer.ts:2-7` states the file was `"produced by train_credit_model.py"` and `"trained on synthetic data structured around published credit-risk relationships ... not real loan-outcome data"`.
- `ml_weights.json:7` states `"synthetic MSME cashflow data (20k samples), structured on published credit-risk relationships (savings rate, income volatility, low-balance frequency, customer concentration). No real loan-outcome data was available at prototype stage."`
- **`train_credit_model.py` does not exist in the repository**, so I **cannot** verify from code how the synthetic data was generated, how labels were assigned, or what exact training pipeline/hyperparameters produced these weights.

---

## 6. Audio (`soundboxAudio.ts` & Vernacular TTS)

### Soundbox Chime & Payment Announcement (`src/services/soundboxAudio.ts`)
- `SoundboxAudioService.getAudioContext()` (`src/services/soundboxAudio.ts:6-15`) lazily instantiates a singleton `window.AudioContext` (or `webkitAudioContext`) and resumes it if suspended.
- `SoundboxAudioService.playChime()` (`src/services/soundboxAudio.ts:20-64`) synthesizes a two-note bell chime using Web Audio API `OscillatorNode` (sine wave) and `GainNode`:
  - First tone: `880 Hz` -> `1046.5 Hz` over `0.08s`, gain `0.3` -> `0.001` over `0.35s`.
  - Second tone: starts at `+0.12s`, `1318.5 Hz` -> `1567.98 Hz` at `+0.2s`, gain `0.25` -> `0.001` over `0.55s`.
  - Resolves after `350 ms`; catches AudioContext errors silently.
- `SoundboxAudioService.announcePayment(amount, languageCode = 'hi', brandName = 'UdhaarAI Soundbox')` (`src/services/soundboxAudio.ts:69-114`):
  - Awaits `playChime()`.
  - Checks `window.speechSynthesis`, cancels any queued speech, constructs a localized payment string, selects a `SpeechSynthesisUtterance` (`rate = 1.05`, `pitch = 1.05`), matches `getVoices()` by 2-letter language prefix (`lang.slice(0, 2)`), and calls `window.speechSynthesis.speak(utterance)`.
  - Triggered by `apiService.processSkimPayment` (`src/services/api.ts:356-358`) when `playAudioNotification` is true (toggled in `src/components/RepaymentDashboard.tsx:49, 240-250`).

### Vernacular Report Explanation TTS (`src/services/api.ts:399-463`)
- `apiService.speakText(text, languageCode = 'hi', onStart, onEnd, onError, fallbackText?)` (`src/services/api.ts:399-458`):
  - Uses browser-native `window.speechSynthesis` (`SpeechSynthesisUtterance`, `rate = 0.95`, `pitch = 1.0`). No server-side or external TTS API is used.
  - Cancels active speech, picks a voice matching exact `targetLang` or its 2-letter prefix (`console.warn` and system default voice if none found, `src/services/api.ts:430-437`).
  - If `getVoices().length === 0`, waits for `window.speechSynthesis.onvoiceschanged` before speaking (`src/services/api.ts:450-457`).
  - Triggered by the speaker button in `src/components/CashflowReportScreen.tsx:53-68`, stopped via `apiService.stopSpeech()` (`src/services/api.ts:459-463`) and on unmount (`src/components/CashflowReportScreen.tsx:70-74`).

### Supported Languages
5 languages across `src/types.ts:1`, `src/data/mockData.ts:3-9`, `src/services/api.ts:87-114, 414-420`, `src/services/soundboxAudio.ts:85-100`, and `server.ts:511-556`:
- `en` (`en-IN` — English)
- `hi` (`hi-IN` — Hindi)
- `ta` (`ta-IN` — Tamil)
- `bn` (`bn-IN` — Bengali)
- `mr` (`mr-IN` — Marathi)

---

## 7. Risks

### Hardcoded URLs, Headers & Values
- `server.ts:102`: Hardcoded `'User-Agent': 'aistudio-build'` header on `GoogleGenAI`.
- `server.ts:445`: `/api/underwrite` hardcodes `annualInterestRate: '13.8% p.a.'` regardless of computed or requested rate.
- `server.ts:520, 529, 531, 537, 545, 553`: `/api/explain` vernacular rules fallback hardcodes `6%` skim rate in its text templates instead of interpolating `analytics?.skimRate`, and defaults missing `avgMonthlyIncome` / `eligibleAmount` to `85000` / `150000`.
- `server.ts:584`, `src/components/LoanOfferScreen.tsx:44`, `src/data/mockData.ts:363-367`: Hardcoded lender names (`Northern Arc Capital`, `Tata Capital Financial`, `DMI Finance Private Ltd`) and RBI registration strings.
- `server.ts:805-814`, `src/services/api.ts:388-392`: Hardcoded simulated customer names, VPAs, and amounts.
- `src/data/mockData.ts:439`: Hardcoded sample S3 URI `s3://udhaar-audio/narration_hi_ramesh.mp3` inside `BACKEND_ARCHITECTURE_SPEC` (UI display text only).
- `.env.example`: Empty file (0 bytes); documents none of the environment variables read by the app (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `PORT`, `NODE_ENV`).
- No hardcoded API keys or secrets were observed in the audited source files.

### Missing Input Validation
- `POST /api/underwrite` (`server.ts:405-433`): Accepts `monthlyInflow`, `monthlyOutflow`, `volatilityScore`, `lowBalanceDays`, `topCustomerConcentration`, `dailyTxnCount` without numeric/finite/non-negative checks.
- `POST /api/explain` (`server.ts:465, 511-514`): Does not validate that `language` is a string (`language.toLowerCase()` throws `TypeError` on non-string values); interpolates `merchantName` and `businessType` directly into the Gemini prompt (`server.ts:469-470`).
- `POST /api/loan/disburse` (`server.ts:581-608`): Does not validate `disbursedAmount`, `tenureMonths`, `interestRateMonthly`, or `skimPercentage` (accepts negative, zero, or `NaN` values, and any arbitrary `disbursedAmount` without verifying against the merchant's underwritten `eligibleAmount`).
- `POST /api/repayment/skim` (`server.ts:667-778`): Validates `incomingAmount` and `skimRatePercent`, but does not validate `repaymentType` (any value other than `'DIRECT_REPAYMENT'` defaults to `'AUTO_SKIM'`), `loanId`, `dbLoanId`, `customerName`, or `customerVpa`, and does not reject payments against an already `CLOSED` / `0`-balance loan.
- `src/lib/supabaseClient.ts:8`: Calls `createClient(supabaseUrl, supabaseAnonKey, ...)` unconditionally even when `supabaseUrl` and `supabaseAnonKey` are empty strings (`''`). **UNSURE** whether `@supabase/supabase-js` `^2.112.3` throws at import time on empty strings.

### Missing Error Handling & Concurrency / Consistency Issues
- `server.ts:721-731` (`/api/repayment/skim`): If `dbLoanId` is sent when `supabaseAdmin` is `null`, `if (supabaseAdmin && !merchantId)` is skipped and `supabaseAdmin.from('loans')` throws `TypeError` (`500`).
- `server.ts:178-190, 280-292, 324-393, 635-653, 731-756`: Supabase `{ error }` responses on `transactions` inserts, `my-latest-report` queries/updates, `loans` insert in `/api/loan/disburse`, and `loans` update / `skim_events` insert in `/api/repayment/skim` are unchecked.
- `server.ts:731-745`: `/api/repayment/skim` performs a non-atomic read-then-update on `loans.amount_repaid` and `loans.outstanding_balance`, creating a lost-update race under concurrent requests.
- `src/hooks/useAuth.ts:154-181`: `updateProfile` does not wrap the Supabase query in `withAuthTimeout` or `try/catch`.
- `src/components/RepaymentDashboard.tsx:108-125`: Live stream `useEffect` includes `activeLoan` in its dependency array (recreating the `4500 ms` `setInterval` on every payment) and does not guard against overlapping in-flight `processPayment` calls.
- `src/App.tsx:289` vs `src/components/Navbar.tsx:17-39`: `App.tsx` passes `onOpenEditProfile` to `Navbar`, which destructures it at `Navbar.tsx:52`, but `NavbarProps` (`Navbar.tsx:17-39`) does not declare `onOpenEditProfile`. Also `src/App.tsx:1-14` declares `interface AuthMerchant` above `import` statements.
- `src/components/LoanOfferScreen.tsx:60`: `Math.round(totalRepayable / estDailySkim)` can divide by zero (`Infinity` / `NaN`) if `estDailySkim` is `0` (not currently rendered).

### Upload Size Limits
- `server.ts:93`: `express.json({ limit: '15mb' })` caps all JSON request bodies at 15 MB.
- `POST /api/parse-pdf-statement` (`server.ts:225-227`) enforces an explicit `8 MB` limit on decoded PDF bytes (`413`), matching the client check at `src/components/UploadScreen.tsx:189`.
- `POST /api/parse-statement` (`server.ts:121-207`) has no row-count or line-count limit beyond the 15 MB JSON body cap (it returns up to 500 transactions in the response at `server.ts:196`, but parses and inserts all rows into Supabase).

### Linux / AWS Production Server Compatibility
- **`NODE_ENV=production` missing in `npm run start`** (`package.json:9`, `server.ts:824`): Running `npm run start` without `NODE_ENV=production` causes `dist/server.cjs` to run `createViteServer` in dev middleware mode instead of serving `dist/` static files.
- **Runtime `vite` dependency**: Because `esbuild` uses `--packages=external` (`package.json:8`) and `server.ts:3` imports `vite` at top level, `vite` must be present in `node_modules` at runtime (not pruned via `npm prune --omit=dev`, though `vite` is currently in both `dependencies` and `devDependencies` at `package.json:29, 39`).
- **Auto-incrementing port on `EADDRINUSE`** (`server.ts:82-87`): Retrying `port + 1` silently instead of exiting can misalign the listening port from an AWS target group / reverse proxy health check.
- **In-memory loan state** (`activeLoansStore`, `server.ts:71`): Stored in single-process memory; lost on restart and not shared across multiple processes/instances behind a load balancer.
- **`process.cwd()` relative paths** (`server.ts:834`, `mlScorer.ts:27`): `dist/` and `ml_weights.json` are resolved from `process.cwd()`. Launching `node dist/server.cjs` from any directory other than the repo root will fail to locate `dist/` and `ml_weights.json`.
- **`package.json:11` `"clean": "rm -rf dist server.js"`**: Uses Unix `rm -rf` (works on Linux, fails on Windows `cmd`/PowerShell).
- **No CORS headers or `trust proxy` configuration**: Works only when frontend and API share the same origin.
- **Browser TTS voice availability**: Linux/desktop/mobile browsers without local `hi-IN`, `ta-IN`, `bn-IN`, or `mr-IN` speech synthesis voices silently fall back to the default system voice (`src/services/api.ts:435-437`, `src/services/soundboxAudio.ts:108-111`).

### Localhost Dependencies
- No hardcoded `localhost` or `127.0.0.1` URLs exist in `server.ts`, `vite.config.ts`, or `src/`. All frontend API calls in `src/services/api.ts` use relative `/api/...` paths. (Only `README.md:113` mentions `http://localhost:3000`.)

---

## 8. Dead Code and Unused Dependencies

### Dependencies in `package.json`
- `canvas-confetti` (`^1.9.4`, `package.json:20`) and `@types/canvas-confetti` (`^1.9.0`, `package.json:18`): Unused anywhere in the codebase.
- `autoprefixer` (`^10.4.21`, `package.json:34`): Unused; no `postcss.config.*` exists and Tailwind v4 is loaded via `@tailwindcss/vite` (`vite.config.ts:1, 8`).
- `vite` (`^6.2.3`) is duplicated in both `dependencies` (`package.json:29`) and `devDependencies` (`package.json:39`).
- `@tailwindcss/vite` (`package.json:17`) and `@vitejs/plugin-react` (`package.json:19`) are in `dependencies` rather than `devDependencies` (only needed by Vite build or if `server.ts` runs in non-production mode).

### Dead Code & Unused Symbols / Imports
- `src/components/OnboardingScreen.tsx` and the `currentScreen === 'onboarding'` branch + `handleQuickDemo` in `src/App.tsx:221-229, 345-362`: `currentScreen` starts at `'upload'` (`src/App.tsx:43`) and no UI action ever sets it to `'onboarding'`.
- `handleResetDemo` in `src/App.tsx:244-253`: Defined, never called.
- `interface AuthMerchant` in `src/App.tsx:1-14`: Duplicate declaration (also exported in `src/types.ts:34-47`), unused in `src/App.tsx`.
- `MOCK_ACTIVE_LOAN` in `src/data/mockData.ts:369-389`: Exported, never imported.
- `localCreditScoreFallback` in `src/services/api.ts:53-67`: Defined, never called.
- `totalInterest` / `totalRepayable` in `apiService.disburseLoan` (`src/services/api.ts:292-293`): Computed, never used.
- `currentLoanBalance` parameter in `apiService.processSkimPayment` (`src/services/api.ts:331`): Never used in function body.
- `fallbackText` parameter in `apiService.speakText` (`src/services/api.ts:405`): Passed from `src/components/CashflowReportScreen.tsx:65`, never used in function body.
- `estDaysToRepay` in `src/components/LoanOfferScreen.tsx:60`: Computed, never rendered.
- `category`, `merchantName`, `language` in `POST /api/underwrite` (`server.ts:412-414`): Destructured from `req.body`, never used.
- Initial `announcement` string using `brandName` in `SoundboxAudioService.announcePayment` (`src/services/soundboxAudio.ts:82`): Immediately overwritten by `if / else if / else` (`src/services/soundboxAudio.ts:85-100`).
- `selectedLanguage` prop in `src/components/UploadScreen.tsx:32`: Destructured, never used.
- Unused imports:
  - `src/components/ArchitectureModal.tsx:4, 6, 9, 13`: `Code2`, `Server`, `Sparkles`, `Zap`
  - `src/components/CashflowReportScreen.tsx:5, 11, 12, 24`: `VolumeX`, `Sparkles`, `Info`, `UPITransaction`
  - `src/components/LoanOfferScreen.tsx:5-19`: `ShieldCheck`, `CheckCircle2`, `Percent`, `Calendar`, `Zap`, `Info`, `ChevronUp`, `Lock`, `QrCode`, `FileCheck2`, `Coins`
  - `src/components/OnboardingScreen.tsx:5, 6, 10, 11`: `ShieldCheck`, `Percent`, `Zap`, `Sparkles`
  - `src/components/RepaymentDashboard.tsx:4, 6-8, 10, 12-17, 21, 23, 27`: `ShieldCheck`, `Percent`, `QrCode`, `ArrowRight`, `TrendingUp`, `CreditCard`, `Building2`, `Calendar`, `Clock`, `ArrowDownLeft`, `ArrowUpRight`, `Radio`, `Play`, `SoundboxAudioService`
