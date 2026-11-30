import crypto from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { ParsedAnalytics, ParsedTxn } from '../../statementParser';
import type {
  CashflowReportRecord,
  DataStoreRepository,
  LoanRecord,
  MerchantRecord,
  SkimEventRecord,
  UnderwritingTerms,
} from './types';

export interface DynamoDocClientLike {
  send(command: unknown): Promise<any>;
}

export interface DynamoRepositoryOptions {
  docClient?: DynamoDocClientLike;
  tableName?: string;
  region?: string;
}

const DEFAULT_TABLE_NAME = 'udhaarai-data';

function merchantPk(merchantId: string): string {
  return `MERCHANT#${merchantId}`;
}

export class DynamoRepository implements DataStoreRepository {
  readonly mode = 'dynamodb' as const;
  private readonly docClient: DynamoDocClientLike;
  private readonly tableName: string;

  constructor(options: DynamoRepositoryOptions = {}) {
    this.tableName =
      options.tableName ?? (process.env.DYNAMODB_TABLE_NAME?.trim() || DEFAULT_TABLE_NAME);

    if (options.docClient) {
      this.docClient = options.docClient;
    } else {
      const region = options.region ?? process.env.AWS_REGION?.trim();
      const baseClient = new DynamoDBClient(region ? { region } : {});
      this.docClient = DynamoDBDocumentClient.from(baseClient, {
        marshallOptions: { removeUndefinedValues: true },
      });
    }
  }

