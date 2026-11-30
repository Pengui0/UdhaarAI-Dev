# UdhaarAI - Cashflow Underwriting Prototype

UdhaarAI is a prototype for exploring how transaction history could support cashflow-based credit decisions for small Indian shops. It includes a guided merchant flow, CSV/TXT/PDF statement parsing, cashflow checks, a simulated offer and repayment demo, and support for five interface languages.

> **Prototype notice:** This project is for demonstration only. It is not a bank, lender, NBFC, or payment provider. Offers and repayments are simulated. Sample data and ML training data are synthetic. The readiness score and eligibility rules have not been validated against real repayment outcomes and must not be used to make real credit decisions.

## What the app does

### Guided Simple Mode

The Simple Mode flow guides a merchant through:

1. Choosing a language: English, Hindi, Tamil, Bengali, or Marathi.
2. Reviewing the permission card (prototype notice, read/keep rules, and one-tap **Delete my record** via `DELETE /api/my-data`).
3. Entering basic shop details (shop name, type, years in business, optional UDYAM, and a preview code without real SMS).
4. Trying a sample shop or uploading CSV, TXT, or text-based PDF files, with `ParseReport` row diagnostics (`POST /api/parse-statement`), windowed payments ledger, and category edits (`POST /api/recalculate-statement`).
5. Reviewing the readiness indicator, money in/out bars, and all 6 deterministic checks (`ShopHealthScreen`).
6. Customizing the eligible loan amount (in ₹5,000 steps) and tenure (`POST /api/underwrite`), comparing a half-sales slow week against a fixed EMI, or viewing friendly not-eligible guidance.
7. Reviewing the offer details, holding for 3 seconds to save a demo repayment plan (`POST /api/loan/disburse`), and downloading or printing a summary labelled as a demo with a demo reference. The confirmation explicitly says that no loan was issued and no money was transferred.
8. Viewing the simulated repayment dashboard (`RepaymentScreenSimple`): example outstanding balance, paid so far, next review date, a plain-language explanation of the example payment share, a server-computed `'Based on your last 30 days of sales'` ledger and finish projections (`POST /api/repayment/preview`), simulated `'Pay extra'` (`POST /api/repayment/extra`) and `'Close loan early'` (`POST /api/repayment/close`) actions, and a downloadable printable statement. These actions change demo records only; no real payment is made or collected.

Simple Mode is the phone-friendly experience. It reads screens aloud using Amazon Polly for English and Hindi when configured, with browser speech synthesis fallback. Controls use >=48px tap targets (`>=56px` primary buttons), docked audio playback so cards are never covered, tabular rupee formatting, and printable HTML/CSS sheets. Advanced Mode is available at laptop-width screens.

Photo reading requires `LLM_PROVIDER=gemini` and a server-side `GEMINI_API_KEY`. The app resizes and converts a selected image to JPEG in the browser, sends it to Google Gemini, converts legible transaction rows, and asks the user to review them before continuing. Original photos up to 20 MB are accepted if the browser can open them; the converted image is limited to 8 MB. Photo reading needs an internet connection and cannot read every blurry, cropped, handwritten, password-protected, or unusual statement. A text-based PDF can be parsed without Gemini; scanned PDFs need to be photographed or exported to an image format the browser can open.

### Advanced Mode

Advanced Mode provides the detailed cashflow workspace, analytics charts, and architecture view. Manual customer QR / live-stream simulator controls live inside a collapsible **Developer tools** card that is off by default. The mode switch is shown at laptop-width screens.

## Eligibility flow

Statement parsing produces transaction and cashflow analytics. The server evaluates the following prototype rules in [`server/underwriting/eligibility.ts`](server/underwriting/eligibility.ts):

| Check | Prototype threshold | Result when it fails |
|---|---:|---|
| Statement history | At least 3 months | `NEEDS_MORE_DATA` |
| Business credit transactions | At least 30 | `NEEDS_MORE_DATA` |
| Average monthly income | At least INR 15,000 | `NOT_YET` |
| Average monthly net cashflow | Greater than INR 0 | `NOT_YET` |
| Low-balance days | At most 8 per month | `NOT_YET` |
| Top-customer concentration | At most 60% | `NOT_YET` |

Insufficient-data results take priority if both data and financial checks fail. The API returns the decision, reason codes, and individual checks. The offer screen explains the result. The disbursement endpoint runs eligibility checks again on the server, and the review flow requires an explicit on-screen action.

These thresholds are fixed prototype rules, not a trained or validated credit policy. The 300-900 ML readiness score is a separate analytical demo and does not override eligibility checks. Interest, tenure, and repayment settings shown in the interface are also simulated.

