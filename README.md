# UdhaarAI — Your UPI History Is Your Credit Score

An AI cashflow underwriting engine for India's 64M+ MSMEs who are "thin-file" or "no-file" — no CIBIL score, no collateral, no audited books, but a rich daily UPI transaction trail that formal banks ignore.

## The problem

Less than 15% of Indian MSMEs have access to formal credit. The rest borrow from moneylenders at 30–50% annual interest, trapped in a debt cycle a bank statement should have prevented.

## What UdhaarAI does

1. **Ingests** a UPI/bank transaction export (or demo persona data) and parses messy memos with an LLM into structured categories — supplier, customer, utility, rent.
2. **Analyzes** cashflow: average income/expenses, volatility, low-balance days, customer concentration, and a transparent (non-black-box) risk score.
3. **Explains** the result in the borrower's own language — plain-language, audio-ready — instead of a bare credit number.
4. **Recommends** an eligible loan amount, rate, and tenure.
5. **Recovers** repayment via an auto-skim on incoming QR/UPI payments (a small % of each transaction routed to repayment) instead of a fixed monthly EMI — so a bad week doesn't trigger a missed-payment cliff-edge, and there's no adversarial collection process.

## Why the recovery model matters

Most alternative-lending pitches solve *underwriting* and leave *recovery* as an afterthought — either resorting to the same aggressive collection tactics as the moneylenders they're replacing, or ignoring the question of what happens when a fixed EMI is missed. UdhaarAI ties repayment directly to real-time cashflow instead of a fixed date, which is the same lever that made the underlying data (UPI history) trustworthy in the first place.

## Tech stack

- **Frontend:** React + TypeScript + Vite, Tailwind, Framer Motion — glassmorphism UI, built in Google AI Studio.
- **Backend:** Express + TypeScript, Gemini API for transaction parsing and vernacular explainability, in-memory loan/skim-history store for the demo.

## Run locally

```bash
npm install
# Create .env from .env.example, then add server-side values there:
# GEMINI_API_KEY=...
# SUPABASE_URL=...
# SUPABASE_SERVICE_ROLE_KEY=...
# Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY only when using Supabase auth.
npm run dev
```

If Supabase is not configured, the app runs in demo mode. When it is configured
but unreachable, the sign-in page is shown instead of an indefinite loading screen.

## Team / tooling note

Frontend scaffolded with Google AI Studio; backend logic, system design (analytics engine, recovery/skim model, risk scoring), and product direction by the project author.
