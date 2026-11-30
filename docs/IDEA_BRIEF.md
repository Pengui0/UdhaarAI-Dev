# UdhaarAI — Idea Brief (Skeleton)

## Problem
- Small retail merchants (kirana shops, tea stalls, vegetable vendors, repair shops) frequently accept digital UPI payments every day, yet struggle to qualify for affordable working-capital loans because formal lenders rely on collateral, audited tax filings, or traditional credit bureau histories that many micro-merchants lack (`[SOURCE NEEDED]`).
- As a result, merchants either remain credit-constrained or turn to high-cost informal borrowing (`[SOURCE NEEDED]`).
- Even when micro-loans are available, fixed monthly EMI schedules penalize normal day-to-day revenue swings: a slow weather or festival week causes missed payments despite strong long-term cashflow (`[SOURCE NEEDED]`).

## Who it is for
- **Primary users:** Indian micro and small merchants with regular UPI QR inflows (tea stalls, vegetable vendors, kirana stores, tailors, mobile repair shops, auto/tyre workshops) who need small working-capital credit to buy stock or manage seasonal dips (`[SOURCE NEEDED]` on addressable UPI merchant base).
- **Ecosystem partners (conceptual):** NBFCs, small finance banks, and merchant QR aggregators seeking transparent cashflow-based risk signals and lower-friction collection workflows (`[SOURCE NEEDED]` on MSME digital lending adoption).

## How it works
1. **Statement Ingestion & Classification:** Merchant exports a CSV, TXT, or text-based bank PDF statement (validated up to 10 MB in memory). PII (UPI VPAs, phone numbers, account numbers) is redacted before optional Amazon Bedrock or Gemini classification, with deterministic rules always available as a fallback.
2. **Deterministic Eligibility Gates & Simulated Underwriting:** Evaluates 6 transparent deterministic rules (`server/underwriting/eligibility.ts`) before any simulated offer is shown:
   - **Data sufficiency gates** (failure -> `NEEDS_MORE_DATA`, taking precedence): `monthsCovered >= 3` (`TOO_FEW_MONTHS`) and `creditCount >= 30` business credits (`TOO_FEW_CREDITS`).
   - **Financial readiness gates** (failure -> `NOT_YET`): `avgMonthlyIncome >= ₹15,000` (`LOW_INFLOW`), net monthly cashflow `> ₹0` (`NEGATIVE_CASHFLOW`), `lowBalanceDays / monthsCovered <= 8` per month (`TOO_MANY_LOW_BALANCE_DAYS`), and `topCustomerConcentration <= 60%` (`CUSTOMER_CONCENTRATION`).
   - Passing all 6 gates (`ELIGIBLE`) produces an illustrative loan offer attributed to `Partner lender` (`₹5,000` increments & feasible tenures via `POST /api/underwrite`), while `POST /api/loan/disburse` enforces the same gates server-side with `409 NOT_ELIGIBLE`. Separately, a 4-feature logistic regression model (`mlScorer.ts`) computes a 300–900 synthetic readiness indicator (kept out of Simple Mode and never granting eligibility on its own).
3. **Vernacular Explainability & Voice:** Explains why a merchant received a simulated offer in English, Hindi, Tamil, Bengali, or Marathi, paired with neural Amazon Polly audio (`en-IN`, `hi-IN`) and automatic browser speech synthesis fallback (`ta`, `bn`, `mr`).
4. **30-Day Server Repayment Ledger & Early Closure:** Computes a `'Based on your last 30 days of sales'` share ledger and finish projections (`expected`, `best`, `slow`) from uploaded credits (`POST /api/repayment/preview`), supports real API-backed extra payments and early closure (`/api/repayment/extra`, `/api/repayment/close`), printable HTML loan/statement sheets, and keeps manual QR simulation behind a collapsed **Developer tools** toggle in Advanced Mode.

## Impact
- **Credit visibility without collateral:** Uses existing digital payment histories as cashflow evidence (`[SOURCE NEEDED]` on impact of cashflow underwriting for thin-file MSMEs).
- **Comprehension & inclusion:** Vernacular explanations plus voice playback reduce financial jargon barriers for non-English-first business owners (`[SOURCE NEEDED]` on vernacular financial comprehension / literacy impact).
- **Cashflow-aligned recovery:** Ties repayments dynamically to daily sales volume, reducing stress during low-revenue weeks (`[SOURCE NEEDED]` on flexible/revenue-linked repayment delinquency outcomes).
- **Prototype boundaries:** This prototype demonstrates workflow concepts only (`Your payment record, your choice` disclosure on consent; `Partner lender` and `Preview code, no real SMS` labels) — no real money moves and no KYC, RBI compliance, or lender registration is claimed (`[SOURCE NEEDED]` if citing pilot projections — none are currently measured in live production).
