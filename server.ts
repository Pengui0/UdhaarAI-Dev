import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import dotenv from 'dotenv';
import type { z } from 'zod';
import {
  buildParseReport,
  parseRawStatementWithReport,
  parsePdfStatementWithReport,
  computeAnalytics,
  computeCreditScoreWithEngine,
  type ParsedAnalytics,
  type ParsedTxn,
} from './statementParser';
import { supabaseAdmin, getMerchantIdFromRequest } from './supabaseAdmin';
import { createDataStoreRepository, type DataStoreMode } from './server/db';
import { createLlmProvider, getLlmHealthInfo, type LlmProvider } from './server/llm';
import type { StatementImageTransaction } from './server/llm/types';
import {
  calculateLoanRepaymentTotals,
  estimateProjectedRepaymentMonths,
  projectedSkimsCoverRepayment,
} from './loanMath';
import { computeLast30DaysRepaymentLedger } from './server/repayment/ledgerEngine';
import { PollyTtsError, PollyTtsService } from './server/tts/pollyService';
import { computeEligibility } from './server/underwriting/eligibility';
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
  parseStatementImageBodySchema,
  parseStatementBodySchema,
  recalculateStatementBodySchema,
  repaymentCloseBodySchema,
  repaymentExtraBodySchema,
  repaymentPreviewBodySchema,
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
  eligible?: boolean;
}) {
  const { monthlyInflow, monthlyOutflow, volatilityScore, lowBalanceDays, eligible = true } = params;
  const netMonthlyCashflow = Math.max(0, monthlyInflow - monthlyOutflow);
  const savingsRate = monthlyInflow ? Math.round((netMonthlyCashflow / monthlyInflow) * 100) : 0;
  const baseCreditCapacity = Math.round((monthlyInflow * 1.75) / 10000) * 10000;
  const volatilityDiscount = Math.max(0.75, 1 - (volatilityScore / 100));
  const eligibleAmount = eligible
    ? Math.max(25000, Math.round((baseCreditCapacity * volatilityDiscount) / 5000) * 5000)
    : 0;
  const recommendedSkimRate = monthlyInflow > 120000 ? 5.0 : monthlyInflow > 80000 ? 6.0 : 7.0;
  const interestRateMonthly = 1.15;
  // The skim is taken from incoming sales. Estimate a term long enough for
  // projected skims to cover principal plus the demo's flat simple interest.
  const recommendedTenureMonths = estimateProjectedRepaymentMonths(
    eligibleAmount,
    monthlyInflow,
    interestRateMonthly,
    recommendedSkimRate
  );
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

const ANON_COOKIE_NAME = 'udhaarai_sid';
const ANON_TTL_SECONDS = 7 * 24 * 60 * 60;

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

async function resolveMerchantContext(
  req: Request,
  res: Response,
  storeMode: DataStoreMode
): Promise<{ merchantId: string | null; ttlEpoch?: number; isAnonymous: boolean }> {
  const authedId = await getMerchantIdFromRequest(req.headers.authorization);
  if (authedId) {
    return { merchantId: authedId, isAnonymous: false };
  }

  if (storeMode === 'dynamodb') {
    const existing = readCookie(req, ANON_COOKIE_NAME);
    const sid = existing && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)
      ? existing
      : crypto.randomUUID();
    if (sid !== existing) {
      const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
      res.setHeader(
        'Set-Cookie',
        `${ANON_COOKIE_NAME}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ANON_TTL_SECONDS}${isHttps ? '; Secure' : ''}`
      );
    }
    return {
      merchantId: `anon_${sid}`,
      ttlEpoch: Math.floor(Date.now() / 1000) + ANON_TTL_SECONDS,
      isAnonymous: true,
    };
  }

  return { merchantId: null, isAnonymous: false };
}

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

