import express from 'express';
import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import dotenv from 'dotenv';
import {
  parseRawStatement,
  parsePdfStatementText,
  computeAnalytics,
  computeCreditScore,
  computeCreditScoreWithEngine,
  type ParsedTxn,
} from './statementParser';
import { supabaseAdmin, getMerchantIdFromRequest } from './supabaseAdmin';
import { createLlmProvider, getLlmHealthInfo, type LlmProvider } from './server/llm';

// Shared underwriting math so both /api/underwrite and the statement-parsing
// endpoints (which persist these numbers to cashflow_reports) stay in sync.
function computeUnderwriting(params: {
  monthlyInflow: number;
  monthlyOutflow: number;
  volatilityScore: number;
  lowBalanceDays: number;
}) {
  const { monthlyInflow, monthlyOutflow, volatilityScore, lowBalanceDays } = params;
  const netMonthlyCashflow = Math.max(0, monthlyInflow - monthlyOutflow);
  const savingsRate = monthlyInflow ? Math.round((netMonthlyCashflow / monthlyInflow) * 100) : 0;
  const baseCreditCapacity = Math.round((monthlyInflow * 1.75) / 10000) * 10000;
  const volatilityDiscount = Math.max(0.75, 1 - (volatilityScore / 100));
  const eligibleAmount = Math.max(25000, Math.round((baseCreditCapacity * volatilityDiscount) / 5000) * 5000);
  const recommendedSkimRate = monthlyInflow > 120000 ? 5.0 : monthlyInflow > 80000 ? 6.0 : 7.0;
  const interestRateMonthly = 1.15;
  const recommendedTenureMonths = 9;
  const riskTier = volatilityScore < 16 && lowBalanceDays <= 2 ? 'Tier 1 (Prime Informal)' : 'Tier 2 (Standard)';

  return {
    netMonthlyCashflow,
    savingsRate,
    eligibleAmount,
    interestRateMonthly,
    recommendedTenureMonths,
    recommendedSkimRate,
    riskTier,
  };
}

dotenv.config();

// In-Memory Loan Store for session management
interface StoredLoan {
  id: string;
  merchantName: string;
  shopName: string;
  lenderName: string;
  disbursedAmount: number;
  totalRepayable: number;
  amountRepaid: number;
  outstandingBalance: number;
  skimPercentage: number;
  interestRateMonthly: number;
  tenureMonths: number;
  creditScore: number;
  disbursedDate: string;
  status: 'ACTIVE' | 'CLOSED';
  skimHistory: Array<{
    id: string;
    timestamp: string;
    customerName: string;
    customerVpa: string;
    paymentAmount: number;
    skimAmount: number;
    netSettlement: number;
    skimPercentage: number;
    loanBalanceAfter: number;
  }>;
}

const activeLoansStore: Map<string, StoredLoan> = new Map();

