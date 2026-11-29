# UdhaarAI — Cashflow Underwriting & Auto-Skim Repayment Prototype

UdhaarAI is an interactive web prototype that converts raw UPI/bank statements (CSV, TXT, or text-based PDF) into structured cashflow analytics, a synthetic cashflow-readiness score, a simulated micro-credit offer, vernacular explanations (with Amazon Polly audio for English and Hindi), and a simulated Auto-Skim QR repayment dashboard.

> **Responsible Use Notice:** All demo merchants, statements, credit scores, and loan offers in this repository are **synthetic demonstrations only**. UdhaarAI **is not a lender, NBFC, or bank**, does not disburse real funds, and its ML readiness score has **not** been validated on real loan repayment data.

---

## The Problem

Many micro and small retail merchants in India operate with irregular daily sales rather than salaried payslips or formal audited books, which makes traditional collateral-backed or bureau-heavy credit assessment a poor fit (`[SOURCE NEEDED]` for formal MSME credit gap statistics). When repayment requires rigid fixed monthly EMIs, a few slow business days can trigger missed-payment penalties even for an otherwise healthy shop.

UdhaarAI explores two ideas to address this workflow:
1. **Cashflow-first underwriting (rule-gated + simulated):** Evaluates data sufficiency (`>= 3` months, `>= 30` non-personal credits) and financial readiness (`avgMonthlyIncome >= ₹15,000`, positive net monthly cashflow `> ₹0`, `<= 8` low-balance days per month, `<= 60%` top-customer concentration) via `computeEligibility` before generating a **simulated** loan offer (`Partner lender (simulated)`). Explanations are provided in plain vernacular language (`en`, `hi`, `ta`, `bn`, `mr`).
2. **Flexible Auto-Skim repayment (simulated):** Deducts a small configurable percentage from each incoming QR payment instead of charging a fixed monthly EMI.

### Underwriting Gates & Thresholds (`server/underwriting/eligibility.ts`)
- **Data Sufficiency Gates** *(failure returns `NEEDS_MORE_DATA`, taking precedence over financial gates)*:
  - `monthsCovered >= 3` (`TOO_FEW_MONTHS`)
  - `creditCount >= 30` non-personal credit transactions (`TOO_FEW_CREDITS`)
- **Financial Readiness Gates** *(failure returns `NOT_YET`)*:
  - `avgMonthlyIncome >= ₹15,000` (`LOW_INFLOW`)
  - `avgMonthlyIncome - avgMonthlyExpenses > ₹0` (`NEGATIVE_CASHFLOW`)
  - `lowBalanceDays / monthsCovered <= 8` per month (`TOO_MANY_LOW_BALANCE_DAYS`)
  - `topCustomerConcentration <= 60%` (`CUSTOMER_CONCENTRATION`)
- **Server-Side Enforcement:** Passing all 6 gates returns `ELIGIBLE` and a simulated offer from `Partner lender (simulated)`. Calling `POST /api/loan/disburse` re-checks all 6 gates server-side and returns HTTP `409 NOT_ELIGIBLE` when `decision !== 'ELIGIBLE'`. The 300–900 ML readiness score (`mlScorer.ts`) is informational/analytical only and does not override eligibility gates.

---

## Implemented Architecture

```mermaid
flowchart LR
    U["Merchant Browser (React 19 + Vite SPA)"] -->|HTTPS| CF["Amazon CloudFront (CachingDisabled on /api/*)"]
    CF -->|HTTP :80| NX["Amazon EC2 AL2023: nginx Reverse Proxy"]
    NX -->|HTTP :3000| API["Node 20 Express API (helmet, CORS, rate-limit, zod, pino)"]

    API -->|Parse & Explain + redactPii| LLM{"LLM_PROVIDER"}
    LLM -->|bedrock| BR["Amazon Bedrock Converse API"]
    LLM -->|gemini| GM["Google Gemini API"]
    LLM -->|fallback / default| DET["Deterministic Rules Engine"]

    API -->|300-900 score| ML["Logistic Regression Scorer (mlScorer.ts + ml_weights.json)"]
    API -->|POST /api/speak en/hi| POLLY["Amazon Polly (Kajal Neural + SHA-256 LRU Cache)"]
    U -.->|ta / bn / mr or Polly 422/error| BTTS["Browser speechSynthesis Fallback"]

    API -->|DATA_STORE| DB{"Persistence Repository"}
    DB -->|memory default| MEM["InMemoryRepository"]
    DB -->|supabase| SUP["Supabase Postgres + Auth"]
    DB -->|dynamodb| DDB["Amazon DynamoDB (udhaarai-data single table, 7-day TTL)"]

    API -->|stdout JSON logs| CW["systemd journald -> CloudWatch Agent -> CloudWatch Logs"]
```

---

## AWS Services Used & Why