export async function createServerApp() {
  const app = express();
  // 2 trusted reverse-proxy hops: Amazon CloudFront -> local nginx -> Express.
  // Express stops after trusting those 2 rightmost hops so client-forged
  // X-Forwarded-For entries cannot spoof rate limits.
  app.set('trust proxy', 2);

  const isBundledServer = typeof __filename === 'string' && path.basename(__filename) === 'server.cjs';
  const isProduction = process.env.NODE_ENV === 'production' || isBundledServer;

  if (isProduction) {
    app.use(createHelmetMiddleware());
  }
  app.use(createCorsMiddleware());
  app.use(requestLoggerMiddleware);
  app.use(express.json({ limit: '15mb' }));

  const { uploadLimiter, llmLimiter, speakLimiter } = createRouteRateLimiters();
  const dataRepo = createDataStoreRepository({ supabaseAdmin });
  const llmProvider: LlmProvider = createLlmProvider();
  const pollyService = new PollyTtsService();
  const latestSessionTransactions = new Map<string, ParsedTxn[]>();

  function logConsentMetadata(
    reqId: unknown,
    consent?: { version: string; timestamp: string }
  ): void {
    if (!consent) return;
    appLogger.info(
      {
        reqId,
        event: 'simple_consent',
        consentVersion: consent.version,
        consentTimestamp: consent.timestamp,
      },
      'Simple consent metadata recorded'
    );
  }

  async function persistParsedStatement(
    merchantId: string | null,
    analytics: ParsedAnalytics,
    creditScoreEstimate: number,
    underwriting: ReturnType<typeof computeUnderwriting>,
    transactions: ParsedTxn[],
    ttlEpoch?: number
  ) {
    latestSessionTransactions.set(merchantId || 'demo-merchant', transactions.slice(0, 5000));
    if (!merchantId) return null;
    if (dataRepo.mode === 'memory') return null;

    const reportRow = await dataRepo.saveCashflowReport(
      merchantId,
      analytics,
      creditScoreEstimate,
      underwriting,
      ttlEpoch
    );
    if (reportRow) {
      await dataRepo.saveTransactions(merchantId, reportRow.id, transactions, ttlEpoch);
    }
    return reportRow;
  }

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
      dataStore: dataRepo.mode,
      llmProvider: llmHealth.activeProvider,
      integrations: {
        bedrock: llmHealth.bedrockConfigured,
        gemini: llmHealth.geminiConfigured,
        polly: pollyService.isConfigured(),
        dynamodb: dataRepo.mode === 'dynamodb',
        supabaseAdmin: !!supabaseAdmin,
      },
      aiConfigured: llmHealth.activeProvider !== 'deterministic',
      activeLoansCount: dataRepo.getActiveLoansCount(),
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
      logConsentMetadata(res.locals.reqId, body.consent);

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

      const { merchantId, ttlEpoch } = await resolveMerchantContext(req, res, dataRepo.mode);
      const { transactions: parsedTransactions, report: rawParseReport } =
        parseRawStatementWithReport(rawText);
      if (parsedTransactions.length < 5) {
        return sendApiError(
          res,
          422,
          'INSUFFICIENT_TRANSACTIONS',
          `Only parsed ${parsedTransactions.length} valid rows. Expected CSV columns: date (YYYY-MM-DD), direction (CREDIT/DEBIT), amount, memo.`
        );
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions, res);
      const parseReport = buildParseReport(rawParseReport, transactions);

      const analytics = computeAnalytics(transactions);
      const businessTxns = transactions.filter((t) => t.category !== 'PERSONAL_TRANSFER');
      const txnCounts = {
        creditCount: businessTxns.filter((t) => t.direction === 'CREDIT').length,
        debitCount: businessTxns.filter((t) => t.direction === 'DEBIT').length,
        totalCount: businessTxns.length,
      };
      const eligibility = computeEligibility(analytics, txnCounts);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const creditScoreEstimate = scoreResult.creditScore;
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
        eligible: eligibility.decision === 'ELIGIBLE',
      });

      const reportRow = await persistParsedStatement(
        merchantId,
        analytics,
        creditScoreEstimate,
        underwriting,
        transactions,
        ttlEpoch
      );

      res.json({
        success: true,
        transactionCount: transactions.length,
        txnCounts,
        parseReport,
        transactions: transactions.slice(0, 5000), // cap payload size
        analytics,
        creditScoreEstimate,
        underwriting,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
        savedReport: reportRow || null,
        scoringEngine: scoreResult.engine,
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 2B. PDF PASSBOOK PARSING (in-memory only, max 10 MB)
  app.post('/api/parse-pdf-statement', uploadLimiter, async (req, res) => {
    let parser: PDFParse | null = null;
    try {
      const body = validateBody(parsePdfStatementBodySchema, req, res);
      if (!body) return;
      logConsentMetadata(res.locals.reqId, body.consent);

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

      const { merchantId, ttlEpoch } = await resolveMerchantContext(req, res, dataRepo.mode);
      parser = new PDFParse({ data: pdfBytes });
      const extraction = await parser.getText();
      const { transactions: parsedTransactions, report: rawParseReport } =
        parsePdfStatementWithReport(extraction.text);
      if (parsedTransactions.length < 5) {
        return sendApiError(
          res,
          422,
          'INSUFFICIENT_TRANSACTIONS',
          'We could not read enough transactions from this PDF. Upload a text-based bank statement with CR/DR entries, or export the statement as CSV.'
        );
      }

      const transactions = await enrichTransactionsWithLlm(parsedTransactions, res);
      const parseReport = buildParseReport(rawParseReport, transactions);

      const analytics = computeAnalytics(transactions);
      const businessTxns = transactions.filter((t) => t.category !== 'PERSONAL_TRANSFER');
      const txnCounts = {
        creditCount: businessTxns.filter((t) => t.direction === 'CREDIT').length,
        debitCount: businessTxns.filter((t) => t.direction === 'DEBIT').length,
        totalCount: businessTxns.length,
      };
      const eligibility = computeEligibility(analytics, txnCounts);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const creditScoreEstimate = scoreResult.creditScore;
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
        eligible: eligibility.decision === 'ELIGIBLE',
      });

      const reportRow = await persistParsedStatement(
        merchantId,
        analytics,
        creditScoreEstimate,
        underwriting,
        transactions,
        ttlEpoch
      );

      return res.json({
        success: true,
        transactionCount: transactions.length,
        txnCounts,
        parseReport,
        transactions: transactions.slice(0, 5000),
        analytics,
        creditScoreEstimate,
        underwriting,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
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

  // Image extraction is opt-in and handled by the configured Gemini provider.
  app.post('/api/parse-image-statement', uploadLimiter, async (req, res, next) => {
    try {
      const body = validateBody(parseStatementImageBodySchema, req, res);
      if (!body) return;
      logConsentMetadata(res.locals.reqId, body.consent);
      if (
        !llmProvider.extractStatementImage ||
        llmProvider.name !== 'gemini' ||
        !process.env.GEMINI_API_KEY?.trim()
      ) {
        return sendApiError(
          res,
          503,
          'IMAGE_READER_NOT_CONFIGURED',
          'Photo reading needs LLM_PROVIDER=gemini and a GEMINI_API_KEY. You can still upload CSV, TXT, or PDF files.'
        );
      }

      const imageBytes = Buffer.from(body.imageBase64, 'base64');
      if (imageBytes.length === 0 || imageBytes.length > 8 * 1024 * 1024) {
        return sendApiError(res, 413, 'IMAGE_TOO_LARGE', 'Choose an image smaller than 8 MB.');
      }
      const signatures: Record<string, (bytes: Buffer) => boolean> = {
        'image/jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
        'image/png': (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        'image/webp': (bytes) => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
      };
      if (!signatures[body.mimeType](imageBytes)) {
        return sendApiError(res, 415, 'INVALID_IMAGE', 'The image type did not match its file data. Choose a JPG, PNG, or WebP photo.');
      }

      let extracted: StatementImageTransaction[];
      try {
        extracted = await llmProvider.extractStatementImage(
          imageBytes.toString('base64'),
          body.mimeType
        );
      } catch (error) {
        appLogger.warn({ reqId: res.locals.reqId, errName: (error as Error)?.name }, 'Statement photo extraction failed');
        return sendApiError(
          res,
          502,
          'IMAGE_READER_FAILED',
          'We could not read this photo right now. Check your connection, then try a brighter, sharper image or use a statement PDF/CSV.'
        );
      }
      if (extracted.length < 5) {
        return sendApiError(
          res,
          422,
          'INSUFFICIENT_IMAGE_TRANSACTIONS',
          'The photo did not contain at least five clear transaction rows. Try a sharper, brighter photo or upload a statement PDF/CSV.'
        );
      }

      const rows = extracted.map((item) =>
        `${item.date},${item.direction},${item.amount},${item.memo.replace(/[\r\n,]+/g, ' ')}`
      );
      const { transactions: parsedTransactions, report: rawParseReport } =
        parseRawStatementWithReport(`date,direction,amount,memo\n${rows.join('\n')}`);
      const transactions = await enrichTransactionsWithLlm(parsedTransactions, res);
      const parseReport = buildParseReport(rawParseReport, transactions);
      const analytics = computeAnalytics(transactions);
      const businessTxns = transactions.filter((txn) => txn.category !== 'PERSONAL_TRANSFER');
      const txnCounts = {
        creditCount: businessTxns.filter((txn) => txn.direction === 'CREDIT').length,
        debitCount: businessTxns.filter((txn) => txn.direction === 'DEBIT').length,
        totalCount: businessTxns.length,
      };
      const eligibility = computeEligibility(analytics, txnCounts);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
        eligible: eligibility.decision === 'ELIGIBLE',
      });
      const { merchantId, ttlEpoch } = await resolveMerchantContext(req, res, dataRepo.mode);
      const reportRow = await persistParsedStatement(
        merchantId,
        analytics,
        scoreResult.creditScore,
        underwriting,
        transactions,
        ttlEpoch
      );

      return res.json({
        success: true,
        source: 'image',
        transactionCount: transactions.length,
        txnCounts,
        parseReport,
        transactions: transactions.slice(0, 5000),
        analytics,
        creditScoreEstimate: scoreResult.creditScore,
        underwriting,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
        savedReport: reportRow || null,
        scoringEngine: scoreResult.engine,
      });
    } catch (err) {
      next(err);
    }
  });

  // 2B-2. RECALCULATE STATEMENT ANALYTICS AFTER USER CATEGORY EDIT
  app.post('/api/recalculate-statement', async (req, res, next) => {
    try {
      const body = validateBody(recalculateStatementBodySchema, req, res);
      if (!body) return;

      const transactions = body.transactions as ParsedTxn[];
      const rawStats = body.rawStats ?? {
        totalRows: transactions.length,
        duplicatesRemoved: 0,
        rejectedRows: [],
      };
      const parseReport = buildParseReport(rawStats, transactions);
      const analytics = computeAnalytics(transactions);
      const businessTxns = transactions.filter((t) => t.category !== 'PERSONAL_TRANSFER');
      const txnCounts = {
        creditCount: businessTxns.filter((t) => t.direction === 'CREDIT').length,
        debitCount: businessTxns.filter((t) => t.direction === 'DEBIT').length,
        totalCount: businessTxns.length,
      };
      const eligibility = computeEligibility(analytics, txnCounts);
      const scoreResult = computeCreditScoreWithEngine(analytics);
      const underwriting = computeUnderwriting({
        monthlyInflow: analytics.avgMonthlyIncome,
        monthlyOutflow: analytics.avgMonthlyExpenses,
        volatilityScore: analytics.volatilityScore,
        lowBalanceDays: analytics.lowBalanceDays,
        eligible: eligibility.decision === 'ELIGIBLE',
      });
      const { merchantId } = await resolveMerchantContext(req, res, dataRepo.mode);
      latestSessionTransactions.set(merchantId || 'demo-merchant', transactions.slice(0, 5000));

      return res.json({
        success: true,
        transactionCount: transactions.length,
        txnCounts,
        parseReport,
        transactions: transactions.slice(0, 5000),
        analytics,
        creditScoreEstimate: scoreResult.creditScore,
        underwriting,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
        scoringEngine: scoreResult.engine,
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 2C. FETCH LAST SAVED REPORT + ACTIVE LOAN FOR THIS MERCHANT (for auto-reload on login or DynamoDB anonymous session)
  app.get('/api/my-latest-report', async (req, res, next) => {
    try {
      const { merchantId } = await resolveMerchantContext(req, res, dataRepo.mode);
      if (!merchantId || dataRepo.mode === 'memory') {
        return res.json({ success: true, report: null, loan: null, skimEvents: [] });
      }

      const reportRow = await dataRepo.getLatestCashflowReport(merchantId);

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
          const refreshedReport = await dataRepo.updateCashflowReportOffer(merchantId, reportRow.id, underwriting);
          if (refreshedReport) Object.assign(reportRow, refreshedReport);
        }
      }

      const loanRow = await dataRepo.getActiveLoan(merchantId);
      const skimRows = loanRow
        ? await dataRepo.listSkimEvents(merchantId, loanRow.id, 100)
        : [];

      // The ledger is the audit trail. Reconcile legacy rows whose aggregate
      // loan columns were not updated correctly, so a refresh cannot erase
      // repayments that are already recorded as skim events.
      if (loanRow && skimRows.length > 0) {
        const ledgerRepaid = skimRows.reduce((sum, event) => sum + (Number(event.skim_amount) || 0), 0);
        const recordedRepaid = Number(loanRow.amount_repaid) || 0;
        if (ledgerRepaid > recordedRepaid) {
          const outstandingBalance = Math.max(0, Number(loanRow.total_repayable) - ledgerRepaid);
          const status = outstandingBalance <= 0 ? 'CLOSED' : 'ACTIVE';
          await dataRepo.updateLoanBalance(merchantId, loanRow.id, {
            amount_repaid: ledgerRepaid,
            outstanding_balance: outstandingBalance,
            status,
          });
          loanRow.amount_repaid = ledgerRepaid;
          loanRow.outstanding_balance = outstandingBalance;
          loanRow.status = status;
        }
      }

      res.json({ success: true, report: reportRow || null, loan: loanRow || null, skimEvents: skimRows });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 2D. DELETE MERCHANT SESSION OR ACCOUNT RECORDS
  app.delete('/api/my-data', async (req, res, next) => {
    try {
      const authedId = await getMerchantIdFromRequest(req.headers.authorization);
      if (dataRepo.mode === 'supabase' && !authedId) {
        return sendApiError(res, 401, 'UNAUTHORIZED', 'Sign in is required to delete account records.');
      }

      const existingSid = readCookie(req, ANON_COOKIE_NAME);
      const validAnonSid =
        existingSid && /^[a-zA-Z0-9_-]{16,64}$/.test(existingSid) ? existingSid : null;
      const targetMerchantId =
        authedId || (dataRepo.mode === 'dynamodb' && validAnonSid ? `anon_${validAnonSid}` : 'demo-merchant');

      const deletedCount = await dataRepo.deleteMerchantData(targetMerchantId);
      latestSessionTransactions.delete(targetMerchantId);
      latestSessionTransactions.delete('demo-merchant');

      const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
      res.setHeader(
        'Set-Cookie',
        `${ANON_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`
      );

      appLogger.info(
        {
          reqId: res.locals.reqId,
          event: 'my_data_deleted',
          mode: dataRepo.mode,
          deletedCount,
        },
        'Merchant session data deleted'
      );

      return res.json({
        success: true,
        deleted: true,
        deletedCount,
        mode: dataRepo.mode,
      });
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
        monthsCovered = 3,
        creditCount = 30,
        requestedAmount,
        requestedTenureMonths,
      } = body;

      const eligibility = computeEligibility(
        {
          monthsCovered,
          avgMonthlyIncome: monthlyInflow,
          avgMonthlyExpenses: monthlyOutflow,
          lowBalanceDays,
          topCustomerConcentration,
        },
        { creditCount }
      );

      const {
        netMonthlyCashflow,
        savingsRate,
        eligibleAmount,
        interestRateMonthly,
        recommendedTenureMonths,
        recommendedSkimRate,
        riskTier,
      } = computeUnderwriting({
        monthlyInflow,
        monthlyOutflow,
        volatilityScore,
        lowBalanceDays,
        eligible: eligibility.decision === 'ELIGIBLE',
      });

      let offer: {
        maxAmount: number;
        minAmount: number;
        selectedAmount: number;
        step: number;
        tenureMonths: number;
        allowedTenures: number[];
        minFeasibleTenure: number;
        interestRateMonthly: number;
        monthlyCost: number;
        totalCost: number;
        totalToRepay: number;
        skimRatePercent: number;
        workedExampleOn100: { sale: number; toLoan: number; kept: number };
      } | null = null;

      if (eligibility.decision !== 'ELIGIBLE') {
        if (requestedAmount !== undefined) {
          return res.status(409).json({
            success: false,
            error: {
              code: 'NOT_ELIGIBLE',
              message: 'Statement is not eligible for a loan offer yet.',
            },
            decision: eligibility.decision,
            reasons: eligibility.reasons,
            checks: eligibility.checks,
          });
        }
      } else {
        const minLimit = Math.min(25000, eligibleAmount);
        if (requestedAmount !== undefined) {
          if (!Number.isInteger(requestedAmount) || requestedAmount % 5000 !== 0) {
            return sendApiError(
              res,
              400,
              'INVALID_REQUESTED_AMOUNT',
              'requestedAmount must be a positive multiple of 5000.'
            );
          }
          if (requestedAmount < minLimit || requestedAmount > eligibleAmount) {
            return sendApiError(
              res,
              400,
              'AMOUNT_OUT_OF_RANGE',
              `requestedAmount must be between ${minLimit} and ${eligibleAmount}.`
            );
          }
        }

        const selectedAmount = requestedAmount ?? eligibleAmount;
        const minFeasibleTenure = estimateProjectedRepaymentMonths(
          selectedAmount,
          monthlyInflow,
          interestRateMonthly,
          recommendedSkimRate,
          120
        );
        const standardWindows = [3, 6, 9, 12, 18, 24, 36, 48, 60];
        const allowedTenures = Array.from(
          new Set([
            minFeasibleTenure,
            ...standardWindows.filter((m) =>
              projectedSkimsCoverRepayment(
                selectedAmount,
                monthlyInflow,
                recommendedSkimRate,
                interestRateMonthly,
                m
              )
            ),
          ])
        )
          .filter((m) => m >= minFeasibleTenure && m <= 120)
          .sort((a, b) => a - b)
          .slice(0, 5);

        if (requestedTenureMonths !== undefined) {
          if (
            !projectedSkimsCoverRepayment(
              selectedAmount,
              monthlyInflow,
              recommendedSkimRate,
              interestRateMonthly,
              requestedTenureMonths
            )
          ) {
            return sendApiError(
              res,
              400,
              'INVALID_REQUESTED_TENURE',
              `requestedTenureMonths must be at least ${minFeasibleTenure} months to cover repayment.`
            );
          }
        }

        const selectedTenure = requestedTenureMonths ?? minFeasibleTenure;
        const totals = calculateLoanRepaymentTotals(
          selectedAmount,
          interestRateMonthly,
          selectedTenure
        );
        const skimOn100 = Math.round(recommendedSkimRate * 10) / 10;

        offer = {
          maxAmount: eligibleAmount,
          minAmount: minLimit,
          selectedAmount,
          step: 5000,
          tenureMonths: selectedTenure,
          allowedTenures,
          minFeasibleTenure,
          interestRateMonthly,
          monthlyCost: totals.monthlyInterest,
          totalCost: totals.totalInterest,
          totalToRepay: totals.totalRepayable,
          skimRatePercent: recommendedSkimRate,
          workedExampleOn100: {
            sale: 100,
            toLoan: skimOn100,
            kept: Math.max(0, Math.round((100 - skimOn100) * 10) / 10),
          },
        };
      }

      const scoreResult = computeCreditScoreWithEngine({
        avgMonthlyIncome: monthlyInflow,
        avgMonthlyExpenses: monthlyOutflow,
        volatilityScore,
        lowBalanceDays,
        topCustomerConcentration,
      });
      const creditScoreEstimate = scoreResult.creditScore;

      res.json({
        success: true,
        simulated: true,
        disclaimer: 'This is a simulated demonstration offer for evaluation only, not a real loan offer.',
        underwritingId: `UND-${Date.now().toString(36).toUpperCase()}`,
        scoringEngine: scoreResult.engine,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
        offer,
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
          scoringEngine: scoreResult.engine,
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
      const { merchantId, ttlEpoch } = await resolveMerchantContext(req, res, dataRepo.mode);
      if (dataRepo.mode === 'supabase' && !merchantId) {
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

      // Server-side eligibility gate: never trust any client-sent decision.
      const eligibility = computeEligibility(
        analytics
          ? {
              monthsCovered: Number(analytics.monthsCovered ?? 3),
              avgMonthlyIncome: Number(analytics.avgMonthlyIncome ?? 0),
              avgMonthlyExpenses: Number(analytics.avgMonthlyExpenses ?? 0),
              lowBalanceDays: Number(analytics.lowBalanceDays ?? 0),
              topCustomerConcentration: Number(analytics.topCustomerConcentration ?? 0),
            }
          : {
              monthsCovered: 0,
              avgMonthlyIncome: 0,
              avgMonthlyExpenses: 0,
              lowBalanceDays: 0,
              topCustomerConcentration: 0,
            },
        { creditCount: analytics ? Number(analytics.creditCount ?? 30) : 0 }
      );

      if (eligibility.decision !== 'ELIGIBLE') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'NOT_ELIGIBLE',
            message: 'Loan cannot be disbursed because eligibility checks did not pass.',
          },
          decision: eligibility.decision,
          reasons: eligibility.reasons,
          checks: eligibility.checks,
        });
      }

      const calculatedOffer = computeUnderwriting({
        monthlyInflow: Number(analytics?.avgMonthlyIncome ?? 0),
        monthlyOutflow: Number(analytics?.avgMonthlyExpenses ?? 0),
        volatilityScore: Number(analytics?.volatilityScore ?? 0),
        lowBalanceDays: Number(analytics?.lowBalanceDays ?? 0),
        eligible: true,
      });
      if (numericDisbursedAmount > calculatedOffer.eligibleAmount) {
        return sendApiError(res, 409, 'AMOUNT_EXCEEDS_DEMO_LIMIT', 'The requested amount is above the limit calculated from this statement.');
      }
      if (
        numericInterestRate !== calculatedOffer.interestRateMonthly ||
        numericSkimPercentage !== calculatedOffer.recommendedSkimRate
      ) {
        return sendApiError(res, 409, 'OFFER_TERMS_CHANGED', 'The rate or skim does not match the offer calculated from this statement. Recheck the offer and try again.');
      }
      if (!projectedSkimsCoverRepayment(
        numericDisbursedAmount,
        Number(analytics?.avgMonthlyIncome ?? 0),
        numericSkimPercentage,
        numericInterestRate,
        numericTenureMonths
      )) {
        const minimumMonths = estimateProjectedRepaymentMonths(
          numericDisbursedAmount,
          Number(analytics?.avgMonthlyIncome ?? 0),
          numericInterestRate,
          numericSkimPercentage
        );
        return sendApiError(
          res,
          409,
          'REPAYMENT_WINDOW_TOO_SHORT',
          `At the statement's average monthly inflow, this amount needs about ${minimumMonths} months at the selected skim rate.`
        );
      }

      const { totalInterest, totalRepayable } = calculateLoanRepaymentTotals(
        numericDisbursedAmount,
        numericInterestRate,
        numericTenureMonths
      );

      // Use the same ML scorer as /api/parse-statement and /api/underwrite;
      // fall back to neutral 620 only when the caller omits analytics.
      const scoreResult = analytics
        ? computeCreditScoreWithEngine({
            avgMonthlyIncome: Number(analytics.avgMonthlyIncome ?? numericDisbursedAmount / 1.75),
            avgMonthlyExpenses: Number(analytics.avgMonthlyExpenses ?? numericDisbursedAmount / 2.5),
            volatilityScore: Number(analytics.volatilityScore ?? 20),
            lowBalanceDays: Number(analytics.lowBalanceDays ?? 3),
            topCustomerConcentration: Number(analytics.topCustomerConcentration ?? 20),
          })
        : null;
      const creditScore = scoreResult ? scoreResult.creditScore : 620;
      const scoringEngine = scoreResult ? scoreResult.engine : 'neutral-default';

      const effectiveMerchantId = merchantId || 'demo-merchant';
      const createdLoan = await dataRepo.createLoan(
        effectiveMerchantId,
        {
          merchant_name: merchantName,
          shop_name: shopName,
          lender_name: lenderName,
          disbursed_amount: numericDisbursedAmount,
          total_repayable: totalRepayable,
          amount_repaid: 0,
          outstanding_balance: totalRepayable,
          interest_rate_monthly: numericInterestRate,
          skim_percentage: numericSkimPercentage,
          tenure_months: numericTenureMonths,
          credit_score: creditScore,
          status: 'ACTIVE',
        },
        ttlEpoch
      );

      const disbursedDate = new Date(createdLoan.created_at).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      res.json({
        success: true,
        decision: eligibility.decision,
        reasons: eligibility.reasons,
        checks: eligibility.checks,
        loan: {
          id: createdLoan.id,
          merchantName,
          shopName,
          lenderName: createdLoan.lender_name,
          disbursedAmount: createdLoan.disbursed_amount,
          totalRepayable: createdLoan.total_repayable,
          amountRepaid: createdLoan.amount_repaid,
          outstandingBalance: createdLoan.outstanding_balance,
          skimPercentage: createdLoan.skim_percentage,
          interestRateMonthly: createdLoan.interest_rate_monthly,
          tenureMonths: createdLoan.tenure_months,
          creditScore: createdLoan.credit_score,
          scoringEngine,
          disbursedDate,
          status: 'ACTIVE',
          skimHistory: [],
          dbLoanId: dataRepo.mode === 'memory' ? null : createdLoan.id,
        },
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  async function applyRepaymentTransaction(
    req: Request,
    res: Response,
    params: {
      loanId?: string;
      dbLoanId?: string | null;
      incomingAmount: number;
      customerName: string;
      customerVpa: string;
      skimRatePercent: number;
      repaymentType: 'AUTO_SKIM' | 'DIRECT_REPAYMENT';
      closeFullBalance?: boolean;
    }
  ) {
    const { merchantId, ttlEpoch } = await resolveMerchantContext(req, res, dataRepo.mode);
    if (dataRepo.mode === 'supabase' && !merchantId) {
      return sendApiError(res, 401, 'UNAUTHORIZED', 'Sign in is required to record a repayment.');
    }

    const targetLoanId = params.dbLoanId || params.loanId;
    if (!targetLoanId) {
      return sendApiError(res, 404, 'LOAN_NOT_FOUND', 'Active loan was not found.');
    }

    const effectiveMerchantId = merchantId || 'demo-merchant';
    const loanRow = await dataRepo.getLoanById(effectiveMerchantId, targetLoanId);
    if (!loanRow) {
      return sendApiError(res, 404, 'LOAN_NOT_FOUND', 'Active loan was not found.');
    }

    if (loanRow.status === 'CLOSED' || Number(loanRow.outstanding_balance) <= 0) {
      return sendApiError(res, 400, 'LOAN_SETTLED', 'Loan is already settled.');
    }

    const remainingPayoff = Math.max(
      0,
      Math.round(
        Math.min(
          Number(loanRow.outstanding_balance),
          Number(loanRow.total_repayable) - Number(loanRow.amount_repaid)
        ) * 100
      ) / 100
    );

    const isDirectRepayment = params.closeFullBalance || params.repaymentType === 'DIRECT_REPAYMENT';
    const receivedAmount = params.closeFullBalance
      ? remainingPayoff
      : Math.round(params.incomingAmount * 100) / 100;
    const appliedSkimRate = isDirectRepayment ? 100 : params.skimRatePercent;
    const requestedSkim = Math.round(receivedAmount * (appliedSkimRate / 100) * 100) / 100;
    const skimAmount = params.closeFullBalance
      ? remainingPayoff
      : Math.round(Math.min(requestedSkim, remainingPayoff) * 100) / 100;
    const netMerchantSettled = Math.max(0, Math.round((receivedAmount - skimAmount) * 100) / 100);

    const newAmountRepaid = Math.min(
      Number(loanRow.total_repayable),
      Math.round((Number(loanRow.amount_repaid) + skimAmount) * 100) / 100
    );
    const newOutstanding = Math.max(
      0,
      Math.round((Number(loanRow.total_repayable) - newAmountRepaid) * 100) / 100
    );
    const nextStatus: 'ACTIVE' | 'CLOSED' = newOutstanding <= 0 ? 'CLOSED' : 'ACTIVE';

    await dataRepo.updateLoanBalance(effectiveMerchantId, loanRow.id, {
      amount_repaid: newAmountRepaid,
      outstanding_balance: newOutstanding,
      status: nextStatus,
    });

    const savedEvent = await dataRepo.addSkimEvent(
      effectiveMerchantId,
      loanRow.id,
      {
        customer_name: params.customerName,
        customer_vpa: params.customerVpa,
        payment_amount: receivedAmount,
        skim_amount: skimAmount,
        net_settlement: netMerchantSettled,
        skim_percentage: appliedSkimRate,
        loan_balance_after: newOutstanding,
        repayment_type: isDirectRepayment ? 'DIRECT_REPAYMENT' : 'AUTO_SKIM',
      },
      ttlEpoch
    );

    const skimEvent = {
      id: savedEvent.id,
      timestamp: new Date(savedEvent.created_at).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
      customerName: savedEvent.customer_name,
      customerVpa: savedEvent.customer_vpa,
      paymentAmount: Number(savedEvent.payment_amount),
      skimAmount: Number(savedEvent.skim_amount),
      netSettlement: Number(savedEvent.net_settlement),
      skimPercentage: Number(savedEvent.skim_percentage),
      loanBalanceAfter: Number(savedEvent.loan_balance_after),
      repaymentType: savedEvent.repayment_type || (isDirectRepayment ? 'DIRECT_REPAYMENT' : 'AUTO_SKIM'),
    };

    return res.json({
      success: true,
      event: params.closeFullBalance ? 'LOAN_CLOSED_EARLY' : 'INCOMING_UPI_SKIM_SETTLED',
      timestamp: new Date().toISOString(),
      split: {
        incomingCustomerPayment: receivedAmount,
        autoSkimDeduction: skimAmount,
        netMerchantBankSettled: netMerchantSettled,
        skimRatePercent: appliedSkimRate,
        loanBalanceAfter: newOutstanding,
      },
      skimEvent,
      loan: {
        amountRepaid: newAmountRepaid,
        outstandingBalance: newOutstanding,
        status: nextStatus === 'CLOSED' ? 'SETTLED' : 'ACTIVE',
      },
    });
  }

  // 5. PAYMENT GATEWAY REPAYMENT AUTO-SKIM WEBHOOK
  app.post('/api/repayment/skim', async (req, res, next) => {
    try {
      const body = validateBody(repaymentSkimBodySchema, req, res);
      if (!body) return;
      await applyRepaymentTransaction(req, res, body);
    } catch (err: unknown) {
      next(err);
    }
  });

  // 5B. EXTRA DIRECT LOAN REPAYMENT
  app.post('/api/repayment/extra', async (req, res, next) => {
    try {
      const body = validateBody(repaymentExtraBodySchema, req, res);
      if (!body) return;
      await applyRepaymentTransaction(req, res, {
        loanId: body.loanId,
        dbLoanId: body.dbLoanId,
        incomingAmount: body.amount,
        customerName: 'Extra loan payment',
        customerVpa: 'direct@udhaarai',
        skimRatePercent: 100,
        repaymentType: 'DIRECT_REPAYMENT',
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 5C. CLOSE LOAN EARLY
  app.post('/api/repayment/close', async (req, res, next) => {
    try {
      const body = validateBody(repaymentCloseBodySchema, req, res);
      if (!body) return;
      await applyRepaymentTransaction(req, res, {
        loanId: body.loanId,
        dbLoanId: body.dbLoanId,
        incomingAmount: 0,
        customerName: 'Early loan closure',
        customerVpa: 'closure@udhaarai',
        skimRatePercent: 100,
        repaymentType: 'DIRECT_REPAYMENT',
        closeFullBalance: true,
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 5D. SERVER-COMPUTED LAST-30-DAYS REPAYMENT LEDGER & PROJECTION
  app.post('/api/repayment/preview', async (req, res, next) => {
    try {
      const body = validateBody(repaymentPreviewBodySchema, req, res);
      if (!body) return;

      const { merchantId } = await resolveMerchantContext(req, res, dataRepo.mode);
      if (dataRepo.mode === 'supabase' && !merchantId) {
        return sendApiError(res, 401, 'UNAUTHORIZED', 'Sign in is required to view repayment schedule.');
      }

      const effectiveMerchantId = merchantId || 'demo-merchant';
      const targetLoanId = body.dbLoanId || body.loanId;
      const loanRow = targetLoanId ? await dataRepo.getLoanById(effectiveMerchantId, targetLoanId) : null;

      let sourceTransactions: Array<{
        id?: string;
        date: string;
        direction: string;
        amount: number;
        counterparty?: string;
        memo?: string;
      }> = [];

      const cached = latestSessionTransactions.get(effectiveMerchantId);
      if (cached && cached.length > 0) {
        sourceTransactions = cached;
      } else if (Array.isArray(body.transactions)) {
        sourceTransactions = body.transactions;
      }

      const totalRepayable = loanRow
        ? Number(loanRow.total_repayable)
        : Number(body.totalRepayable ?? 0);
      const outstandingBalance = loanRow
        ? Number(loanRow.outstanding_balance)
        : Number(body.outstandingBalance ?? totalRepayable);
      const skimPercentage = loanRow
        ? Number(loanRow.skim_percentage)
        : Number(body.skimPercentage ?? 0);
      const createdAt = loanRow ? loanRow.created_at : body.createdAt;

      const ledger = computeLast30DaysRepaymentLedger(sourceTransactions, {
        startingBalance: outstandingBalance,
        outstandingBalance,
        skimPercentage,
        createdAt,
      });

      res.json({
        success: true,
        ...ledger,
      });
    } catch (err: unknown) {
      next(err);
    }
  });

  // 6. LIVE TRANSACTION STREAM SIMULATOR GENERATOR
  app.get('/api/stream/random-tx', (_req, res) => {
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
    app.get('*', (_req, res) => {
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

  return app;
}

async function startServer() {
  const app = await createServerApp();
  const requestedPort = Number(process.env.PORT) || 3000;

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

if (!process.env.UDHAAR_SKIP_AUTO_START) {
  startServer();
}
