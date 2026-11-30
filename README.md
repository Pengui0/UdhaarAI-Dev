# UdhaarAI - Cashflow Underwriting Prototype

UdhaarAI is a prototype for exploring how transaction history could support cashflow-based credit decisions for small Indian shops. It includes a guided merchant flow, CSV/TXT/PDF statement parsing, cashflow checks, a simulated offer and repayment demo, and support for five interface languages.

> **Prototype notice:** This project is for demonstration only. It is not a bank, lender, NBFC, or payment provider. Offers and repayments are simulated. Sample data and ML training data are synthetic. The readiness score and eligibility rules have not been validated against real repayment outcomes and must not be used to make real credit decisions.

## What the app does

### Guided Simple Mode

The Simple Mode flow guides a merchant through:

1. Choosing a language: English, Hindi, Tamil, Bengali, or Marathi.
2. Reviewing a consent and demo notice.
3. Entering basic shop details.
4. Uploading a statement or trying a sample shop/statement.
5. Reviewing the cashflow checks and their result.
6. Seeing a simulated offer when the checks pass, or clear reasons when they do not.
7. Reviewing offer details and explicitly confirming on screen.
8. Trying simulated QR Auto-Skim repayments.

Voice commands are optional and depend on browser speech recognition. Press **Speak** and say a short command such as "next", "back", "repeat", or "help". On the statement step, you can also say "tea", "vegetable", or "mobile" to choose a demo statement. "Yes" on an eligible offer opens the review screen; approving the demo still requires an on-screen action. The app listens for one command per press and does not upload microphone audio to the UdhaarAI server. The browser's speech service may process audio according to that browser provider's settings. Recognition may require internet and may not work in every browser. If voice fails in Brave, try Chrome or Edge and allow microphone access for the site; screen controls remain available. The app also reads instructions aloud using Amazon Polly for English and Hindi when configured, with browser speech synthesis as a fallback.

### Advanced Mode

Advanced Mode provides the original dashboard-style experience with cashflow reports, loan offer details, repayment simulation, and the app architecture view. Users can switch between Simple and Advanced modes in the interface.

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

Insufficient-data results take priority if both data and financial checks fail. The API returns the decision, reason codes, and individual checks. The offer screen explains the result. The disbursement endpoint runs eligibility checks again on the server, and the review flow requires an explicit on-screen action; voice commands alone cannot approve or disburse a simulated loan.

These thresholds are fixed prototype rules, not a trained or validated credit policy. The 300-900 ML readiness score is a separate analytical demo and does not override eligibility checks. Interest, tenure, and repayment settings shown in the interface are also simulated.

## Architecture

```mermaid
flowchart LR
    B[React 19 + Vite browser app] -->|HTTP API| E[Express API]
    E --> P[Statement parser and cashflow analytics]
    E --> G[Server-side eligibility checks]
    E --> M[ML readiness score]
    E --> L{LLM_PROVIDER}
    L -->|bedrock| BR[Amazon Bedrock]
    L -->|gemini| GM[Google Gemini]
    L -->|default or fallback| DET[Deterministic rules]
    E --> T[Amazon Polly, optional]
    B -.->|browser speech fallback and voice input| V[Browser speech APIs]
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

Open `http://localhost:3000`. Local demo mode needs no cloud credentials: the default data store is in-memory and the default language model provider is deterministic.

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
| `LLM_PROVIDER` | `deterministic` (default), `bedrock`, `gemini` | Selects the explanation and memo-classification provider. |
| `AWS_REGION` | AWS region | Configures AWS SDK clients for Bedrock, Polly, or DynamoDB. Use an IAM role in AWS deployments where possible. |
| `BEDROCK_MODEL_ID` | Bedrock model ID | Selects the Bedrock model when `LLM_PROVIDER=bedrock`. |
| `GEMINI_API_KEY` | API key | Configures Gemini when `LLM_PROVIDER=gemini`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase project credentials | Configures server-side Supabase access. Keep the service-role key private. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase project credentials | Configures optional browser authentication. |
| `DYNAMODB_TABLE_NAME` | Table name; defaults to `udhaarai-data` | Selects the DynamoDB table when `DATA_STORE=dynamodb`. |

Amazon Polly speech output supports English (`en-IN`) and Hindi (`hi-IN`) in this app. Other supported interface languages use browser speech synthesis when available. Voice input uses the browser's SpeechRecognition API and is separate from Polly text-to-speech.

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
- `DATA_STORE=memory` is the default and keeps data in the running process. `DATA_STORE=dynamodb` supports anonymous sessions with a seven-day TTL. `DATA_STORE=supabase` uses authenticated Supabase records. Review the implementation and deployment configuration before using real personal or financial data.
- The bundled transaction data, personas, scorer training cohort, offers, and QR repayments are demonstrations. No real money is lent, transferred, or collected.
- Statement parsing has not been measured on a representative, human-labeled dataset. Eligibility thresholds and the ML score have not been validated for lending decisions.
- This repository is not a regulatory, privacy, security, or lending compliance certification.

See [`DEPLOY.md`](DEPLOY.md), [`docs/DYNAMODB.md`](docs/DYNAMODB.md), and [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) for deployment and release notes.
