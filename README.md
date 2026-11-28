# UdhaarAI — Your UPI History Is Your Credit Score

**Cashflow-based micro-lending for India's informal retail merchants — underwritten from real UPI transaction data, and repaid automatically via a small cut of each future sale instead of a fixed monthly EMI.**

---

## The problem

Less than 15% of India's 64M+ MSMEs have access to formal credit. Most are "thin-file" or "no-file": no CIBIL score, no collateral, no audited books — but a rich daily UPI transaction trail that formal banks and NBFCs largely ignore. The rest borrow from informal moneylenders at 30–50% annual interest, trapped in a debt cycle a bank statement should have prevented.

## What UdhaarAI does

1. **Ingests** a UPI/bank transaction export (PDF, CSV, or TXT) and parses raw memos into structured, categorized transactions (customer, supplier, utility, rent, etc.) using an LLM (Gemini).
2. **Analyzes** cashflow: average monthly income/expenses, volatility score, low-balance days, customer concentration, transaction frequency, and a transparent, explainable credit score.
3. **Underwrites** a pre-approved loan offer — eligible amount, monthly interest rate, tenure, and a recommended daily auto-skim rate — computed directly from the merchant's own numbers, not a fixed tier.
4. **Explains** the result in the merchant's own language (Hindi, Tamil, Bengali, Marathi, English) — plain-language, audio-ready via text-to-speech — instead of a bare credit score.
5. **Recovers** repayment via **Auto-Skim**: a small percentage of every incoming UPI/QR payment is automatically routed to the lender until the loan is repaid, instead of a fixed monthly EMI.

### Why the recovery model matters

Most alternative-lending pitches solve *underwriting* and treat *recovery* as an afterthought — either falling back on the same aggressive collection tactics as the moneylenders they're meant to replace, or ignoring what happens when a fixed EMI is missed during a slow week. UdhaarAI ties repayment directly to real-time cashflow instead of a fixed due date — the same lever (UPI history) that made the underwriting trustworthy in the first place also makes the recovery humane: a bad day means a smaller skim, not a missed-payment penalty.

---

## App walkthrough

The app has four tabs, unlocked in sequence as a merchant progresses:

| Tab | What happens there |
|---|---|
| **Upload** | Drag-and-drop a PDF/CSV/TXT UPI or bank statement, or try a bundled sample export / quick-demo merchant persona. |
| **Cashflow** | Verified income vs. expenses chart, volatility, low-balance days, top-customer concentration, and a vernacular (multi-language, audio) underwriting explanation. |
| **Offer** | Pre-approved credit limit, interest rate, recommended tenure, and daily auto-skim rate — adjustable borrow amount and repayment window sliders, then one-click disbursal. |
| **Auto-Skim** | Live dashboard of the active loan: outstanding balance, skim history, and a simulated incoming-payment stream showing the skim mechanic in action. |

---

## Tech stack

**Frontend**
- React 19 + TypeScript, built with Vite
- Tailwind CSS v4, Framer Motion (`motion`) for animation
- Recharts for cashflow charts, `canvas-confetti` for celebratory UI moments

**Backend**
- Express + TypeScript, run in dev via `tsx`, bundled for production with `esbuild`
- Google Gemini API (`@google/genai`) for transaction memo parsing and vernacular explainability, with a deterministic local fallback if the API is unavailable
- `pdf-parse` for extracting text from uploaded PDF statements
- Supabase (Postgres + Auth) for persistence and authentication; the app degrades to an in-memory demo mode if Supabase isn't configured

**Data model (Supabase / Postgres)**

| Table | Purpose |
|---|---|
| `merchants` | Merchant profile — name, shop, category, location, UPI ID; keyed to the Supabase auth user id. |
| `cashflow_reports` | One row per parsed statement: income/expenses, volatility, low-balance days, customer concentration, credit score, monthly chart data, and the computed underwriting offer (eligible amount, interest rate, tenure, skim rate). |
| `transactions` | Individual categorized transactions belonging to a report. |
| `loans` | Disbursed loan facilities — amount, tenure, interest rate, skim rate, status, outstanding balance. |
| `skim_events` | Log of each auto-skim deduction against an active loan. |

**Core backend routes** (`server.ts`)

