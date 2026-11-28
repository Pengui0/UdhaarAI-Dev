# UdhaarAI — 2m 40s Live Demo Script

**Target Duration:** ~2 minutes 40 seconds (`0:00` – `2:40`)  
**Recommended Mode for Live Demo:** EC2/CloudFront (or local `npm run start`) with `DATA_STORE=memory` or `dynamodb`, and Bedrock + Polly enabled (falls back gracefully if offline).

---

### `0:00 – 0:20` | The Problem
- **Visual:** Open landing screen (**Upload** tab) at mobile or desktop width.
- **Narration:**  
  "Walk into almost any neighbourhood shop in India and you'll see a QR code taking dozens of UPI payments a day. Yet when the shopkeeper needs short-term working capital to buy stock, banks ask for collateral or formal tax returns they don't have—or lock them into fixed monthly EMIs that hurt during a slow week. UdhaarAI turns raw UPI transaction statements into explainable underwriting and cashflow-linked Auto-Skim repayment."

### `0:20 – 0:40` | The User & Privacy First
- **Visual:** Point to the upload dropzone (`CSV/TXT/PDF`, 10 MB in-memory limit) and briefly click **Architecture** modal (`Backend Services` tab) or scroll to the three demo cards.
- **Narration:**  
  "UdhaarAI is built for micro-merchants like chai tapris, vegetable sellers, and phone repair shops—people who run real businesses on UPI in Hinglish and regional languages. Notice our architecture: raw statements stay in memory, and UPI VPAs, phone numbers, and bank account digits are redacted locally before any text ever touches an LLM."

### `0:40 – 1:45` | Live Demo of the Three Synthetic Personas
- **Persona 1 — Tea Stall (`0:40 – 1:05`, `Ramesh Chai & Bun Maska`):**
  - Click **Ramesh Chai & Bun Maska (`demo-tea-stall.csv`)** on UploadScreen (real `POST /api/parse-statement` call).
  - Switch to **Cashflow** tab: point out monthly inflow/outflow chart, volatility, low-balance days, top-customer concentration, and the active engine badge (`Bedrock`, `Gemini`, or `built-in rules`).
  - Toggle language to **Hindi (`hi`)** and tap **Listen** (`POST /api/speak` via Amazon Polly `Kajal` neural voice).
  - **Narration:** "First, Ramesh's tea stall: messy Hinglish memos like *'chai udhar wapsi'* and *'Amul dairy doodh'* get categorized automatically. Our scorer evaluates cashflow stability and explains the result in Hindi with neural voice playback from Amazon Polly."

- **Persona 2 — Vegetable Vendor (`1:05 – 1:25`, `Sita Sabzi Mandi`):**
  - Return to **Upload**, click **Sita Sabzi Mandi (`demo-vegetable-vendor.csv`)** (or switch language to **Tamil (`ta`)** on Cashflow and tap **Listen** to show seamless browser TTS fallback when Polly returns `422` for unsupported regional languages).
  - Advance to **Offer** tab: point out the slim *"Demonstration with synthetic data. Not a real loan offer."* banner, adjust the borrow slider and repayment window, and click **Accept & Disburse**.
  - **Narration:** "Next, Sita's vegetable business—high daily frequency with mandi supplier outflows. Because eligible credit limit and daily Auto-Skim rate scale directly with her monthly inflow and cashflow volatility rather than a one-size-fits-all slab, the Offer tab simulates her limit and Auto-Skim split alongside baseline demo rate and tenure."

- **Persona 3 — Mobile Repair Shop (`1:25 – 1:45`, `Vikram Mobile Care`) & Auto-Skim:**
  - Show **Auto-Skim** dashboard (`RepaymentDashboard`): trigger/watch an incoming customer UPI payment (`POST /api/repayment/skim`), or run `mobile-repair.csv` showing higher ticket repairs + spare-parts suppliers flowing into the same pipeline.
  - **Narration:** "Finally, on higher-ticket repairs like Vikram Mobile Care, see Auto-Skim in action: every incoming QR payment splits automatically—sending a small fixed percentage toward the loan balance while settling the rest straight to the merchant."

### `1:45 – 2:10` | AWS Services Under the Hood
- **Visual:** Open **System Architecture** modal (`1. AWS Architecture` tab).
- **Narration:**  
  "Under the hood, traffic flows through **Amazon CloudFront** for HTTPS and API pass-through (`CachingDisabled` on `/api/*`), to **nginx** and Node 20 on **Amazon EC2**. **Amazon Bedrock** classifies redacted memos and drafts vernacular explanations, **Amazon Polly** synthesizes neural voice with a SHA-256 cache, **Amazon DynamoDB** persists single-table anonymous demo sessions with 7-day TTL, and redacted JSON logs stream to **CloudWatch Logs**—all authorized via an EC2 IAM role with zero static keys on disk."

### `2:10 – 2:25` | Measured Result & Honesty
- **Visual:** Show the **Evaluation** card on the Cashflow tab (which dynamically reads `eval/results.json`) and point to the disclaimer banner.
- **Narration:**  
  "We built reproducibility and honesty directly into the repo: all 17 unit and parity tests pass—verifying our synthetic logistic regression scorer matches Python weights and respects monotonicity—and we built an evaluation harness (`npm run eval`) ready for manual ground-truth labels alongside clear disclaimers that scores and offers are simulated."

### `2:25 – 2:40` | What Comes Next
- **Narration:**  
  "Next, we plan to complete human-labelled ground-truth evaluation across real merchant memo patterns, benchmark Bedrock vs. deterministic accuracy, and partner with regulated NBFCs and account-aggregator rails to validate credit outcomes on real repayment data. Thank you!"
