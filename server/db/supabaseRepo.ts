import type { SupabaseClient } from '@supabase/supabase-js';
import type { ParsedAnalytics, ParsedTxn } from '../../statementParser';
import { appLogger } from '../security/middleware';
import type {
  CashflowReportRecord,
  DataStoreRepository,
  LoanRecord,
  MerchantRecord,
  SkimEventRecord,
  UnderwritingTerms,
} from './types';

export class SupabaseRepository implements DataStoreRepository {
  readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async getMerchant(merchantId: string): Promise<MerchantRecord | null> {
    const { data, error } = await this.client
      .from('merchants')
      .select('*')
      .eq('id', merchantId)
      .maybeSingle();
    if (error) {
      appLogger.error({ err: error.message }, 'SUPABASE_MERCHANT_FETCH_ERROR');
      return null;
    }
    return (data as MerchantRecord) || null;
  }

  async upsertMerchant(merchant: MerchantRecord): Promise<MerchantRecord> {
    const { data, error } = await this.client
      .from('merchants')
      .upsert(merchant)
      .select('*')
      .single();
    if (error) {
      appLogger.error({ err: error.message }, 'SUPABASE_MERCHANT_UPSERT_ERROR');
      return merchant;
    }
    return data as MerchantRecord;
  }

  async saveCashflowReport(
    merchantId: string,
    analytics: ParsedAnalytics,
    creditScore: number,
    underwriting: UnderwritingTerms
  ): Promise<CashflowReportRecord | null> {
    const { data, error } = await this.client
      .from('cashflow_reports')
      .insert({
        merchant_id: merchantId,
        avg_monthly_income: analytics.avgMonthlyIncome,
        avg_monthly_expenses: analytics.avgMonthlyExpenses,
        volatility_score: Math.round(analytics.volatilityScore),
        volatility_label: analytics.volatilityLabel,
        low_balance_days: analytics.lowBalanceDays,
        top_customer_concentration: Math.round(analytics.topCustomerConcentration),
        top_customer_name: analytics.topCustomerName,
        daily_txn_count: Math.round(analytics.dailyTxnCount),
        months_covered: analytics.monthsCovered,
        credit_score: creditScore,
        monthly_data: analytics.monthlyData,
        eligible_amount: underwriting.eligibleAmount,
        interest_rate: underwriting.interestRateMonthly,
        tenure_months: underwriting.recommendedTenureMonths,
        skim_rate_percent: underwriting.recommendedSkimRate,
      })
      .select('*')
      .single();

    if (error) {
      appLogger.error({ err: error.message }, 'CASHFLOW_REPORTS INSERT ERROR');
      return null;
    }
    return data as CashflowReportRecord;
  }

  async getLatestCashflowReport(merchantId: string): Promise<CashflowReportRecord | null> {
    const { data, error } = await this.client
      .from('cashflow_reports')
      .select('*')
      .eq('merchant_id', merchantId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      appLogger.error({ err: error.message }, 'MY_LATEST_REPORT FETCH ERROR');
      return null;
    }
    return (data as CashflowReportRecord) || null;
  }

  async updateCashflowReportOffer(
    _merchantId: string,
    reportId: string,
    offer: UnderwritingTerms
  ): Promise<CashflowReportRecord | null> {
    const { data, error } = await this.client
      .from('cashflow_reports')
      .update({
        eligible_amount: offer.eligibleAmount,
        interest_rate: offer.interestRateMonthly,
        tenure_months: offer.recommendedTenureMonths,
        skim_rate_percent: offer.recommendedSkimRate,
      })
      .eq('id', reportId)
      .select('*')
      .single();

    if (error) {
      appLogger.error({ err: error.message }, 'CASHFLOW_REPORTS UPDATE ERROR');
      return null;
    }
    return data as CashflowReportRecord;
  }

  async saveTransactions(
    merchantId: string,
    reportId: string,
    transactions: ParsedTxn[]
  ): Promise<void> {
    if (transactions.length === 0) return;
    const { error } = await this.client.from('transactions').insert(
      transactions.map((t) => ({
        merchant_id: merchantId,
        report_id: reportId,
        txn_date: t.date,
        direction: t.direction,
        amount: t.amount,
        memo: t.memo,
        counterparty: t.counterparty,
        category: t.category,
      }))
    );
    if (error) {
      appLogger.error({ err: error.message }, 'TRANSACTIONS INSERT ERROR');
    }
  }

  async createLoan(
    merchantId: string,
    loan: Omit<LoanRecord, 'id' | 'merchant_id' | 'created_at'> & { id?: string }
  ): Promise<LoanRecord> {
    const { data, error } = await this.client
      .from('loans')
      .insert({
        merchant_id: merchantId,
        lender_name: loan.lender_name,
        disbursed_amount: loan.disbursed_amount,
        total_repayable: loan.total_repayable,
        amount_repaid: loan.amount_repaid,
        outstanding_balance: loan.outstanding_balance,
        interest_rate_monthly: loan.interest_rate_monthly,
        skim_percentage: loan.skim_percentage,
        tenure_months: loan.tenure_months,
        credit_score: loan.credit_score,
        status: loan.status,
      })
      .select('*')
      .single();

    if (error || !data) {
      appLogger.error({ err: error?.message }, 'LOAN INSERT ERROR');
      throw new Error('Could not persist loan in Supabase.');
    }
    return data as LoanRecord;
  }