| Method & path | Purpose |
|---|---|
| `POST /api/parse-statement` | Parses a raw CSV/TXT statement into transactions + analytics; persists a `cashflow_reports` row if authenticated. |
| `POST /api/parse-pdf-statement` | Same as above, for PDF statements (base64-encoded upload). |
| `POST /api/underwrite` | Computes eligible amount, interest rate, tenure, and skim rate from a set of cashflow metrics. |
| `POST /api/explain` | Generates the plain-language, vernacular underwriting explanation via Gemini. |
| `GET /api/my-latest-report` | Restores the merchant's most recent report and active loan on login/reload. |
| `POST /api/loan/disburse` | Records a new loan disbursal. |
| `POST /api/repayment/skim` | Applies an auto-skim deduction against an active loan's balance. |
| `GET /api/stream/random-tx` | Returns a simulated incoming payment, used to demo the live skim stream. |
| `GET /api/health` | Basic server/config health check. |

---

## Getting started

### Prerequisites

- Node.js 20 LTS (pinned in [`.nvmrc`](.nvmrc); run `nvm use`)
- A Supabase project (optional for local demo mode, required for persistence/auth)
- An LLM provider (optional — `LLM_PROVIDER=deterministic` by default; supports `bedrock` or `gemini`)

### Installation

```bash
npm install
```

### Environment variables

Copy `.env.example` to `.env` and fill in the values you have:

```bash
GEMINI_API_KEY=              # server-side, for statement parsing & vernacular explanations
SUPABASE_URL=                # server-side, for the admin/service-role client
SUPABASE_SERVICE_ROLE_KEY=   # server-side, for the admin/service-role client
VITE_SUPABASE_URL=           # client-side, for merchant login/signup
VITE_SUPABASE_ANON_KEY=      # client-side, for merchant login/signup
```

- If Supabase isn't configured, the app runs fully in **local demo mode** (no login required, no persistence).
- If Supabase is configured but unreachable, the sign-in page is shown instead of an indefinite loading screen.
- If `GEMINI_API_KEY` is omitted, statement parsing and explanations fall back to deterministic local logic rather than failing.

### Running locally

```bash
npm run dev
```

This starts the Express server (with Vite in middleware mode) at `http://localhost:3000`.

### Production build

```bash
npm run build   # builds the frontend with Vite, bundles server.ts with esbuild
npm run start   # runs the bundled server from dist/server.cjs
```

### Other scripts

```bash
npm run lint     # type-checks the project (tsc --noEmit)
npm run clean    # removes build output
npm run preview  # previews the built frontend (Vite only, no backend)
```

---

## Project structure

```
├── server.ts                  # Express app, all API routes
├── supabaseAdmin.ts            # Server-side Supabase client + auth helper
├── statementParser.ts          # Raw transaction parsing & cashflow analytics
├── mlScorer.ts / ml_weights.json  # Credit scoring model
├── src/
│   ├── App.tsx                 # Top-level app state, screen routing, restore-on-login
│   ├── pages/
│   │   └── AuthPage.tsx         # Sign in / sign up
│   ├── components/
│   │   ├── UploadScreen.tsx        # Statement upload + demo personas
│   │   ├── CashflowReportScreen.tsx # Cashflow analytics + explanation
│   │   ├── LoanOfferScreen.tsx      # Loan offer + disbursal
│   │   ├── RepaymentDashboard.tsx   # Auto-Skim live dashboard
│   │   ├── EditProfileModal.tsx     # Merchant profile editing
│   │   ├── OnboardingScreen.tsx     # First-time onboarding
│   │   ├── ArchitectureModal.tsx    # In-app architecture explainer
│   │   ├── Navbar.tsx               # Tab navigation, language/theme/profile menus
│   │   └── BackgroundMesh.tsx       # Decorative background
│   ├── hooks/
│   │   └── useAuth.ts               # Supabase auth + merchant profile state
│   ├── services/
│   │   ├── api.ts                   # Client-side API wrapper
│   │   └── soundboxAudio.ts         # Payment announcement audio (soundbox simulation)
│   ├── lib/
│   │   └── supabaseClient.ts        # Client-side Supabase instance
│   └── data/
│       ├── mockData.ts              # Demo merchant personas, supported languages
│       └── sample-transaction-export.csv  # Bundled sample statement for the real parser
└── public/
    └── udhaarai-logo-icon.png
```