| Service | Role in UdhaarAI | Why Chosen |
|---|---|---|
| **Amazon CloudFront** | Terminates HTTPS, caches static SPA assets (`CachingOptimized`), and proxies `/api/*` with `CachingDisabled` and all HTTP methods forwarded. | Adds TLS termination without managing certificates on a single EC2 host and cleanly separates static asset caching from dynamic API routes. |
| **Amazon EC2 (AL2023)** | Single-host compute running `nginx` (`:80`) and Node.js 20 (`dist/server.cjs` via `systemd`) using an attached IAM role. | Keeps the Express SPA+API monolith simple to operate while providing temporary IAM role credentials without storing AWS keys on disk. |
| **Amazon Bedrock** | Optional LLM provider (`ConverseCommand`) for transaction memo categorization and vernacular underwriting explanations (`LLM_PROVIDER=bedrock`). | Keeps inference inside AWS using the EC2 IAM role while enforcing strict Zod JSON parsing and automatic fallback to deterministic rules. |
| **Amazon Polly** | Neural TTS (`Kajal` voice) via `POST /api/speak` for English (`en-IN`) and Hindi (`hi-IN`), backed by an in-memory SHA-256 LRU cache. | Provides clear Indian-accented neural speech for supported locales; returns HTTP `422` for `ta`, `bn`, `mr` so the client falls back cleanly to browser speech. |
| **Amazon DynamoDB** | Optional single-table store (`udhaarai-data`, `PAY_PER_REQUEST`, partitioned by `PK = MERCHANT#<id>`) when `DATA_STORE=dynamodb`. | Eliminates fixed database overhead and supports anonymous session persistence via an `HttpOnly` cookie with automatic 7-day TTL expiration. |
| **Amazon CloudWatch Logs** | Collects structured, PII-redacted `pino` JSON request logs from `udhaarai.service` via CloudWatch Agent (`udhaarai-app` log group). | Enables latency and 5xx metric filters without logging uploaded statement memos or auth headers. |
| **AWS IAM** | Instance role (`UdhaarAIEC2Role`) scoped in [deploy/iam-policy.json](deploy/iam-policy.json). | Avoids static `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` secrets on the server. |

---

## Sample Inputs (`samples/`)