The demo offer separates three values: the amount is derived from cashflow and volatility; the automatic skim is 7% of incoming customer payments when average monthly inflow is at most INR 80,000, 6% from above INR 80,000 through INR 120,000, and 5% above INR 120,000; the demo interest rate is currently a fixed flat 1.15% of the starting principal per month. The estimated tenure is calculated from average monthly inflow and the skim so the projected skims can cover the principal plus that flat interest, up to a 120-month cap. Final repayment skims are capped at the remaining balance. These assumptions are for illustrating the flow only, not real lender pricing or a validated repayment recommendation.

## Architecture

```mermaid
flowchart LR
    B[React 19 + Vite browser app] -->|HTTP API| E[Express API]
    E --> P[Statement parser and cashflow analytics]
    E --> G[Server-side eligibility checks]
    E --> M[ML readiness score]
    E --> L{LLM_PROVIDER}
    L -->|bedrock| BR[Amazon Bedrock]
    L -->|gemini| GM[Gemini 3.6 Flash / 3.5 Flash-Lite]
    L -->|default or fallback| DET[Deterministic rules]
    E --> T[Amazon Polly, optional]
    B -.->|read aloud fallback| V[Browser speech synthesis]
    B -->|opt-in statement image| GM
    E --> D{DATA_STORE}
    D -->|default| MEM[In-memory repository]
    D -->|optional| SUP[Supabase]
    D -->|optional| DB[Amazon DynamoDB]
```

The server uses Express with Helmet, CORS controls, rate limits, Zod request validation, and structured Pino logging. AWS deployment files for EC2, nginx, systemd, CloudFront, IAM, and CloudWatch are in [`deploy/`](deploy/); deployment instructions are in [`DEPLOY.md`](DEPLOY.md). Cloud services are optional for local demo mode.

## Sample statements

Synthetic sample files are available for trying the parser and UI:

- [`samples/tea-stall.csv`](samples/tea-stall.csv)
- [`samples/vegetable-vendor.csv`](samples/vegetable-vendor.csv)
- [`samples/mobile-repair.csv`](samples/mobile-repair.csv)
- [`samples/test-kirana-4months.csv`](samples/test-kirana-4months.csv) - a multi-month eligibility-flow fixture
- [`samples/test-thin-1month.csv`](samples/test-thin-1month.csv) - an insufficient-history fixture
- [`src/data/sample-transaction-export.csv`](src/data/sample-transaction-export.csv) - sample export used by the UI

All names, transactions, and business details in these files are fictional demonstrations.

## Run locally

### Requirements

- Node.js 20 LTS (see [`.nvmrc`](.nvmrc))
- npm
- Python 3 with `scikit-learn`, `pandas`, and `numpy` only if retraining the synthetic scorer

Install dependencies and start the app:

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. CSV/TXT and text-based PDF demo mode needs no cloud credentials. The default server store is in-memory and resets when the server restarts; browser-local demo state is saved in this browser's local storage. Photos need Gemini configuration. For persistent server-side records across restarts, configure Supabase or DynamoDB below.

Build and run the production bundle:

```bash
npm run build
npm run start
```

The server listens on port 3000 by default. Set `PORT` to use another port. See [`.env.example`](.env.example) for optional settings.

## Optional services and configuration

| Setting | Options | Purpose |
|---|---|---|
| `DATA_STORE` | `memory` (default), `supabase`, `dynamodb` | Selects the persistence adapter. |
| `LLM_PROVIDER` | `deterministic` (default), `bedrock`, `gemini` | Selects explanation, memo classification, and optional photo-reading provider. Gemini tries 3.6 Flash then 3.5 Flash-Lite. |
| `AWS_REGION` | AWS region | Configures AWS SDK clients for Bedrock, Polly, or DynamoDB. Use an IAM role in AWS deployments where possible. |
| `BEDROCK_MODEL_ID` | Bedrock model ID | Selects the Bedrock model when `LLM_PROVIDER=bedrock`. |
| `GEMINI_API_KEY` | API key | Configures Gemini when `LLM_PROVIDER=gemini`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project credentials | Configures server-side Supabase access. Keep the service-role key private. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase project credentials | Configures optional browser authentication. |
| `DYNAMODB_TABLE_NAME` | Table name; defaults to `udhaarai-data` | Selects the DynamoDB table when `DATA_STORE=dynamodb`. |

### Which `.env` values should I fill in?

Start from [`.env.example`](.env.example). The blank defaults are enough for a local CSV/TXT/PDF demo. Fill only the settings for services you actually enable:

| Goal | Values to set |
|---|---|
| Local demo, no cloud services | Nothing required. Optionally set `PORT`. `DATA_STORE=memory` loses server records on restart; the browser keeps its demo report on that same device/browser. |
| Read statement photos | `LLM_PROVIDER=gemini` and `GEMINI_API_KEY` in the server `.env`. Keep the key server-side; never use a `VITE_` prefix for it. |
| Gemini text classification/explanations too | The same Gemini settings. The deterministic provider works without a key. |
| Persistent server data with Supabase | `DATA_STORE=supabase`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` only if using browser sign-in. Apply the repository's Supabase schema/migrations. |
| Persistent server data with DynamoDB | `DATA_STORE=dynamodb`, `AWS_REGION`, and optionally `DYNAMODB_TABLE_NAME`; configure AWS credentials/IAM permissions outside `.env` where possible. |
| Bedrock language model | `LLM_PROVIDER=bedrock`, `AWS_REGION`, `BEDROCK_MODEL_ID`, plus AWS credentials/IAM access. |
| Polly speech output | `AWS_REGION` plus AWS credentials/IAM access. Browser speech synthesis is the fallback. |
| Separate frontend/backend origins | `ALLOWED_ORIGINS` with the exact comma-separated browser origins. Leave blank for same-origin local use. |

Create a private `.env` for real credentials and never commit it. `.env.example` is safe to commit because it contains placeholders. Do not put the Supabase service-role key or Gemini key in frontend variables. Before an audit or deployment, document which services are configured, confirm the correct Supabase schema/DynamoDB table and IAM permissions, and scan the commit for secrets.

Amazon Polly speech output supports English (`en-IN`) and Hindi (`hi-IN`) in this app. Other supported interface languages use browser speech synthesis when available.

## API quick check

Check that the API is running:

```bash
curl http://127.0.0.1:3000/api/health
```

To try parsing, upload one of the sample statements through the app. The API parser needs enough usable transaction rows to analyze a statement. The API also provides PDF parsing, underwriting, explanation and speech endpoints, loan review/disbursement, simulated repayment, health, and evaluation results. Route handlers and request schemas live in [`server.ts`](server.ts) and [`server/security/schemas.ts`](server/security/schemas.ts).

## Checks, tests, and evaluation

```bash
npm run lint
npm test
npm run build
```

The test suite covers underwriting rules and API flow, ML scorer behavior, LLM providers and PII redaction, speech services, persistence adapters, and request validation.

### Statement parser evaluation

Add human-labeled examples to [`eval/labelled_statements.csv`](eval/labelled_statements.csv), keeping the `EXAMPLE_` rows as templates, then run:

```bash
npm run eval
```

The command updates [`eval/results.json`](eval/results.json) and [`eval/RESULTS.md`](eval/RESULTS.md). The checked-in dataset currently contains only example rows, so it does not provide a meaningful parser accuracy measurement yet.

### Synthetic scorer retraining

```bash
python ml/train.py
```

This creates synthetic merchant profiles and retrains the logistic-regression scorer. It does not train on real repayment outcomes. See [`ml/README.md`](ml/README.md) for details.

## Privacy and limitations

- Statement uploads are processed in memory by the parser; configured persistence modes may store derived reports, transactions, or simulated loan activity as described below.
- Before optional model calls, the server redacts detected phone numbers, account numbers, and UPI VPAs from applicable text fields. Amounts and dates may still be sent for classification or explanation.
- Structured request logging censors fields such as authorization headers and uploaded statement text.
- `DATA_STORE=memory` is the default and keeps server data only while the process is running. Demo report and flow state also use browser `localStorage` on that device; this is not encrypted, synced, or a substitute for a persistent server database. `DATA_STORE=dynamodb` supports anonymous sessions with a seven-day TTL. `DATA_STORE=supabase` uses authenticated Supabase records. Review the implementation and deployment configuration before using real personal or financial data.
- Photo uploads require explicit opt-in and are sent to Google Gemini for extraction. Do not upload someone else's statement or a real statement unless you have permission and understand the provider/data handling. The app previews extracted rows, but users still need to check them for mistakes.
- The bundled transaction data, personas, scorer training cohort, offers, and QR repayments are demonstrations. No real money is lent, transferred, or collected.
- Statement parsing has not been measured on a representative, human-labeled dataset. Eligibility thresholds and the ML score have not been validated for lending decisions.
- This repository is not a regulatory, privacy, security, or lending compliance certification.

See [`DEPLOY.md`](DEPLOY.md), [`docs/DYNAMODB.md`](docs/DYNAMODB.md), and [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) for deployment and release notes.
