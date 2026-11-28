# UdhaarAI Amazon DynamoDB Design

## Design Choice: Single-Table Design (`udhaarai-data`)

UdhaarAI uses a **single DynamoDB table** (default `udhaarai-data`, configurable via `DYNAMODB_TABLE_NAME`) with **on-demand billing (`PAY_PER_REQUEST`)**, partitioned by merchant ID.

### Why Single-Table over Multi-Table
1. **Shared access partition:** Every entity (`merchants`, `cashflow_reports`, `transactions`, `loans`, `skim_events`) belongs to a single merchant (`merchantId`) or anonymous browser session (`anon_<sessionId>`), so `PK = MERCHANT#<merchantId>` co-locates all merchant data cleanly without cross-table joins.
2. **Operational simplicity:** One table to create, monitor, configure TTL on, and grant least-privilege IAM permissions to on EC2.
3. **Cost efficiency:** On-demand (`PAY_PER_REQUEST`) requires zero capacity planning for spiky hackathon/demo traffic and scales to zero cost when idle.

---

## Key Schema & Item Structure

- **Primary Key:**
  - `PK` (String, Partition Key): `MERCHANT#<merchantId>`
  - `SK` (String, Sort Key): Entity-prefixed composite key
- **TTL Attribute:** `ttl` (Number, Unix epoch seconds). Applied (`now + 7 days`) to all records created under an unauthenticated anonymous session cookie (`udhaarai_sid`, `HttpOnly`, `SameSite=Lax`).

| Entity | `PK` | `SK` | Notes |
|---|---|---|---|
| **Merchant** | `MERCHANT#<merchantId>` | `PROFILE` | Shop profile fields |
| **Cashflow Report** | `MERCHANT#<merchantId>` | `REPORT#<createdAtIso>#<reportId>` | Summary metrics, offer terms, compact `monthly_data` |
| **Transaction** | `MERCHANT#<merchantId>` | `TXN#<reportId>#<zeroPaddedIdx>` | One item per transaction (capped at 500, written in batches of 25) |
| **Loan** | `MERCHANT#<merchantId>` | `LOAN#<createdAtIso>#<loanId>` | Loan totals & `status` (`ACTIVE` / `CLOSED`); **no** embedded skim array |
| **Skim Event** | `MERCHANT#<merchantId>` | `SKIM#<loanId>#<createdAtIso>#<eventId>` | Each repayment event is its own small item to avoid unbounded Loan item growth (>400 KB limit) |

---

## Access Patterns

| Operation | DynamoDB Call | Key Condition / Filter |
|---|---|---|
| Get / Upsert Merchant | `GetCommand` / `PutCommand` | `PK = MERCHANT#<id>`, `SK = PROFILE` |
| Save Report & Transactions | `PutCommand` + `BatchWriteCommand` | `REPORT#...` + batches of 25 `TXN#...` items |
| Get Latest Cashflow Report | `QueryCommand` | `PK = MERCHANT#<id>`, `begins_with(SK, 'REPORT#')`, `ScanIndexForward: false`, `Limit: 1` |
| Get Active Loan | `QueryCommand` | `PK = MERCHANT#<id>`, `begins_with(SK, 'LOAN#')`, `FilterExpression: #status = 'ACTIVE'`, `ScanIndexForward: false` |
| Create / Update Loan Balance | `PutCommand` / `UpdateCommand` | Find by `LOAN#` + `id = :loanId`, then `UpdateCommand` on `(PK, SK)` |
| Append & List Skim Events | `PutCommand` / `QueryCommand` | `PK = MERCHANT#<id>`, `begins_with(SK, 'SKIM#<loanId>#')`, `ScanIndexForward: false`, `Limit: 100` |