Ready-to-upload CSV statements (same synthetic exports wired into the UI's synthetic merchant cards under `src/data/`):
- [samples/tea-stall.csv](samples/tea-stall.csv) — **Ramesh Chai & Bun Maska** (29 transactions: Hinglish `udhar wapsi`, dairy supply, commercial LPG, shop `kiraya`).
- [samples/vegetable-vendor.csv](samples/vegetable-vendor.csv) — **Sita Sabzi Mandi** (25 transactions: mandi wholesale purchases, PG hostel bulk scans, `thela` QR sales, godown rent).
- [samples/mobile-repair.csv](samples/mobile-repair.csv) — **Vikram Mobile Care** (24 transactions: repair jobs, spare-parts suppliers, MSEB electricity/broadband bills, own-account transfer).
- Additional 6-month synthetic export used by the UI sample runner: [src/data/sample-transaction-export.csv](src/data/sample-transaction-export.csv).

---

## Running Locally

### Prerequisites
- **Node.js 20 LTS** (pinned in [.nvmrc](.nvmrc)) and npm.
- **Python 3** with `scikit-learn`, `pandas`, and `numpy` (only needed to retrain [ml/train.py](ml/train.py)).

### 1. Install Dependencies
```bash
npm ci
```
*(Zero environment variables are required to run in local demo mode: `DATA_STORE` defaults to `memory` and `LLM_PROVIDER` defaults to `deterministic`.)*

### 2. Run Development Server
```bash
npm run dev
```
Starts the Express API and Vite middleware on `http://localhost:3000`.

### 3. Build & Run Production Bundle
```bash
npm run build
npm run start
```
Builds static assets into `dist/` and bundles [server.ts](server.ts) into `dist/server.cjs`, then starts the server on `http://0.0.0.0:3000`.

### 4. Type-Check & Unit Tests
```bash
npm run lint
npm test
```
Runs `tsc --noEmit` and Node's test runner (`tsx --test`) across ML parity/monotonicity tests, LLM provider/redaction tests, Polly TTS fallback/cache tests, and DynamoDB/InMemory repository unit tests.

### 5. Test an API Upload with `samples/`
```bash
curl -sS http://127.0.0.1:3000/api/health
```
```bash
curl -sS -X POST http://127.0.0.1:3000/api/underwrite \
  -H "Content-Type: application/json" \
  -d '{"monthlyInflow":85000,"monthlyOutflow":61200,"volatilityScore":18.2,"lowBalanceDays":4,"topCustomerConcentration":31}'
```

---

## Running Evaluation & Retraining ML Weights

### Statement Parsing Evaluation Harness
Add labelled rows to [eval/labelled_statements.csv](eval/labelled_statements.csv) (keeping `EXAMPLE_*` prefix rows as templates, which the harness automatically excludes) and run:
```bash
npm run eval
```
Outputs metrics and per-row diffs to [eval/results.json](eval/results.json) and [eval/RESULTS.md](eval/RESULTS.md). If `results.json` is present, the Cashflow screen displays an Evaluation card; note that the repository currently ships with `0` non-example labelled rows (`5` `EXAMPLE_*` rows excluded), so metrics remain `null` until human labels are added.

### Credit Readiness Scorer Retraining
```bash
python ml/train.py
```
Generates 12,000 synthetic Indian retail cashflow profiles (`random_state=42`), trains a `StandardScaler` + `LogisticRegression` pipeline, exports [ml_weights.json](ml_weights.json) and [ml/parity_fixtures.json](ml/parity_fixtures.json). See [ml/README.md](ml/README.md) for labeling rules and synthetic disclaimers.

---

## Deployment

Full step-by-step instructions for Amazon Linux 2023 EC2, nginx, systemd, CloudFront (`CachingDisabled` on `/api/*`), CloudWatch Agent, and DynamoDB table creation are in:
- [DEPLOY.md](DEPLOY.md)
- [docs/DYNAMODB.md](docs/DYNAMODB.md)
- Deployment scripts and templates under [deploy/](deploy/)

---

## Privacy & Data Handling (Verified Against Code)

- **In-memory upload processing:** `POST /api/parse-statement` and `POST /api/parse-pdf-statement` enforce a 10 MB limit (`MAX_UPLOAD_BYTES` in [server/security/schemas.ts](server/security/schemas.ts)), validate `.csv`/`.txt`/`.pdf` types, and parse inputs strictly in memory without writing uploaded statement files to disk.
- **PII redaction before model calls:** When `LLM_PROVIDER` is `bedrock` or `gemini`, [server/llm/prompts.ts](server/llm/prompts.ts) passes transaction memos and merchant/business names through `redactPii()` ([server/llm/redact.ts](server/llm/redact.ts)), masking UPI VPAs (`[REDACTED_VPA]`), bank account numbers (`[REDACTED_ACCOUNT]`), and phone numbers (`[REDACTED_PHONE]`). Amounts and dates remain intact for classification.
- **Structured log redaction:** [server/security/middleware.ts](server/security/middleware.ts) configures `pino` to censor `authorization`, `memo`, `text`, `statement`, `rawText`, and `fileBase64` fields (`[REDACTED]`).
- **Browser-only voice commands (Simple mode):** Optional microphone commands in [src/simple/useVoiceCommands.ts](src/simple/useVoiceCommands.ts) use the browser's built-in `SpeechRecognition` (`webkitSpeechRecognition`) API only. The application does not record, store, or transmit microphone audio to any UdhaarAI server.
- **Session vs. persisted storage (`DATA_STORE`):**
  - `memory` *(default)*: `persistParsedStatement` returns `null`; uploaded statement transactions and derived reports are **not persisted beyond the HTTP response**, and simulated loans exist only in process RAM until restart.
  - `dynamodb`: Unauthenticated sessions receive an anonymous `udhaarai_sid` cookie (`HttpOnly; SameSite=Lax`, plus `Secure` over HTTPS) and derived reports, parsed transactions (up to 500 items), loans, and skim events are stored with a **7-day TTL** (`ANON_TTL_SECONDS = 604800`).
  - `supabase`: Authenticated merchants persist reports, transactions, loans, and skim events in Supabase Postgres; unauthenticated calls return `401` on loan mutations or `null` on `/api/my-latest-report`.

---

## Limitations & Responsible Use

1. **Synthetic Data Only:** Bundled statements (`samples/`, `src/data/`), demo personas (`Ramesh`, `Priya`, `Balaji`, `Ananya`), and the 12,000-merchant ML training cohort in [ml/train.py](ml/train.py) are synthetic.
2. **Simulated Loan Offers & Auto-Skim:** Underwriting terms, `Partner lender (simulated)` labels, practice offers, and `/api/repayment/skim` settlement splits are interactive simulations. **UdhaarAI is not a registered lender, NBFC, or payment aggregator**, does not verify KYC or Aadhaar/PAN, and does not disburse real money.
3. **Readiness Indicator, Not Default Prediction:** [mlScorer.ts](mlScorer.ts) outputs a synthetic 300–900 cashflow readiness score derived from rule-based labels and has never been validated on real borrower repayment outcomes.
4. **Polly Language Coverage:** Amazon Polly currently supports `en` (`en-IN`) and `hi` (`hi-IN`) via neural voice `Kajal`. `ta`, `bn`, and `mr` intentionally return HTTP `422 UNSUPPORTED_LANGUAGE` and rely on browser `speechSynthesis` voices installed on the user's device.
5. **Evaluation Dataset Pending Labels:** `eval/labelled_statements.csv` currently has 0 non-example labelled rows (`5` `EXAMPLE_*` rows), so parsing accuracy metrics are not yet populated.