  async getMerchant(merchantId: string): Promise<MerchantRecord | null> {
    const res = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { PK: merchantPk(merchantId), SK: 'PROFILE' },
      })
    );
    return (res?.Item as MerchantRecord | undefined) ?? null;
  }

  async upsertMerchant(
    merchant: MerchantRecord,
    ttlEpoch?: number
  ): Promise<MerchantRecord> {
    const item = {
      PK: merchantPk(merchant.id),
      SK: 'PROFILE',
      entityType: 'MERCHANT',
      ...merchant,
      created_at: merchant.created_at || new Date().toISOString(),
      ...(ttlEpoch ? { ttl: ttlEpoch } : {}),
    };
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: item,
      })
    );
    return merchant;
  }

  async saveCashflowReport(
    merchantId: string,
    analytics: ParsedAnalytics,
    creditScore: number,
    underwriting: UnderwritingTerms,
    ttlEpoch?: number
  ): Promise<CashflowReportRecord | null> {
    const id = `RPT-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const record: CashflowReportRecord = {
      id,
      merchant_id: merchantId,
      avg_monthly_income: analytics.avgMonthlyIncome,
      avg_monthly_expenses: analytics.avgMonthlyExpenses,
      volatility_score: analytics.volatilityScore,
      volatility_label: analytics.volatilityLabel,
      low_balance_days: analytics.lowBalanceDays,
      top_customer_concentration: analytics.topCustomerConcentration,
      top_customer_name: analytics.topCustomerName,
      daily_txn_count: analytics.dailyTxnCount,
      months_covered: analytics.monthsCovered,
      credit_score: creditScore,
      monthly_data: analytics.monthlyData,
      eligible_amount: underwriting.eligibleAmount,
      interest_rate: underwriting.interestRateMonthly,
      tenure_months: underwriting.recommendedTenureMonths,
      skim_rate_percent: underwriting.recommendedSkimRate,
      created_at: createdAt,
    };

    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: merchantPk(merchantId),
          SK: `REPORT#${createdAt}#${id}`,
          entityType: 'CASHFLOW_REPORT',
          ...record,
          ...(ttlEpoch ? { ttl: ttlEpoch } : {}),
        },
      })
    );

    return record;
  }

  async getLatestCashflowReport(merchantId: string): Promise<CashflowReportRecord | null> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: {
          ':pk': merchantPk(merchantId),
          ':skPrefix': 'REPORT#',
        },
        ScanIndexForward: false,
        Limit: 1,
      })
    );
    return (res?.Items?.[0] as CashflowReportRecord | undefined) ?? null;
  }

  async updateCashflowReportOffer(
    merchantId: string,
    reportId: string,
    offer: UnderwritingTerms
  ): Promise<CashflowReportRecord | null> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        FilterExpression: 'id = :id',
        ExpressionAttributeValues: {
          ':pk': merchantPk(merchantId),
          ':skPrefix': 'REPORT#',
          ':id': reportId,
        },
        ScanIndexForward: false,
      })
    );
    const existing = res?.Items?.[0] as (CashflowReportRecord & { SK: string }) | undefined;
    if (!existing) return null;

    await this.docClient.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { PK: merchantPk(merchantId), SK: existing.SK },
        UpdateExpression:
          'SET eligible_amount = :ea, interest_rate = :ir, tenure_months = :tm, skim_rate_percent = :sr',
        ExpressionAttributeValues: {
          ':ea': offer.eligibleAmount,
          ':ir': offer.interestRateMonthly,
          ':tm': offer.recommendedTenureMonths,
          ':sr': offer.recommendedSkimRate,
        },
      })
    );

    return {
      ...existing,
      eligible_amount: offer.eligibleAmount,
      interest_rate: offer.interestRateMonthly,
      tenure_months: offer.recommendedTenureMonths,
      skim_rate_percent: offer.recommendedSkimRate,
    };
  }

  async saveTransactions(
    merchantId: string,
    reportId: string,
    transactions: ParsedTxn[],
    ttlEpoch?: number
  ): Promise<void> {
    if (transactions.length === 0) return;
    // Cap stored transaction rows per upload to keep batch writes bounded
    const capped = transactions.slice(0, 500);

    for (let i = 0; i < capped.length; i += 25) {
      const batch = capped.slice(i, i + 25);
      await this.docClient.send(
        new BatchWriteCommand({
          RequestItems: {
            [this.tableName]: batch.map((t, offset) => ({
              PutRequest: {
                Item: {
                  PK: merchantPk(merchantId),
                  SK: `TXN#${reportId}#${String(i + offset).padStart(6, '0')}`,
                  entityType: 'TRANSACTION',
                  merchant_id: merchantId,
                  report_id: reportId,
                  txn_date: t.date,
                  direction: t.direction,
                  amount: t.amount,
                  memo: t.memo.slice(0, 220),
                  counterparty: t.counterparty,
                  category: t.category,
                  ...(ttlEpoch ? { ttl: ttlEpoch } : {}),
                },
              },
            })),
          },
        })
      );
    }
  }

  async createLoan(
    merchantId: string,
    loan: Omit<LoanRecord, 'id' | 'merchant_id' | 'created_at'> & { id?: string },
    ttlEpoch?: number
  ): Promise<LoanRecord> {
    const id = loan.id || `LN-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const record: LoanRecord = {
      ...loan,
      id,
      merchant_id: merchantId,
      created_at: createdAt,
    };

    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: merchantPk(merchantId),
          SK: `LOAN#${createdAt}#${id}`,
          entityType: 'LOAN',
          ...record,
          ...(ttlEpoch ? { ttl: ttlEpoch } : {}),
        },
      })
    );
    return record;
  }

  async getActiveLoan(merchantId: string): Promise<LoanRecord | null> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        FilterExpression: '#status = :active',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':pk': merchantPk(merchantId),
          ':skPrefix': 'LOAN#',
          ':active': 'ACTIVE',
        },
        ScanIndexForward: false,
      })
    );
    return (res?.Items?.[0] as LoanRecord | undefined) ?? null;
  }

  async getLoanById(merchantId: string, loanId: string): Promise<LoanRecord | null> {
    const found = await this.findLoanEntry(merchantId, loanId);
    return found ?? null;
  }

  private async findLoanEntry(
    merchantId: string,
    loanId: string
  ): Promise<(LoanRecord & { SK: string }) | null> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        FilterExpression: 'id = :loanId',
        ExpressionAttributeValues: {
          ':pk': merchantPk(merchantId),
          ':skPrefix': 'LOAN#',
          ':loanId': loanId,
        },
        ScanIndexForward: false,
      })
    );
    return (res?.Items?.[0] as (LoanRecord & { SK: string }) | undefined) ?? null;
  }

  async updateLoanBalance(
    merchantId: string,
    loanId: string,
    updates: Pick<LoanRecord, 'amount_repaid' | 'outstanding_balance' | 'status'>
  ): Promise<void> {
    const entry = await this.findLoanEntry(merchantId, loanId);
    if (!entry) return;

    await this.docClient.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { PK: merchantPk(merchantId), SK: entry.SK },
        UpdateExpression:
          'SET amount_repaid = :ar, outstanding_balance = :ob, #status = :st',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':ar': updates.amount_repaid,
          ':ob': updates.outstanding_balance,
          ':st': updates.status,
        },
      })
    );
  }

  async addSkimEvent(
    merchantId: string,
    loanId: string,
    event: Omit<SkimEventRecord, 'id' | 'loan_id' | 'created_at'> & { id?: string },
    ttlEpoch?: number
  ): Promise<SkimEventRecord> {
    const id = event.id || `SKM-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const record: SkimEventRecord = {
      ...event,
      id,
      loan_id: loanId,
      created_at: createdAt,
    };

    // Each skim event is stored as its own bounded item to avoid unbounded Loan item growth
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: merchantPk(merchantId),
          SK: `SKIM#${loanId}#${createdAt}#${id}`,
          entityType: 'SKIM_EVENT',
          ...record,
          ...(ttlEpoch ? { ttl: ttlEpoch } : {}),
        },
      })
    );

    return record;
  }

  async listSkimEvents(
    merchantId: string,
    loanId: string,
    limit: number = 100
  ): Promise<SkimEventRecord[]> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: {
          ':pk': merchantPk(merchantId),
          ':skPrefix': `SKIM#${loanId}#`,
        },
        ScanIndexForward: false,
        Limit: limit,
      })
    );
    return (res?.Items as SkimEventRecord[] | undefined) ?? [];
  }

  async deleteMerchantData(merchantId: string): Promise<number> {
    const pk = merchantPk(merchantId);
    const keys: Array<{ PK: string; SK: string }> = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk',
          ExpressionAttributeValues: { ':pk': pk },
          ProjectionExpression: 'PK, SK',
          ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
        })
      );
      for (const item of (res?.Items as Array<{ PK: string; SK: string }> | undefined) ?? []) {
        if (item.PK && item.SK) {
          keys.push({ PK: item.PK, SK: item.SK });
        }
      }
      exclusiveStartKey = res?.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);

    for (let i = 0; i < keys.length; i += 25) {
      const batch = keys.slice(i, i + 25);
      await this.docClient.send(
        new BatchWriteCommand({
          RequestItems: {
            [this.tableName]: batch.map((key) => ({
              DeleteRequest: { Key: key },
            })),
          },
        })
      );
    }

    return keys.length;
  }

  getActiveLoansCount(): number {
    return 0;
  }
}
