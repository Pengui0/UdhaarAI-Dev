import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import dotenv from 'dotenv';
import type { z } from 'zod';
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
import { PollyTtsError, PollyTtsService } from './server/tts/pollyService';
import {
  appLogger,
  createCorsMiddleware,
  createHelmetMiddleware,
  createRouteRateLimiters,
  requestLoggerMiddleware,
  sendApiError,
} from './server/security/middleware';
import {
  MAX_UPLOAD_BYTES,
  explainBodySchema,
  loanDisburseBodySchema,
  parsePdfStatementBodySchema,
  parseStatementBodySchema,
  repaymentSkimBodySchema,
  speakBodySchema,
  underwriteBodySchema,
} from './server/security/schemas';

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

function validateBody<T extends z.ZodTypeAny>(
  schema: T,
  req: Request,
  res: Response
): z.infer<T> | null {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    sendApiError(res, 400, 'VALIDATION_ERROR', `${field}${issue?.message || 'Invalid request body.'}`);
    return null;
  }
  return parsed.data;
}

const ALLOWED_TEXT_STATEMENT_MIMES = new Set([
  'text/csv',
  'text/plain',
  'application/csv',
  'application/vnd.ms-excel',
]);

async function startServer() {
  const app = express();
  const requestedPort = Number(process.env.PORT) || 3000;
  app.set('trust proxy', 1);

  const isBundledServer = typeof __filename === 'string' && path.basename(__filename) === 'server.cjs';
  const isProduction = process.env.NODE_ENV === 'production' || isBundledServer;

  if (isProduction) {
    app.use(createHelmetMiddleware());
  }
  app.use(createCorsMiddleware());
  app.use(requestLoggerMiddleware);
  app.use(express.json({ limit: '15mb' }));

  const { uploadLimiter, llmLimiter, speakLimiter } = createRouteRateLimiters();
  const llmProvider: LlmProvider = createLlmProvider();
  const pollyService = new PollyTtsService();

  async function enrichTransactionsWithLlm(transactions: ParsedTxn[], res: Response): Promise<ParsedTxn[]> {
    if (llmProvider.name === 'deterministic' || transactions.length === 0) {
      res.locals.providerUsed = 'deterministic';
      return transactions;
    }
    const memoInputs = transactions.map((t, index) => ({
      index,
      direction: t.direction,
      amount: t.amount,
      memo: t.memo,
    }));
    const { items, providerUsed } = await llmProvider.parseTransactions(memoInputs);
    res.locals.providerUsed = providerUsed;
    const byIndex = new Map(items.map((item) => [item.index, item]));
    return transactions.map((t, index) => {
      const classified = byIndex.get(index);
      return classified
        ? { ...t, counterparty: classified.counterparty, category: classified.category }
        : t;
    });
  }

  // 1. HEALTH & SYSTEM INSPECTION
  app.get('/api/health', (_req, res) => {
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
        polly: pollyService.isConfigured(),
        supabaseAdmin: !!supabaseAdmin,
      },
      aiConfigured: llmHealth.activeProvider !== 'deterministic',
      activeLoansCount: activeLoansStore.size,
      timestamp: new Date().toISOString(),
    });
  });

  // 1B. EVALUATION HARNESS RESULTS (served only when eval/results.json exists)
  app.get('/api/eval-results', (_req, res) => {
    const candidateEvalPaths = [
      ...(typeof __dirname === 'string'
        ? [path.join(__dirname, 'eval', 'results.json'), path.resolve(__dirname, '..', 'eval', 'results.json')]
        : []),
      path.join(process.cwd(), 'eval', 'results.json'),
    ];
    const evalPath = candidateEvalPaths.find((p) => fs.existsSync(p));
    if (!evalPath) {
      return sendApiError(res, 404, 'EVAL_RESULTS_NOT_FOUND', 'Evaluation results file is not present.');
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(evalPath, 'utf-8'));
      return res.json({ exists: true, ...parsed });
    } catch {
      return sendApiError(res, 500, 'EVAL_READ_ERROR', 'Could not read evaluation results.');
    }
  });

  // 2A. REAL STATEMENT PARSING & CASHFLOW ANALYTICS (in-memory only, max 10 MB CSV/TXT)
  app.post('/api/parse-statement', uploadLimiter, async (req, res, next) => {
    try {
      const body = validateBody(parseStatementBodySchema, req, res);
      if (!body) return;

      const { rawText, fileName, mimeType } = body;
      if (fileName && !/\.(csv|txt)$/i.test(fileName)) {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only CSV and TXT statement files are supported.');
      }
      if (mimeType && !ALLOWED_TEXT_STATEMENT_MIMES.has(mimeType.toLowerCase().split(';')[0].trim())) {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only CSV and TXT statement MIME types are supported.');
      }
      if (Buffer.byteLength(rawText, 'utf8') > MAX_UPLOAD_BYTES) {
        return sendApiError(res, 413, 'PAYLOAD_TOO_LARGE', 'Statement exceeds the 10 MB upload limit.');
      }

      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      const parsedTransactions = parseRawStatement(rawText);
      if (parsedTransactions.length < 5) {
        return sendApiError(
          res,
          422,
          'INSUFFICIENT_TRANSACTIONS',
          `Only parsed ${parsedTransactions.length} valid rows. Expected CSV columns: date (YYYY-MM-DD), direction (CREDIT/DEBIT), amount, memo.`
        );
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions, res);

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
    } catch (err: unknown) {
      next(err);
    }
  });

  // 2B. PDF PASSBOOK PARSING (in-memory only, max 10 MB)
  app.post('/api/parse-pdf-statement', uploadLimiter, async (req, res, next) => {
    let parser: PDFParse | null = null;
    try {
      const body = validateBody(parsePdfStatementBodySchema, req, res);
      if (!body) return;

      const { fileBase64, fileName, mimeType } = body;
      if (fileName && !/\.pdf$/i.test(fileName)) {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only PDF files are supported on this endpoint.');
      }
      if (mimeType && mimeType.toLowerCase().split(';')[0].trim() !== 'application/pdf') {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only application/pdf MIME type is supported.');
      }
      if (fileBase64.startsWith('data:') && !fileBase64.startsWith('data:application/pdf;base64,')) {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only PDF data URLs are supported.');
      }

      const normalizedBase64 = fileBase64.replace(/^data:application\/pdf;base64,/, '');
      const pdfBytes = Buffer.from(normalizedBase64, 'base64');
      if (pdfBytes.length > MAX_UPLOAD_BYTES) {
        return sendApiError(res, 413, 'PAYLOAD_TOO_LARGE', 'PDF exceeds the 10 MB upload limit.');
      }
      if (pdfBytes.length === 0 || !pdfBytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        return sendApiError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'The uploaded file is not a valid PDF.');
      }

      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      parser = new PDFParse({ data: pdfBytes });
      const extraction = await parser.getText();
      const parsedTransactions = parsePdfStatementText(extraction.text);
      if (parsedTransactions.length < 5) {
        return sendApiError(
          res,
          422,
          'INSUFFICIENT_TRANSACTIONS',
          'We could not read enough transactions from this PDF. Upload a text-based bank statement with CR/DR entries, or export the statement as CSV.'
        );
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions, res);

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
      appLogger.warn({ reqId: res.locals.reqId, errName: err?.name }, 'PDF extraction failed');
      return sendApiError(
        res,
        422,
        'PDF_EXTRACTION_FAILED',
        'We could not extract text from this PDF. If it is password-protected or scanned, export a CSV statement instead.'
      );
    } finally {
      await parser?.destroy().catch(() => undefined);
    }
  });

  // 2C. FETCH LAST SAVED REPORT + ACTIVE LOAN FOR THIS MERCHANT (for auto-reload on login)
  app.get('/api/my-latest-report', async (req, res, next) => {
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
    } catch (err: unknown) {
      next(err);
    }
  });

  // 2. QUANTITATIVE CASHFLOW UNDERWRITING ENGINE
  app.post('/api/underwrite', async (req, res, next) => {
    try {
      const body = validateBody(underwriteBodySchema, req, res);
      if (!body) return;

      const {
        monthlyInflow,
        monthlyOutflow,
        dailyTxnCount,
        volatilityScore,
        lowBalanceDays,
        topCustomerConcentration,
      } = body;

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
        simulated: true,
        disclaimer: 'This is a simulated demonstration offer for evaluation only, not a real loan offer.',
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
    } catch (err: unknown) {
      next(err);
    }
  });

  // 3. VERNACULAR EXPLAINABILITY SERVICE WITH MULTILINGUAL RULES ENGINE
  app.post('/api/explain', llmLimiter, async (req, res, next) => {
    try {
      const body = validateBody(explainBodySchema, req, res);
      if (!body) return;

      const { merchantName, businessType, language, analytics = {} } = body;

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

      res.locals.providerUsed = result.providerUsed;
      return res.json({
        success: true,
        data: result.data,
        engine: result.engine,
        providerUsed: result.providerUsed,
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 3B. AMAZON POLLY VERNACULAR SPEECH SYNTHESIS
  app.post('/api/speak', speakLimiter, async (req, res, next) => {
    try {
      const body = validateBody(speakBodySchema, req, res);
      if (!body) return;

      const { audio, voiceId, cached } = await pollyService.synthesize(body.text, body.language);
      res.locals.providerUsed = 'polly';
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(audio.length));
      res.setHeader('X-Polly-Voice', voiceId);
      res.setHeader('X-Polly-Cache', cached ? 'HIT' : 'MISS');
      return res.send(audio);
    } catch (err: unknown) {
      if (err instanceof PollyTtsError) {
        return sendApiError(res, err.statusCode, err.code, err.message);
      }
      next(err);
    }
  });

  // 4. LOAN DISBURSAL & FACILITY CREATION
  app.post('/api/loan/disburse', async (req, res, next) => {
    try {
      const merchantId = await getMerchantIdFromRequest(req.headers.authorization);
      if (supabaseAdmin && !merchantId) {
        return sendApiError(res, 401, 'UNAUTHORIZED', 'Sign in is required to create a loan.');
      }

      const body = validateBody(loanDisburseBodySchema, req, res);
      if (!body) return;

      const {
        merchantName,
        shopName,
        lenderName,
        disbursedAmount: numericDisbursedAmount,
        tenureMonths: numericTenureMonths,
        interestRateMonthly: numericInterestRate,
        skimPercentage: numericSkimPercentage,
        analytics,
      } = body;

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
        merchantName,
        shopName,
        lenderName,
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
          appLogger.error({ reqId: res.locals.reqId, err: loanInsertError.message }, 'LOAN INSERT ERROR');
        }
        dbLoanId = loanRow?.id ?? null;
      }

      res.json({
        success: true,
        loan: { ...newLoan, dbLoanId },
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 5. PAYMENT GATEWAY REPAYMENT AUTO-SKIM WEBHOOK
  app.post('/api/repayment/skim', async (req, res, next) => {
    try {
      const body = validateBody(repaymentSkimBodySchema, req, res);
      if (!body) return;

      const {
        loanId,
        dbLoanId,
        incomingAmount,
        customerName,
        customerVpa,
        skimRatePercent,
        repaymentType,
      } = body;

      const receivedAmount = Math.round(incomingAmount * 100) / 100;
      const isDirectRepayment = repaymentType === 'DIRECT_REPAYMENT';
      const appliedSkimRate = isDirectRepayment ? 100 : skimRatePercent;
      const skimAmount = Math.round(receivedAmount * (appliedSkimRate / 100) * 100) / 100;
      const netMerchantSettled = Math.round((receivedAmount - skimAmount) * 100) / 100;

      const stored = loanId ? activeLoansStore.get(loanId) : null;
      let newBalance = 0;
      let skimEvent: any = null;
      let repaymentState: { amountRepaid: number; outstandingBalance: number; status: 'ACTIVE' | 'SETTLED' } | null = null;

      if (stored) {
        if (stored.status === 'CLOSED' || stored.outstandingBalance <= 0) {
          return sendApiError(res, 400, 'LOAN_SETTLED', 'Loan is already settled.');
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
          return sendApiError(res, 401, 'UNAUTHORIZED', 'Sign in is required to record a repayment.');
        }
        const { data: loanRow, error: loanFetchError } = await supabaseAdmin
          .from('loans')
          .select('amount_repaid, total_repayable, outstanding_balance, status')
          .eq('id', dbLoanId)
          .eq('merchant_id', merchantId)
          .single();
        if (loanFetchError) {
          appLogger.error({ reqId: res.locals.reqId, err: loanFetchError.message }, 'REPAYMENT LOAN FETCH ERROR');
        }

        if (loanRow) {
          if (loanRow.status === 'CLOSED' || Number(loanRow.outstanding_balance) <= 0) {
            return sendApiError(res, 400, 'LOAN_SETTLED', 'Loan is already settled.');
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
            appLogger.error({ reqId: res.locals.reqId, err: loanUpdateError.message }, 'REPAYMENT LOAN UPDATE ERROR');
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
            appLogger.error({ reqId: res.locals.reqId, err: eventInsertError.message }, 'REPAYMENT SKIM EVENT INSERT ERROR');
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
        return sendApiError(res, 404, 'LOAN_NOT_FOUND', 'Active loan was not found.');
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
    } catch (err: unknown) {
      next(err);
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
    sendApiError(res, 404, 'NOT_FOUND', 'API route not found.');
  });

  // Serve built frontend in production or when running the bundled dist/server.cjs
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

  // Global error handler — never leak stack traces
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return sendApiError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds the 10 MB upload limit.');
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return sendApiError(res, 400, 'INVALID_JSON', 'Malformed JSON request body.');
    }

    appLogger.error(
      { reqId: res.locals?.reqId, errName: err?.name || 'Error', errMsg: err?.message },
      'Unhandled API error'
    );
    return sendApiError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
  });

  const server = app.listen(requestedPort, '0.0.0.0', () => {
    console.log(`UdhaarAI server active on http://0.0.0.0:${requestedPort}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    appLogger.error({ port: requestedPort, errMsg: error.message }, 'Failed to bind server');
    throw error;
  });

  const gracefulShutdown = (signal: string) => {
    appLogger.info({ signal }, 'Received shutdown signal; closing server');
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

process.on('unhandledRejection', (reason: unknown) => {
  appLogger.error(
    { errName: reason instanceof Error ? reason.name : 'UnhandledRejection' },
    'Unhandled promise rejection'
  );
});

startServer();
