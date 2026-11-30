# AWS Architecture & Build Summary

Each AWS service integrated into UdhaarAI is listed below with its exact runtime responsibility and why it was chosen over alternatives.

## Amazon CloudFront
CloudFront serves as the HTTPS edge in front of the EC2 origin, caching static frontend bundles (`CachingOptimized`) while bypassing cache for `/api/*` (`CachingDisabled`, forwarding all HTTP methods and headers except `Host`). It was chosen over terminating TLS directly on EC2 with Certbot because it provides managed HTTPS, edge caching, and protection against public origin exposure without certificate renewal cron jobs.

## Amazon EC2 (Amazon Linux 2023 + nginx + systemd)
A single EC2 instance hosts both the Vite-built SPA and the Node.js 20 Express backend (`dist/server.cjs` on port `3000`), fronted locally by `nginx` on port `80` and managed by `systemd`. EC2 was chosen over AWS Lambda/API Gateway so stateful in-memory LRU caching, in-memory PDF parsing (`pdf-parse`), and `express-rate-limit` work identically in development and production with zero cold-start issues and minimal operational complexity.

## Amazon Bedrock (`ConverseCommand`)
When `LLM_PROVIDER=bedrock`, Express calls Amazon Bedrock via `@aws-sdk/client-bedrock-runtime` to classify messy transaction memos and synthesize plain-language vernacular explanations, redacting UPI VPAs, phone numbers, and account numbers beforehand (`redactPii()`). Bedrock's unified `Converse` API was chosen over self-hosted open models or calling vendor endpoints directly so model inference authenticates cleanly through the EC2 IAM role and keeps traffic inside AWS, while still retaining Gemini or deterministic local rules as drop-in alternatives.

## Amazon Polly (`SynthesizeSpeechCommand`)
`POST /api/speak` uses Amazon Polly (`Kajal` neural voice) to synthesize MP3 audio for English (`en-IN`) and Hindi (`hi-IN`), backed by an in-memory SHA-256 LRU cache and intentionally returning HTTP `422 UNSUPPORTED_LANGUAGE` for Tamil, Bengali, and Marathi so the client falls back to browser `speechSynthesis`. Polly was chosen over relying exclusively on browser Web Speech API because mobile browsers often lack consistent Hindi neural voices, while falling back cleanly where Polly has no native regional voice.

## Amazon DynamoDB
When `DATA_STORE=dynamodb`, UdhaarAI persists merchant profiles, cashflow reports, transactions, loans, and individual skim events in a single on-demand table (`udhaarai-data`) partitioned by `PK = MERCHANT#<id>`, giving unauthenticated demo sessions an `HttpOnly` cookie with automatic 7-day TTL cleanup. A single-table on-demand DynamoDB design was chosen over provisioning an Amazon RDS Postgres instance because hackathon/demo workloads are spiky and idle most of the time, so `PAY_PER_REQUEST` billing and native TTL eliminate idle database cost and manual cleanup scripts.

## Amazon CloudWatch Logs
Structured JSON HTTP request logs from `pino` (explicitly censoring `authorization`, `memo`, `text`, `rawText`, and `fileBase64` payloads) write to `systemd` `journald` and are forwarded by the CloudWatch Agent (`deploy/cloudwatch-agent.json`) to the `udhaarai-app` log group. Shipping `journald` via the CloudWatch Agent was chosen over writing a custom AWS SDK log shipper in Node.js so logging remains non-blocking and works even if IAM logging permissions are omitted locally.

## Application Backend Modules (`server.ts` & `server/`)
Beyond AWS managed integrations, the Express API provides zero-dependency deterministic local workflows:
- **Deterministic Statement Parser & `ParseReport` (`statementParser.ts`):** Handles CSV/TXT (RFC-4180 quotes, UTF-8 BOM, CRLF/LF newlines, `₹`/comma amount normalization) and text PDF extraction, returning exact `rejectedRows` line diagnostics, calendar month coverage across year boundaries, and duplicate/self-transfer tallies. `POST /api/recalculate-statement` recomputes totals and eligibility when the user overrides transaction categories.
- **Eligibility & Term Calculator (`server/underwriting/eligibility.ts`, `loanMath.ts`):** Evaluates 6 deterministic threshold gates (`monthsCovered >= 3`, `creditCount >= 30`, `avgMonthlyIncome >= ₹15,000`, positive net cashflow, low-balance days `<= 8/mo`, top customer `<= 60%`) and calculates allowed tenures and ₹5,000-step offer terms on `/api/underwrite`.
- **Repayment Ledger Engine (`server/repayment/ledgerEngine.ts`):** Computes the server-side `'Based on your last 30 days of sales'` share schedule and pace projections (`expected`, `best`, `slow`) on `/api/repayment/preview`, alongside persisted balance updates on `/api/repayment/extra`, `/api/repayment/close`, and `/api/repayment/skim`, plus `DELETE /api/my-data` cleanup.

## AWS IAM (EC2 Instance Profile)
An IAM instance profile (`UdhaarAIEC2Role` with [deploy/iam-policy.json](../deploy/iam-policy.json)) grants least-privilege access to `bedrock:InvokeModel`, `polly:SynthesizeSpeech`, CloudWatch Logs (`udhaarai-app`), and the DynamoDB table. Using an IAM instance role instead of long-lived `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` environment variables eliminates static credential rotation and secret-leakage risks on the server.