async function startServer() {
  const app = express();
  const requestedPort = Number(process.env.PORT) || 3000;

  const listenOnPort = (port: number) => {
    const server = app.listen(port, '0.0.0.0', () => {
      console.log(`UdhaarAI server active on http://0.0.0.0:${port}`);
    });

    server.on('error', (error: NodeJS.ErrnoException) => {
      console.error(`Failed to bind server on 0.0.0.0:${port}:`, error.message);
      throw error;
    });
  };

  app.use(express.json({ limit: '15mb' }));

  const llmProvider: LlmProvider = createLlmProvider();

  async function enrichTransactionsWithLlm(transactions: ParsedTxn[]): Promise<ParsedTxn[]> {
    if (llmProvider.name === 'deterministic' || transactions.length === 0) {
      return transactions;
    }
    const memoInputs = transactions.map((t, index) => ({
      index,
      direction: t.direction,
      amount: t.amount,
      memo: t.memo,
    }));
    const { items } = await llmProvider.parseTransactions(memoInputs);
    const byIndex = new Map(items.map((item) => [item.index, item]));
    return transactions.map((t, index) => {
      const classified = byIndex.get(index);
      return classified
        ? { ...t, counterparty: classified.counterparty, category: classified.category }
        : t;
    });
  }

  // 1. HEALTH & SYSTEM INSPECTION
  app.get('/api/health', (req, res) => {
    const llmHealth = getLlmHealthInfo();
    res.json({
      status: 'ok',
      service: 'UdhaarAI Cashflow Underwriting Engine',
      version: '2.0.0',
      uptime: Math.round(process.uptime()),
      llmProvider: llmHealth.activeProvider,
      integrations: {
        bedrock: llmHealth.bedrockConfigured,
        gemini: llmHealth.geminiConfigured,
        supabaseAdmin: !!supabaseAdmin,
      },
      aiConfigured: llmHealth.activeProvider !== 'deterministic',
      activeLoansCount: activeLoansStore.size,
      timestamp: new Date().toISOString(),
    });
  });

  // 2A. REAL STATEMENT PARSING & CASHFLOW ANALYTICS (no hardcoded numbers)
  app.post('/api/parse-statement', async (req, res) => {
    try {
      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      const { rawText } = req.body;
      if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
        return res.status(400).json({ success: false, error: 'rawText is required (CSV: date,direction,amount,memo)' });
      }

      const parsedTransactions = parseRawStatement(rawText);
      if (parsedTransactions.length < 5) {
        return res.status(422).json({
          success: false,
          error: `Only parsed ${parsedTransactions.length} valid rows. Expected CSV columns: date (YYYY-MM-DD), direction (CREDIT/DEBIT), amount, memo. Check the file format.`,
        });
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions);

      const analytics = computeAnalytics(transactions);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const creditScoreEstimate = scoreResult.creditScore;
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
      });

      let reportRow: any = null;
      if (merchantId && supabaseAdmin) {
        const { data, error: reportInsertError } = await supabaseAdmin
          .from('cashflow_reports')
          .insert({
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
            credit_score: creditScoreEstimate,
            monthly_data: analytics.monthlyData,
            eligible_amount: underwriting.eligibleAmount,
            interest_rate: underwriting.interestRateMonthly,
            tenure_months: underwriting.recommendedTenureMonths,
            skim_rate_percent: underwriting.recommendedSkimRate,
          })
          .select('*')
          .single();
        reportRow = data;

        if (reportInsertError) {
          console.error('CASHFLOW_REPORTS INSERT ERROR:', reportInsertError.message, reportInsertError.details, reportInsertError.hint);
        }

        if (reportRow) {
          const { error: txnInsertError } = await supabaseAdmin.from('transactions').insert(
            transactions.map((t) => ({
              merchant_id: merchantId,
              report_id: reportRow.id,
              txn_date: t.date,
              direction: t.direction,
              amount: t.amount,
              memo: t.memo,
              counterparty: t.counterparty,
              category: t.category,
            }))
          );
          if (txnInsertError) {
            console.error('TRANSACTIONS INSERT ERROR:', txnInsertError.message);
          }
        }
      }

      res.json({
        success: true,
        transactionCount: transactions.length,
        transactions: transactions.slice(0, 500), // cap payload size
        analytics,
        creditScoreEstimate,
        underwriting,
        savedReport: reportRow || null,
        scoringEngine: scoreResult.engine,
      });
    } catch (err: any) {
      console.error('Error in /api/parse-statement:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2B. PDF PASSBOOK PARSING. The browser sends base64 so the server can
  // extract the document's real text before using the same analytics pipeline.
  app.post('/api/parse-pdf-statement', async (req, res) => {
    let parser: PDFParse | null = null;
    try {
      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      const { fileBase64 } = req.body;
      if (!fileBase64 || typeof fileBase64 !== 'string') {
        return res.status(400).json({ success: false, error: 'A PDF file is required.' });
      }

      const normalizedBase64 = fileBase64.replace(/^data:application\/pdf;base64,/, '');
      const pdfBytes = Buffer.from(normalizedBase64, 'base64');
      if (pdfBytes.length === 0 || !pdfBytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        return res.status(400).json({ success: false, error: 'The uploaded file is not a valid PDF.' });
      }
      if (pdfBytes.length > 8 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: 'PDF is too large. Upload a statement smaller than 8 MB.' });
      }

      parser = new PDFParse({ data: pdfBytes });
      const extraction = await parser.getText();
      const parsedTransactions = parsePdfStatementText(extraction.text);
      if (parsedTransactions.length < 5) {
        return res.status(422).json({
          success: false,
          error: 'We could not read enough transactions from this PDF. Upload a text-based bank statement with CR/DR entries, or export the statement as CSV. Scanned/image-only and password-protected PDFs are not supported yet.',
        });
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions);

      const analytics = computeAnalytics(transactions);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const creditScoreEstimate = scoreResult.creditScore;
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
      });

      let reportRow: any = null;
      if (merchantId && supabaseAdmin) {
        const { data, error: reportInsertError } = await supabaseAdmin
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
            credit_score: creditScoreEstimate,
            monthly_data: analytics.monthlyData,
            eligible_amount: underwriting.eligibleAmount,
            interest_rate: underwriting.interestRateMonthly,
            tenure_months: underwriting.recommendedTenureMonths,
            skim_rate_percent: underwriting.recommendedSkimRate,
          })
          .select('*')
          .single();
        reportRow = data;

        if (reportInsertError) {
          console.error('CASHFLOW_REPORTS INSERT ERROR:', reportInsertError.message, reportInsertError.details, reportInsertError.hint);
        }

        if (reportRow) {
          const { error: txnInsertError } = await supabaseAdmin.from('transactions').insert(
            transactions.map((t) => ({
              merchant_id: merchantId,
              report_id: reportRow.id,
              txn_date: t.date,
              direction: t.direction,
              amount: t.amount,
              memo: t.memo,
              counterparty: t.counterparty,
              category: t.category,
            }))
          );
          if (txnInsertError) {
            console.error('TRANSACTIONS INSERT ERROR:', txnInsertError.message);
          }
        }
      }

      return res.json({
        success: true,
        transactionCount: transactions.length,
        transactions: transactions.slice(0, 500),
        analytics,
        creditScoreEstimate,
        underwriting,
        savedReport: reportRow || null,
        scoringEngine: scoreResult.engine,
      });
    } catch (err: any) {
      console.error('Error in /api/parse-pdf-statement:', err?.message || err);
      return res.status(422).json({
        success: false,
        error: 'We could not extract text from this PDF. If it is password-protected or scanned, export a CSV statement from your bank or UPI app instead.',
      });
    } finally {
      await parser?.destroy().catch(() => undefined);
    }
  });

  // 2C. FETCH LAST SAVED REPORT + ACTIVE LOAN FOR THIS MERCHANT (for auto-reload on login)
  app.get('/api/my-latest-report', async (req, res) => {
    try {
      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      if (!merchantId || !supabaseAdmin) {
        return res.json({ success: true, report: null, loan: null });
      }

      const { data: reportRow, error: reportFetchError } = await supabaseAdmin
        .from('cashflow_reports')
        .select('*')
        .eq('merchant_id', merchantId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (reportFetchError) {
        console.error('MY_LATEST_REPORT FETCH ERROR:', reportFetchError.message);
      }

      // Professional migration path for reports created before underwriting
      // fields existed: calculate from the merchant's saved cashflow, then
      // persist it. This never invents an offer for an account with no report.
      if (reportRow && (!Number(reportRow.eligible_amount) || !Number(reportRow.interest_rate) || !Number(reportRow.tenure_months))) {
        const underwriting = computeUnderwriting({
          monthlyInflow: Number(reportRow.avg_monthly_income) || 0,
          monthlyOutflow: Number(reportRow.avg_monthly_expenses) || 0,
          volatilityScore: Number(reportRow.volatility_score) || 0,
          lowBalanceDays: Number(reportRow.low_balance_days) || 0,
        });
        if (Number(reportRow.avg_monthly_income) > 0) {
          const { data: refreshedReport } = await supabaseAdmin
            .from('cashflow_reports')
            .update({
              eligible_amount: underwriting.eligibleAmount,
              interest_rate: underwriting.interestRateMonthly,
              tenure_months: underwriting.recommendedTenureMonths,
              skim_rate_percent: underwriting.recommendedSkimRate,
            })
            .eq('id', reportRow.id)
            .select('*')
            .single();
          if (refreshedReport) Object.assign(reportRow, refreshedReport);
        }
      }

      const { data: loanRow, error: loanFetchError } = await supabaseAdmin
        .from('loans')
        .select('*')
        .eq('merchant_id', merchantId)
        .eq('status', 'ACTIVE')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (loanFetchError) {
        console.error('MY_LATEST_LOAN FETCH ERROR:', loanFetchError.message);
      }

      const { data: skimRows, error: skimFetchError } = loanRow
        ? await supabaseAdmin
            .from('skim_events')
            .select('*')
            .eq('loan_id', loanRow.id)
            .order('created_at', { ascending: false })
            .limit(100)
        : { data: [], error: null };
      if (skimFetchError) {
        console.error('MY_LATEST_SKIM FETCH ERROR:', skimFetchError.message);
      }

      // The ledger is the audit trail. Reconcile legacy rows whose aggregate
      // loan columns were not updated correctly, so a refresh cannot erase
      // repayments that are already recorded as skim events.
      if (loanRow && skimRows && skimRows.length > 0) {
        const ledgerRepaid = skimRows.reduce((sum, event) => sum + (Number(event.skim_amount) || 0), 0);
        const recordedRepaid = Number(loanRow.amount_repaid) || 0;
        if (ledgerRepaid > recordedRepaid) {
          const outstandingBalance = Math.max(0, Number(loanRow.total_repayable) - ledgerRepaid);
          const status = outstandingBalance <= 0 ? 'CLOSED' : 'ACTIVE';
          await supabaseAdmin
            .from('loans')
            .update({ amount_repaid: ledgerRepaid, outstanding_balance: outstandingBalance, status })
            .eq('id', loanRow.id);
          loanRow.amount_repaid = ledgerRepaid;
          loanRow.outstanding_balance = outstandingBalance;
          loanRow.status = status;
        }
      }

      res.json({ success: true, report: reportRow || null, loan: loanRow || null, skimEvents: skimRows || [] });
    } catch (err: any) {
      console.error('Error in /api/my-latest-report:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. QUANTITATIVE CASHFLOW UNDERWRITING ENGINE
  app.post('/api/underwrite', async (req, res) => {
    try {
      const raw = req.body || {};
      const monthlyInflow = Number(raw.monthlyInflow ?? 85000);
      const monthlyOutflow = Number(raw.monthlyOutflow ?? 51000);
      const dailyTxnCount = Number(raw.dailyTxnCount ?? 48);
      const volatilityScore = Number(raw.volatilityScore ?? 14.2);
      const lowBalanceDays = Number(raw.lowBalanceDays ?? 1);
      const topCustomerConcentration = Number(raw.topCustomerConcentration ?? 8.4);

      if (
        ![monthlyInflow, monthlyOutflow, dailyTxnCount, volatilityScore, lowBalanceDays, topCustomerConcentration].every(
          (n) => Number.isFinite(n) && n >= 0
        )
      ) {
        return res.status(400).json({ success: false, error: 'All numeric underwriting inputs must be finite non-negative numbers.' });
      }

      const {
        netMonthlyCashflow,
        savingsRate,
        eligibleAmount,
        interestRateMonthly,
        recommendedTenureMonths,
        recommendedSkimRate,
        riskTier,
      } = computeUnderwriting({ monthlyInflow, monthlyOutflow, volatilityScore, lowBalanceDays });

      const creditScoreEstimate = computeCreditScore({
        avgMonthlyIncome: monthlyInflow,
        avgMonthlyExpenses: monthlyOutflow,
        volatilityScore,
        lowBalanceDays,
        topCustomerConcentration,
      });

      res.json({
        success: true,
        underwritingId: `UND-${Date.now().toString(36).toUpperCase()}`,
        metrics: {
          monthlyInflow,
          monthlyOutflow,
          netMonthlyCashflow,
          savingsRate,
          eligibleAmount,
          interestRateMonthly,
          annualInterestRate: `${(Math.round(interestRateMonthly * 12 * 10) / 10).toFixed(1)}% p.a.`,
          recommendedTenureMonths,
          recommendedSkimRate,
          riskTier,
          dailyTxnCount,
          lowBalanceDays,
          topCustomerConcentration,
          volatilityScore,
          creditScoreEstimate,
        },
      });
    } catch (err: any) {
      console.error('Error in /api/underwrite:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 3. VERNACULAR EXPLAINABILITY SERVICE WITH MULTILINGUAL RULES ENGINE
  app.post('/api/explain', async (req, res) => {
    try {
      const rawBody = req.body || {};
      const merchantName = typeof rawBody.merchantName === 'string' && rawBody.merchantName.trim()
        ? rawBody.merchantName.trim().slice(0, 80)
        : undefined;
      const businessType = typeof rawBody.businessType === 'string' && rawBody.businessType.trim()
        ? rawBody.businessType.trim().slice(0, 80)
        : undefined;
      const language = typeof rawBody.language === 'string' && rawBody.language.trim()
        ? rawBody.language.trim()
        : 'English';
      const analytics = rawBody.analytics || {};

      const result = await llmProvider.explainUnderwriting(
        {
          avgMonthlyIncome: Number(analytics.avgMonthlyIncome) || 85000,
          avgMonthlyExpenses: Number(analytics.avgMonthlyExpenses) || 51200,
          volatilityScore: analytics.volatilityScore ?? '14.2%',
          volatilityLabel: analytics.volatilityLabel || 'Low Risk',
          lowBalanceDays: Number(analytics.lowBalanceDays) || 0,
          topCustomerConcentration: analytics.topCustomerConcentration ?? '8.4%',
        },
        {
          eligibleAmount: Number(analytics.eligibleAmount) || 150000,
          interestRate: analytics.interestRate ?? '1.15%',
          skimRate: analytics.skimRate ?? '6%',
          merchantName,
          businessType,
        },
        language
      );

      return res.json({
        success: true,
        data: result.data,
        engine: result.engine,
        providerUsed: result.providerUsed,
      });
    } catch (err: any) {
      console.error('Error in /api/explain:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 4. LOAN DISBURSAL & FACILITY CREATION
  app.post('/api/loan/disburse', async (req, res) => {
    try {
      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      if (supabaseAdmin && !merchantId) {
        return res.status(401).json({ error: 'Sign in is required to create a loan.' });
      }
      console.log('DISBURSE DEBUG — merchantId:', merchantId, '| auth header present:', !!req.headers.authorization);
      const {
        merchantName = 'Merchant',
        shopName = 'Retail Shop',
        lenderName = 'Northern Arc Capital',
        disbursedAmount = 150000,
        tenureMonths = 9,
        interestRateMonthly = 1.15,
        skimPercentage = 6.0,
        analytics, // { avgMonthlyIncome, avgMonthlyExpenses, volatilityScore, lowBalanceDays, topCustomerConcentration }
      } = req.body || {};

      const numericDisbursedAmount = Number(disbursedAmount);
      const numericTenureMonths = Number(tenureMonths);
      const numericInterestRate = Number(interestRateMonthly);
      const numericSkimPercentage = Number(skimPercentage);

      if (!Number.isFinite(numericDisbursedAmount) || numericDisbursedAmount <= 0) {
        return res.status(400).json({ success: false, error: 'disbursedAmount must be a positive number.' });
      }
      if (!Number.isFinite(numericTenureMonths) || numericTenureMonths <= 0) {
        return res.status(400).json({ success: false, error: 'tenureMonths must be a positive number.' });
      }
      if (!Number.isFinite(numericInterestRate) || numericInterestRate < 0) {
        return res.status(400).json({ success: false, error: 'interestRateMonthly must be a non-negative number.' });
      }
      if (!Number.isFinite(numericSkimPercentage) || numericSkimPercentage < 0 || numericSkimPercentage > 100) {
        return res.status(400).json({ success: false, error: 'skimPercentage must be between 0 and 100.' });
      }

      const totalInterest = Math.round(numericDisbursedAmount * (numericInterestRate / 100) * numericTenureMonths);
      const totalRepayable = numericDisbursedAmount + totalInterest;
      const loanId = `LN-${Date.now().toString(36).toUpperCase()}`;

      // Real credit score computed from this borrower's actual underwriting
      // metrics — falls back to a neutral mid-range estimate only if the
      // client genuinely sent no analytics at all.
      const creditScore = analytics
        ? computeCreditScore({
            avgMonthlyIncome: Number(analytics.avgMonthlyIncome) || numericDisbursedAmount / 1.75,
            avgMonthlyExpenses: Number(analytics.avgMonthlyExpenses) || numericDisbursedAmount / 2.5,
            volatilityScore: Number(analytics.volatilityScore) || 20,
            lowBalanceDays: Number(analytics.lowBalanceDays) || 3,
            topCustomerConcentration: Number(analytics.topCustomerConcentration) || 20,
          })
        : 620; // neutral, clearly-labeled default — not a fabricated "good" score

      const newLoan: StoredLoan = {
        id: loanId,
        merchantName: String(merchantName),
        shopName: String(shopName),
        lenderName: String(lenderName),
        disbursedAmount: numericDisbursedAmount,
        totalRepayable,
        amountRepaid: 0,
        outstandingBalance: totalRepayable,
        skimPercentage: numericSkimPercentage,
        interestRateMonthly: numericInterestRate,
        tenureMonths: numericTenureMonths,
        creditScore,
        disbursedDate: new Date().toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        status: 'ACTIVE',
        skimHistory: [],
      };

      activeLoansStore.set(loanId, newLoan);

      let dbLoanId: string | null = null;
      if (merchantId && supabaseAdmin) {
        const { data: loanRow, error: loanInsertError } = await supabaseAdmin
          .from('loans')
          .insert({
            merchant_id: merchantId,
            lender_name: newLoan.lenderName,
            disbursed_amount: numericDisbursedAmount,
            total_repayable: totalRepayable,
            amount_repaid: 0,
            outstanding_balance: totalRepayable,
            interest_rate_monthly: numericInterestRate,
            skim_percentage: numericSkimPercentage,
            tenure_months: numericTenureMonths,
            credit_score: creditScore,
            status: 'ACTIVE',
          })
          .select('id')
          .single();
        if (loanInsertError) {
          console.error('LOAN INSERT ERROR:', loanInsertError.message);
        }
        dbLoanId = loanRow?.id ?? null;
      }

      res.json({
        success: true,
        loan: { ...newLoan, dbLoanId },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 5. PAYMENT GATEWAY REPAYMENT AUTO-SKIM WEBHOOK
  app.post('/api/repayment/skim', async (req, res) => {
    try {
      const {
        loanId,
        dbLoanId,
        incomingAmount = 500,
        customerName = 'Customer QR',
        customerVpa = 'customer@upi',
        skimRatePercent = 6.0,
        repaymentType = 'AUTO_SKIM',
      } = req.body;

      if (!Number.isFinite(Number(incomingAmount)) || Number(incomingAmount) <= 0) {
        return res.status(400).json({ success: false, error: 'Incoming payment must be a positive number.' });
      }
      if (!Number.isFinite(Number(skimRatePercent)) || Number(skimRatePercent) < 0 || Number(skimRatePercent) > 100) {
        return res.status(400).json({ success: false, error: 'Skim rate must be between 0 and 100.' });
      }
      if (repaymentType !== 'AUTO_SKIM' && repaymentType !== 'DIRECT_REPAYMENT') {
        return res.status(400).json({ success: false, error: 'repaymentType must be AUTO_SKIM or DIRECT_REPAYMENT.' });
      }

      const receivedAmount = Math.round(Number(incomingAmount) * 100) / 100;
      const isDirectRepayment = repaymentType === 'DIRECT_REPAYMENT';
      const appliedSkimRate = isDirectRepayment ? 100 : Number(skimRatePercent);
      const skimAmount = Math.round(receivedAmount * (appliedSkimRate / 100) * 100) / 100;
      const netMerchantSettled = Math.round((receivedAmount - skimAmount) * 100) / 100;

      let stored = loanId ? activeLoansStore.get(loanId) : null;
      let newBalance = 0;
      let skimEvent: any = null;
      let repaymentState: { amountRepaid: number; outstandingBalance: number; status: 'ACTIVE' | 'SETTLED' } | null = null;

      if (stored) {
        if (stored.status === 'CLOSED' || stored.outstandingBalance <= 0) {
          return res.status(400).json({ success: false, error: 'Loan is already settled.' });
        }
        stored.amountRepaid = Math.round((stored.amountRepaid + skimAmount) * 100) / 100;
        stored.outstandingBalance = Math.max(0, Math.round((stored.totalRepayable - stored.amountRepaid) * 100) / 100);
        if (stored.outstandingBalance <= 0) {
          stored.status = 'CLOSED';
        }
        newBalance = stored.outstandingBalance;

        skimEvent = {
          id: `SKM-${Date.now().toString(36).toUpperCase()}`,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          customerName,
          customerVpa,
          paymentAmount: receivedAmount,
          skimAmount,
          netSettlement: netMerchantSettled,
          skimPercentage: appliedSkimRate,
          loanBalanceAfter: newBalance,
          repaymentType: isDirectRepayment ? 'DIRECT_REPAYMENT' : 'AUTO_SKIM',
        };

        stored.skimHistory.unshift(skimEvent);
        repaymentState = {
          amountRepaid: stored.amountRepaid,
          outstandingBalance: stored.outstandingBalance,
          status: stored.outstandingBalance <= 0 ? 'SETTLED' : 'ACTIVE',
        };
      }

      if (dbLoanId && supabaseAdmin) {
        const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
        if (!merchantId) {
          return res.status(401).json({ success: false, error: 'Sign in is required to record a repayment.' });
        }
        const { data: loanRow, error: loanFetchError } = await supabaseAdmin
          .from('loans')
          .select('amount_repaid, total_repayable, outstanding_balance, status')
          .eq('id', dbLoanId)
          .eq('merchant_id', merchantId)
          .single();
        if (loanFetchError) {
          console.error('REPAYMENT LOAN FETCH ERROR:', loanFetchError.message);
        }

        if (loanRow) {
          if (loanRow.status === 'CLOSED' || Number(loanRow.outstanding_balance) <= 0) {
            return res.status(400).json({ success: false, error: 'Loan is already settled.' });
          }
          const newAmountRepaid = Math.round((Number(loanRow.amount_repaid) + skimAmount) * 100) / 100;
          const newOutstanding = Math.max(0, Math.round((Number(loanRow.total_repayable) - newAmountRepaid) * 100) / 100);

          const nextStatus = newOutstanding <= 0 ? 'CLOSED' : 'ACTIVE';
          const { error: loanUpdateError } = await supabaseAdmin
            .from('loans')
            .update({
              amount_repaid: newAmountRepaid,
              outstanding_balance: newOutstanding,
              status: nextStatus,
            })
            .eq('id', dbLoanId);
          if (loanUpdateError) {
            console.error('REPAYMENT LOAN UPDATE ERROR:', loanUpdateError.message);
          }

          const { data: eventRow, error: eventInsertError } = await supabaseAdmin.from('skim_events').insert({
            loan_id: dbLoanId,
            customer_name: customerName,
            customer_vpa: customerVpa,
            payment_amount: receivedAmount,
            skim_amount: skimAmount,
            net_settlement: netMerchantSettled,
            skim_percentage: appliedSkimRate,
            loan_balance_after: newOutstanding,
          }).select('*').single();
          if (eventInsertError) {
            console.error('REPAYMENT SKIM EVENT INSERT ERROR:', eventInsertError.message);
          }
          newBalance = newOutstanding;
          repaymentState = {
            amountRepaid: newAmountRepaid,
            outstandingBalance: newOutstanding,
            status: newOutstanding <= 0 ? 'SETTLED' : 'ACTIVE',
          };
          skimEvent = {
            id: eventRow?.id || `SKM-${Date.now().toString(36).toUpperCase()}`,
            timestamp: eventRow?.created_at
              ? new Date(eventRow.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
              : new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
            customerName: eventRow?.customer_name || customerName,
            customerVpa: eventRow?.customer_vpa || customerVpa,
            paymentAmount: Number(eventRow?.payment_amount ?? receivedAmount),
            skimAmount: Number(eventRow?.skim_amount ?? skimAmount),
            netSettlement: Number(eventRow?.net_settlement ?? netMerchantSettled),
            skimPercentage: Number(eventRow?.skim_percentage ?? appliedSkimRate),
            loanBalanceAfter: Number(eventRow?.loan_balance_after ?? newOutstanding),
            repaymentType: isDirectRepayment ? 'DIRECT_REPAYMENT' : 'AUTO_SKIM',
          };
        }
      }

      if (!skimEvent || !repaymentState) {
        return res.status(404).json({ success: false, error: 'Active loan was not found.' });
      }

      res.json({
        success: true,
        event: 'INCOMING_UPI_SKIM_SETTLED',
        timestamp: new Date().toISOString(),
        split: {
          incomingCustomerPayment: receivedAmount,
          autoSkimDeduction: skimAmount,
          netMerchantBankSettled: netMerchantSettled,
          skimRatePercent: appliedSkimRate,
          loanBalanceAfter: newBalance,
        },
        skimEvent,
        loan: repaymentState,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 6. LIVE TRANSACTION STREAM SIMULATOR GENERATOR
  app.get('/api/stream/random-tx', (req, res) => {
    const customers = [
      { name: 'Rahul Sharma', vpa: 'rahul@okaxis', amt: 150 },
      { name: 'Pooja Verma', vpa: 'pooja@ybl', amt: 350 },
      { name: 'Vikram Joshi', vpa: 'vikram@paytm', amt: 500 },
      { name: 'Kavita Singh', vpa: 'kavita@okhdfcbank', amt: 850 },
      { name: 'Aarav Mehta', vpa: 'aarav@icici', amt: 1200 },
      { name: 'Sunil Kumar', vpa: 'sunil@axl', amt: 220 },
      { name: 'Deepa Rao', vpa: 'deepa@okaxis', amt: 460 },
      { name: 'Mohit Agarwal', vpa: 'mohit@sbi', amt: 680 },
    ];

    const pick = customers[Math.floor(Math.random() * customers.length)];
    res.json({
      success: true,
      transaction: pick,
    });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ success: false, error: 'API route not found.' });
  });

  // Serve built frontend in production or when running the bundled dist/server.cjs
  const isBundledServer = typeof __filename === 'string' && path.basename(__filename) === 'server.cjs';
  const isProduction = process.env.NODE_ENV === 'production' || isBundledServer;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidateDistPaths = [
      ...(typeof __dirname === 'string' ? [__dirname, path.resolve(__dirname, '..')] : []),
      process.cwd(),
    ].map((dir) => (path.basename(dir) === 'dist' ? dir : path.join(dir, 'dist')));
    const distPath =
      candidateDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html'))) ||
      path.join(process.cwd(), 'dist');

    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  listenOnPort(requestedPort);
}

startServer();
