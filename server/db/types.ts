import type { ParsedAnalytics, ParsedTxn } from '../../statementParser';

export type DataStoreMode = 'memory' | 'supabase' | 'dynamodb';

export interface MerchantRecord {
  id: string;
  email?: string;
  name: string;
  shop_name: string;
  category: string;
  city?: string;
  state?: string;
  vpa?: string;
  created_at?: string;
}

export interface UnderwritingTerms {
  eligibleAmount: number;
  interestRateMonthly: number;
  recommendedTenureMonths: number;
  recommendedSkimRate: number;
}

export interface CashflowReportRecord {
  id: string;
  merchant_id: string;
  avg_monthly_income: number;
  avg_monthly_expenses: number;
  volatility_score: number;
  volatility_label: string;
  low_balance_days: number;
  top_customer_concentration: number;
  top_customer_name: string;
  daily_txn_count: number;
  months_covered: number;
  credit_score: number;
  monthly_data: ParsedAnalytics['monthlyData'];
  eligible_amount: number;
  interest_rate: number;
  tenure_months: number;
  skim_rate_percent: number;
  created_at: string;
}

export interface LoanRecord {
  id: string;
  merchant_id: string;
  merchant_name?: string;
  shop_name?: string;
  lender_name: string;
  disbursed_amount: number;
  total_repayable: number;
  amount_repaid: number;
  outstanding_balance: number;
  interest_rate_monthly: number;
  skim_percentage: number;
  tenure_months: number;
  credit_score: number;
  status: 'ACTIVE' | 'CLOSED';
  created_at: string;
}

export interface SkimEventRecord {
  id: string;
  loan_id: string;
  customer_name: string;
  customer_vpa: string;
  payment_amount: number;
  skim_amount: number;
  net_settlement: number;
  skim_percentage: number;
  loan_balance_after: number;
  repayment_type?: 'AUTO_SKIM' | 'DIRECT_REPAYMENT';
  created_at: string;
}

export interface DataStoreRepository {
  readonly mode: DataStoreMode;

  getMerchant(merchantId: string): Promise<MerchantRecord | null>;
  upsertMerchant(merchant: MerchantRecord, ttlEpoch?: number): Promise<MerchantRecord>;

  saveCashflowReport(
    merchantId: string,
    analytics: ParsedAnalytics,
    creditScore: number,
    underwriting: UnderwritingTerms,
    ttlEpoch?: number
  ): Promise<CashflowReportRecord | null>;

  getLatestCashflowReport(merchantId: string): Promise<CashflowReportRecord | null>;

  updateCashflowReportOffer(
    merchantId: string,
    reportId: string,
    offer: UnderwritingTerms
  ): Promise<CashflowReportRecord | null>;

  saveTransactions(
    merchantId: string,
    reportId: string,
    transactions: ParsedTxn[],
    ttlEpoch?: number
  ): Promise<void>;

  createLoan(
    merchantId: string,
    loan: Omit<LoanRecord, 'id' | 'merchant_id' | 'created_at'> & { id?: string },
    ttlEpoch?: number
  ): Promise<LoanRecord>;

  getActiveLoan(merchantId: string): Promise<LoanRecord | null>;
  getLoanById(merchantId: string, loanId: string): Promise<LoanRecord | null>;

  updateLoanBalance(
    merchantId: string,
    loanId: string,
    updates: Pick<LoanRecord, 'amount_repaid' | 'outstanding_balance' | 'status'>
  ): Promise<void>;

  addSkimEvent(
    merchantId: string,
    loanId: string,
    event: Omit<SkimEventRecord, 'id' | 'loan_id' | 'created_at'> & { id?: string },
    ttlEpoch?: number
  ): Promise<SkimEventRecord>;

  listSkimEvents(merchantId: string, loanId: string, limit?: number): Promise<SkimEventRecord[]>;

  deleteMerchantData(merchantId: string): Promise<number>;

  getActiveLoansCount(): number;
}