  async getActiveLoan(merchantId: string): Promise<LoanRecord | null> {
    const { data, error } = await this.client
      .from('loans')
      .select('*')
      .eq('merchant_id', merchantId)
      .eq('status', 'ACTIVE')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      appLogger.error({ err: error.message }, 'MY_LATEST_LOAN FETCH ERROR');
      return null;
    }
    return (data as LoanRecord) || null;
  }

  async getLoanById(merchantId: string, loanId: string): Promise<LoanRecord | null> {
    const { data, error } = await this.client
      .from('loans')
      .select('*')
      .eq('id', loanId)
      .eq('merchant_id', merchantId)
      .maybeSingle();

    if (error) {
      appLogger.error({ err: error.message }, 'REPAYMENT LOAN FETCH ERROR');
      return null;
    }
    return (data as LoanRecord) || null;
  }

  async updateLoanBalance(
    _merchantId: string,
    loanId: string,
    updates: Pick<LoanRecord, 'amount_repaid' | 'outstanding_balance' | 'status'>
  ): Promise<void> {
    const { error } = await this.client
      .from('loans')
      .update({
        amount_repaid: updates.amount_repaid,
        outstanding_balance: updates.outstanding_balance,
        status: updates.status,
      })
      .eq('id', loanId);

    if (error) {
      appLogger.error({ err: error.message }, 'REPAYMENT LOAN UPDATE ERROR');
    }
  }

  async addSkimEvent(
    _merchantId: string,
    loanId: string,
    event: Omit<SkimEventRecord, 'id' | 'loan_id' | 'created_at'> & { id?: string }
  ): Promise<SkimEventRecord> {
    const { data, error } = await this.client
      .from('skim_events')
      .insert({
        loan_id: loanId,
        customer_name: event.customer_name,
        customer_vpa: event.customer_vpa,
        payment_amount: event.payment_amount,
        skim_amount: event.skim_amount,
        net_settlement: event.net_settlement,
        skim_percentage: event.skim_percentage,
        loan_balance_after: event.loan_balance_after,
      })
      .select('*')
      .single();

    if (error || !data) {
      appLogger.error({ err: error?.message }, 'REPAYMENT SKIM EVENT INSERT ERROR');
      return {
        ...event,
        id: event.id || `SKM-${Date.now().toString(36).toUpperCase()}`,
        loan_id: loanId,
        created_at: new Date().toISOString(),
      };
    }
    return data as SkimEventRecord;
  }

  async listSkimEvents(
    _merchantId: string,
    loanId: string,
    limit: number = 100
  ): Promise<SkimEventRecord[]> {
    const { data, error } = await this.client
      .from('skim_events')
      .select('*')
      .eq('loan_id', loanId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      appLogger.error({ err: error.message }, 'MY_LATEST_SKIM FETCH ERROR');
      return [];
    }
    return (data as SkimEventRecord[]) || [];
  }

  async deleteMerchantData(merchantId: string): Promise<number> {
    let deleted = 0;
    const { data: loanRows } = await this.client
      .from('loans')
      .select('id')
      .eq('merchant_id', merchantId);

    const loanIds = (loanRows || []).map((row: { id: string }) => row.id).filter(Boolean);
    if (loanIds.length > 0) {
      const { error: skimErr } = await this.client.from('skim_events').delete().in('loan_id', loanIds);
      if (skimErr) appLogger.error({ err: skimErr.message }, 'SKIM_EVENTS DELETE ERROR');
    }

    const { error: txnErr } = await this.client.from('transactions').delete().eq('merchant_id', merchantId);
    if (txnErr) appLogger.error({ err: txnErr.message }, 'TRANSACTIONS DELETE ERROR');

    const { error: rptErr } = await this.client.from('cashflow_reports').delete().eq('merchant_id', merchantId);
    if (rptErr) appLogger.error({ err: rptErr.message }, 'CASHFLOW_REPORTS DELETE ERROR');
    else deleted += 1;

    const { error: loanErr } = await this.client.from('loans').delete().eq('merchant_id', merchantId);
    if (loanErr) appLogger.error({ err: loanErr.message }, 'LOANS DELETE ERROR');
    else deleted += loanIds.length;

    const { error: merchErr } = await this.client.from('merchants').delete().eq('id', merchantId);
    if (merchErr) appLogger.error({ err: merchErr.message }, 'MERCHANTS DELETE ERROR');
    else deleted += 1;

    return deleted;
  }

  getActiveLoansCount(): number {
    return 0;
  }
}
