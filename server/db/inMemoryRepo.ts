import crypto from 'node:crypto';
import type { ParsedAnalytics, ParsedTxn } from '../../statementParser';
import type {
  CashflowReportRecord,
  DataStoreRepository,
  LoanRecord,
  MerchantRecord,
  SkimEventRecord,
  UnderwritingTerms,
} from './types';

export class InMemoryRepository implements DataStoreRepository {
  readonly mode = 'memory' as const;
  private readonly merchants = new Map<string, MerchantRecord>();
  private readonly reportsByMerchant = new Map<string, CashflowReportRecord[]>();
  private readonly txnsByReport = new Map<string, ParsedTxn[]>();
  private readonly loansById = new Map<string, LoanRecord>();
  private readonly loansByMerchant = new Map<string, LoanRecord[]>();
  private readonly skimsByLoan = new Map<string, SkimEventRecord[]>();

  async getMerchant(merchantId: string): Promise<MerchantRecord | null> {
    return this.merchants.get(merchantId) || null;
  }

  async upsertMerchant(merchant: MerchantRecord): Promise<MerchantRecord> {
    this.merchants.set(merchant.id, merchant);
    return merchant;
  }

  async saveCashflowReport(
    merchantId: string,
    analytics: ParsedAnalytics,
    creditScore: number,
    underwriting: UnderwritingTerms
  ): Promise<CashflowReportRecord | null> {
    const row: CashflowReportRecord = {
      id: `RPT-${crypto.randomUUID()}`,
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
      created_at: new Date().toISOString(),
    };

    const existing = this.reportsByMerchant.get(merchantId) || [];
    existing.unshift(row);
    this.reportsByMerchant.set(merchantId, existing);
    return row;
  }

  async getLatestCashflowReport(merchantId: string): Promise<CashflowReportRecord | null> {
    const list = this.reportsByMerchant.get(merchantId);
    return list && list.length > 0 ? list[0] : null;
  }

  async updateCashflowReportOffer(
    merchantId: string,
    reportId: string,
    offer: UnderwritingTerms
  ): Promise<CashflowReportRecord | null> {
    const list = this.reportsByMerchant.get(merchantId) || [];
    const target = list.find((r) => r.id === reportId);
    if (!target) return null;
    target.eligible_amount = offer.eligibleAmount;
    target.interest_rate = offer.interestRateMonthly;
    target.tenure_months = offer.recommendedTenureMonths;
    target.skim_rate_percent = offer.recommendedSkimRate;
    return target;
  }

  async saveTransactions(
    _merchantId: string,
    reportId: string,
    transactions: ParsedTxn[]
  ): Promise<void> {
    this.txnsByReport.set(reportId, transactions);
  }

  async createLoan(
    merchantId: string,
    loan: Omit<LoanRecord, 'id' | 'merchant_id' | 'created_at'> & { id?: string }
  ): Promise<LoanRecord> {
    const id = loan.id || `LN-${Date.now().toString(36).toUpperCase()}`;
    const record: LoanRecord = {
      ...loan,
      id,
      merchant_id: merchantId,
      created_at: new Date().toISOString(),
    };
    this.loansById.set(id, record);
    const list = this.loansByMerchant.get(merchantId) || [];
    list.unshift(record);
    this.loansByMerchant.set(merchantId, list);
    this.skimsByLoan.set(id, []);
    return record;
  }

  async getActiveLoan(merchantId: string): Promise<LoanRecord | null> {
    const list = this.loansByMerchant.get(merchantId) || [];
    return list.find((l) => l.status === 'ACTIVE') || null;
  }

  async getLoanById(merchantId: string, loanId: string): Promise<LoanRecord | null> {
    const found = this.loansById.get(loanId);
    if (!found) return null;
    if (merchantId && found.merchant_id && found.merchant_id !== merchantId) {
      return null;
    }
    return found;
  }

  async updateLoanBalance(
    _merchantId: string,
    loanId: string,
    updates: Pick<LoanRecord, 'amount_repaid' | 'outstanding_balance' | 'status'>
  ): Promise<void> {
    const loan = this.loansById.get(loanId);
    if (!loan) return;
    loan.amount_repaid = updates.amount_repaid;
    loan.outstanding_balance = updates.outstanding_balance;
    loan.status = updates.status;
  }

  async addSkimEvent(
    _merchantId: string,
    loanId: string,
    event: Omit<SkimEventRecord, 'id' | 'loan_id' | 'created_at'> & { id?: string }
  ): Promise<SkimEventRecord> {
    const record: SkimEventRecord = {
      ...event,
      id: event.id || `SKM-${Date.now().toString(36).toUpperCase()}`,
      loan_id: loanId,
      created_at: new Date().toISOString(),
    };
    const list = this.skimsByLoan.get(loanId) || [];
    list.unshift(record);
    this.skimsByLoan.set(loanId, list);
    return record;
  }

  async listSkimEvents(
    _merchantId: string,
    loanId: string,
    limit: number = 100
  ): Promise<SkimEventRecord[]> {
    const list = this.skimsByLoan.get(loanId) || [];
    return list.slice(0, limit);
  }

  async deleteMerchantData(merchantId: string): Promise<number> {
    let deleted = 0;
    if (this.merchants.delete(merchantId)) {
      deleted += 1;
    }

    const reports = this.reportsByMerchant.get(merchantId) || [];
    for (const report of reports) {
      this.txnsByReport.delete(report.id);
      deleted += 1;
    }
    this.reportsByMerchant.delete(merchantId);

    const loans = this.loansByMerchant.get(merchantId) || [];
    for (const loan of loans) {
      this.loansById.delete(loan.id);
      this.skimsByLoan.delete(loan.id);
      deleted += 1;
    }
    this.loansByMerchant.delete(merchantId);

    return deleted;
  }

  getActiveLoansCount(): number {
    let count = 0;
    for (const loan of this.loansById.values()) {
      if (loan.status === 'ACTIVE') count++;
    }
    return count;
  }
}
