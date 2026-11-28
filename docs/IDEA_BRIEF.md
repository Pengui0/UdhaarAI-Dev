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
2. **Cashflow Analytics & Readiness Scoring:** Computes average monthly inflows/outflows, revenue volatility, low-balance days, and top-customer concentration, feeding a transparent 4-feature logistic regression model (`mlScorer.ts`) to produce a 300–900 synthetic readiness indicator.
3. **Vernacular Explainability & Voice:** Explains why a merchant received a simulated offer in English, Hindi, Tamil, Bengali, or Marathi, paired with neural Amazon Polly audio (`en-IN`, `hi-IN`) and automatic browser speech synthesis fallback (`ta`, `bn`, `mr`).
4. **Simulated Auto-Skim Repayment:** Demonstrates deducting a small percentage from each incoming QR sale toward the loan balance instead of a fixed monthly EMI.

## Impact
- **Credit visibility without collateral:** Uses existing digital payment histories as cashflow evidence (`[SOURCE NEEDED]` on impact of cashflow underwriting for thin-file MSMEs).
- **Comprehension & inclusion:** Vernacular explanations plus voice playback reduce financial jargon barriers for non-English-first business owners (`[SOURCE NEEDED]` on vernacular financial comprehension / literacy impact).
- **Cashflow-aligned recovery:** Ties simulated repayments dynamically to daily sales volume, reducing stress during low-revenue weeks (`[SOURCE NEEDED]` on flexible/revenue-linked repayment delinquency outcomes).
- **Prototype boundaries:** Current metrics, credit scores, and loan offers are synthetic/simulated (`[SOURCE NEEDED]` if citing pilot projections — none are currently measured in live production).
