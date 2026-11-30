import {
  LanguageCode,
  MerchantPersona,
  CashflowReportData,
  SkimPaymentResult,
  ActiveLoan,
  StatementParseReport,
} from '../types';
import { SoundboxAudioService } from './soundboxAudio';
import { getSupabaseClient } from '../lib/supabaseClient';

async function authHeaders(): Promise<Record<string, string>> {
  const client = await getSupabaseClient();
  if (!client) {
    return { 'Content-Type': 'application/json' };
  }
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function extractApiError(json: any, fallback: string): string {
  if (json?.error && typeof json.error === 'object' && typeof json.error.message === 'string') {
    return json.error.message;
  }
  if (typeof json?.error === 'string' && json.error) {
    return json.error;
  }
  return fallback;
}

export interface ApiServiceErrorDetails {
  status?: number;
  decision?: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
  reasons?: string[];
  checks?: Array<{
    code: string;
    passed: boolean;
    actual: number;
    required: number;
  }>;
}

export class ApiServiceError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly details?: ApiServiceErrorDetails
  ) {
    super(message);
    this.name = 'ApiServiceError';
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 15_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('The request timed out. Please check your connection and try again.');
    }
    throw new Error('Could not reach the UdhaarAI server. Please try again.');
  } finally {
    window.clearTimeout(timer);
  }
}

export interface EvalResultsSummary {
  exists: boolean;
  date: string;
  commitHash: string;
  evaluatedRows: number;
  excludedExampleRows: number;
  warning: string | null;
  providers: Array<{
    provider: string;
    modelId: string;
    evaluatedRows: number;
    categoryAccuracy: number | null;
  }>;
}

export interface ParsedStatementResult {
  success: boolean;
  source?: 'image';
  transactionCount: number;
  txnCounts?: {
    creditCount: number;
    debitCount: number;
    totalCount: number;
  };
  parseReport?: StatementParseReport;
  transactions?: Array<{
    id: string;
    date: string;
    direction: 'CREDIT' | 'DEBIT';
    amount: number;
    memo: string;
    counterparty: string;
    category: MerchantPersona['transactions'][number]['category'];
  }>;
  analytics: {
    avgMonthlyIncome: number;
    avgMonthlyExpenses: number;
    volatilityScore: number;
    volatilityLabel: string;
    lowBalanceDays: number;
    topCustomerConcentration: number;
    topCustomerName: string;
    dailyTxnCount: number;
    monthsCovered: number;
    monthlyData: Array<{
      month: string;
      monthLabel: string;
      inflow: number;
      outflow: number;
      netCashflow: number;
      transactionCount: number;
      qrSharePercent: number;
    }>;
  };
  creditScoreEstimate: number;
  decision?: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
  reasons?: string[];
  checks?: Array<{
    code: string;
    passed: boolean;
    actual: number;
    required: number;
  }>;
  underwriting?: {
    eligibleAmount: number;
    interestRateMonthly: number;
    recommendedTenureMonths: number;
    recommendedSkimRate: number;
  };
  /** The report created from this exact upload, if it was persisted. */
  savedReport?: { id: string } | null;
  error?: string;
}

/**
 * Deterministic, fact-only vernacular copy. Unlike a persona description, every
 * amount and risk statement comes from the report currently on screen.
 */
export function buildDataDerivedExplanation(
  report: Pick<CashflowReportData, 'avgMonthlyIncome' | 'avgMonthlyExpenses' | 'volatilityScore' | 'volatilityLabel' | 'topCustomerConcentration' | 'dailyTxnCount' | 'eligibleAmount' | 'skimRatePercent'>,
  language: LanguageCode
): CashflowReportData['explanation'] {
  const money = (amount: number) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
  const income = money(report.avgMonthlyIncome);
  const expenses = money(report.avgMonthlyExpenses);
  const surplus = money(Math.max(0, report.avgMonthlyIncome - report.avgMonthlyExpenses));
  const limit = money(report.eligibleAmount);
  const volatility = `${Number(report.volatilityScore || 0).toFixed(1)}%`;
  const concentration = `${Number(report.topCustomerConcentration || 0).toFixed(1)}%`;
  const scans = Math.round(Number(report.dailyTxnCount) || 0);
  const skim = `${Number(report.skimRatePercent || 0)}%`;

  const copy: Record<LanguageCode, CashflowReportData['explanation']> = {
    en: {
      summary: `Your recorded monthly income is ${income} and business expenses are ${expenses}, leaving ${surplus} before repayments. Based on this statement data, the indicative working-capital limit is ${limit}.`,
      highlights: [`Cashflow volatility: ${volatility} (${report.volatilityLabel})`, `Top-customer concentration: ${concentration}; average ${scans} transactions daily.`, `${skim} of each eligible QR receipt is used for flexible repayment.`],
      audioTranscript: `Your recorded income is ${income}, expenses are ${expenses}, and the indicative limit is ${limit}.`,
    },
    hi: {
      summary: `आपकी सत्यापित मासिक आय ${income} और व्यावसायिक खर्च ${expenses} हैं, जिससे भुगतान से पहले ${surplus} की शुद्ध बचत रहती है। इसी स्टेटमेंट डेटा के आधार पर आपकी कार्यशील पूंजी सीमा ${limit} है।`,
      highlights: [`कैशफ्लो उतार-चढ़ाव: ${volatility} (${report.volatilityLabel})`, `सबसे बड़े ग्राहक की हिस्सेदारी ${concentration} है; औसतन ${scans} लेनदेन प्रतिदिन।`, `हर योग्य QR प्राप्ति से ${skim} लचीली पुनर्भुगतान कटौती होगी।`],
      audioTranscript: `आपकी सत्यापित मासिक आय ${income}, खर्च ${expenses}, और पात्र क्रेडिट सीमा ${limit} है।`,
    },
    ta: {
      summary: `உங்கள் சரிபார்க்கப்பட்ட மாத வருமானம் ${income}; வணிகச் செலவு ${expenses}. திருப்பிச் செலுத்துவதற்கு முன் மீதம் ${surplus}. இந்த அறிக்கைத் தரவின் அடிப்படையில் உங்கள் செயல்பாட்டு மூலதன வரம்பு ${limit}.`,
      highlights: [`பணப்புழக்க மாறுபாடு: ${volatility} (${report.volatilityLabel})`, `முக்கிய வாடிக்கையாளர் பங்கு ${concentration}; நாளுக்கு சராசரி ${scans} பரிவர்த்தனைகள்.`, `தகுதியான ஒவ்வொரு QR வரவிலும் ${skim} நெகிழ்வான திருப்பிச் செலுத்தல்.`],
      audioTranscript: `உங்கள் சரிபார்க்கப்பட்ட வருமானம் ${income}; தகுதியான வரம்பு ${limit}.`,
    },
    bn: {
      summary: `আপনার যাচাইকৃত মাসিক আয় ${income} এবং ব্যবসায়িক খরচ ${expenses}; পরিশোধের আগে অবশিষ্ট ${surplus}। এই স্টেটমেন্টের তথ্য অনুযায়ী আপনার কার্যকরী মূলধনের সীমা ${limit}।`,
      highlights: [`নগদ প্রবাহের ওঠানামা: ${volatility} (${report.volatilityLabel})`, `শীর্ষ গ্রাহকের অংশ ${concentration}; প্রতিদিন গড়ে ${scans} লেনদেন।`, `যোগ্য প্রতিটি QR প্রাপ্তি থেকে ${skim} নমনীয় পরিশোধ হবে।`],
      audioTranscript: `আপনার যাচাইকৃত আয় ${income}; যোগ্য সীমা ${limit}।`,
    },
    mr: {
      summary: `तुमचे पडताळलेले मासिक उत्पन्न ${income} आणि व्यवसाय खर्च ${expenses} आहेत; परतफेडीपूर्वी ${surplus} शिल्लक राहते. या स्टेटमेंटच्या आधारे तुमची खेळत्या भांडवलाची मर्यादा ${limit} आहे.`,
      highlights: [`रोख प्रवाहातील चढ-उतार: ${volatility} (${report.volatilityLabel})`, `सर्वात मोठ्या ग्राहकाचा वाटा ${concentration}; दररोज सरासरी ${scans} व्यवहार.`, `पात्र प्रत्येक QR प्राप्तीतून ${skim} लवचिक परतफेड होईल.`],
      audioTranscript: `तुमचे पडताळलेले उत्पन्न ${income}; पात्र मर्यादा ${limit} आहे.`,
    },
  };
  return copy[language];
}

export const apiService = {
  /**
   * Parses a REAL raw transaction export (CSV: date,direction,amount,memo)
   * into categorized transactions + analytics computed from the data —
   * no persona lookup, no hardcoded numbers.
   */
  async parseStatement(
    rawText: string,
    fileName?: string,
    mimeType?: string,
    consent?: { version: string; timestamp: string }
  ): Promise<ParsedStatementResult> {
    const res = await fetchWithTimeout(
      '/api/parse-statement',
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ rawText, fileName, mimeType, ...(consent ? { consent } : {}) }),
      },
      30_000
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Failed to parse statement'),
        json?.error?.code
      );
    }
    return json;
  },

  /** Extracts a text-based PDF statement on the server and returns the same
   * analytics contract as a CSV/TXT statement. */
  async parsePdfStatement(
    fileBase64: string,
    fileName?: string,
    mimeType?: string,
    consent?: { version: string; timestamp: string }
  ): Promise<ParsedStatementResult> {
    const res = await fetchWithTimeout(
      '/api/parse-pdf-statement',
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ fileBase64, fileName, mimeType, ...(consent ? { consent } : {}) }),
      },
      30_000
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Failed to parse PDF statement'),
        json?.error?.code
      );
    }
    return json;
  },

  /** Reads a photo or screenshot through the configured Gemini vision service. */
  async parseStatementImage(
    imageBase64: string,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
    fileName?: string,
    consent?: { version: string; timestamp: string }
  ): Promise<ParsedStatementResult> {
    const res = await fetchWithTimeout(
      '/api/parse-image-statement',
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ imageBase64, mimeType, fileName, ...(consent ? { consent } : {}) }),
      },
      90_000
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Could not read transactions from this photo.'),
        json?.error?.code,
        { status: res.status }
      );
    }
    return json;
  },

  /** Recalculates analytics, eligibility checks, and ParseReport after category edits. */
  async recalculateStatement(
    transactions: NonNullable<ParsedStatementResult['transactions']>,
    rawStats?: {
      totalRows: number;
      duplicatesRemoved: number;
      rejectedRows: StatementParseReport['rejectedRows'];
    }
  ): Promise<ParsedStatementResult> {
    const res = await fetchWithTimeout(
      '/api/recalculate-statement',
      {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ transactions, rawStats }),
      },
      15_000
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Failed to recalculate statement'),
        json?.error?.code
      );
    }
    return json;
  },

  /**
   * Generates a complete cashflow report using the server underwriting engine with instant local fallback
   */
  async generateFullReport(
    personaId: string,
    language: LanguageCode = 'hi',
    customData?: Partial<MerchantPersona>
  ): Promise<CashflowReportData> {
    const { MERCHANT_PERSONAS } = await import('../data/mockData');
    const matchedPersona = MERCHANT_PERSONAS.find((p) => p.id === personaId) || MERCHANT_PERSONAS[0];
    const persona: MerchantPersona = customData ? { ...matchedPersona, ...customData } : matchedPersona;

    const report: CashflowReportData = {
      reportId: (customData as (Partial<MerchantPersona> & { reportId?: string }) | undefined)?.reportId || `UDH-${Date.now().toString(36).toUpperCase()}`,
      generatedAt: new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      persona,
      avgMonthlyIncome: persona.avgMonthlyIncome,
      avgMonthlyExpenses: persona.avgMonthlyExpenses,
      growthVsLastQuarter: persona.monthlyData.length >= 2
        ? Math.round(((persona.monthlyData[persona.monthlyData.length - 1].inflow - persona.monthlyData[0].inflow) / persona.monthlyData[0].inflow) * 1000) / 10
        : 0,
      monthsCovered: persona.monthlyData.length,
      volatilityScore: persona.volatilityScore,
      volatilityLabel: persona.volatilityLabel,
      lowBalanceDays: persona.lowBalanceDays,
      topCustomerConcentration: persona.topCustomerConcentration,
      dailyTxnCount: persona.dailyTxnCount,
      cashBufferDays: persona.cashBufferDays,
      eligibleAmount: persona.eligibleAmount,
      interestRate: persona.interestRatePerMonth,
      tenureMonths: persona.recommendedTenureMonths,
      skimRatePercent: persona.recommendedSkimRate,
      explanation: {
        ...buildDataDerivedExplanation({
          avgMonthlyIncome: persona.avgMonthlyIncome, avgMonthlyExpenses: persona.avgMonthlyExpenses,
          volatilityScore: persona.volatilityScore, volatilityLabel: persona.volatilityLabel,
          topCustomerConcentration: persona.topCustomerConcentration, dailyTxnCount: persona.dailyTxnCount,
          eligibleAmount: persona.eligibleAmount, skimRatePercent: persona.recommendedSkimRate,
        }, language),
      },
    };

    // 1. Call quantitative server underwriting API
    try {
      const creditCountEstimate =
        (customData as (Partial<MerchantPersona> & { creditCount?: number }) | undefined)?.creditCount ??
        Math.max(
          persona.transactions.filter((t) => t.direction === 'INFLOW' && t.category !== 'PERSONAL_TRANSFER').length,
          Math.round((persona.dailyTxnCount || 0) * 15 * Math.max(1, persona.monthlyData.length))
        );
      const underwriteRes = await fetchWithTimeout('/api/underwrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyInflow: persona.avgMonthlyIncome,
          monthlyOutflow: persona.avgMonthlyExpenses,
          dailyTxnCount: persona.dailyTxnCount,
          volatilityScore: persona.volatilityScore,
          lowBalanceDays: persona.lowBalanceDays,
          topCustomerConcentration: persona.topCustomerConcentration,
          monthsCovered: persona.monthlyData.length,
          creditCount: creditCountEstimate,
          category: persona.category,
          merchantName: persona.name,
        }),
      });

      if (underwriteRes.ok) {
        const uData = await underwriteRes.json();
        if (uData.metrics) {
          report.eligibleAmount = uData.metrics.eligibleAmount;
          report.skimRatePercent = uData.metrics.recommendedSkimRate;
          report.tenureMonths = uData.metrics.recommendedTenureMonths;
        }
        if (uData.decision) {
          report.decision = uData.decision;
          report.reasons = uData.reasons || [];
          report.checks = uData.checks || [];
        }
        report.creditCount = creditCountEstimate;
      }
    } catch {
      // Keep local defaults
    }

    // 2. Call server vernacular AI explanation engine
    try {
      const explained = await this.explainReport(report, language);
      report.explanation = explained.explanation;
      report.explanationEngine = explained.engine;
    } catch {
      report.explanationEngine = 'deterministic';
    }

    return report;
  },

  async explainReport(
    report: Pick<CashflowReportData, 'avgMonthlyIncome' | 'avgMonthlyExpenses' | 'volatilityScore' | 'volatilityLabel' | 'lowBalanceDays' | 'topCustomerConcentration' | 'eligibleAmount' | 'interestRate' | 'skimRatePercent' | 'persona'>,
    language: LanguageCode
  ): Promise<{ explanation: CashflowReportData['explanation']; engine: 'bedrock' | 'gemini' | 'deterministic' }> {
    const langNames: Record<LanguageCode, string> = {
      en: 'English',
      hi: 'Hindi',
      ta: 'Tamil',
      bn: 'Bengali',
      mr: 'Marathi',
    };

    const explainRes = await fetchWithTimeout('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchantName: report.persona.name,
        businessType: report.persona.category,
        language: langNames[language] || 'Hindi',
        analytics: {
          avgMonthlyIncome: report.avgMonthlyIncome,
          avgMonthlyExpenses: report.avgMonthlyExpenses,
          volatilityScore: `${report.volatilityScore}%`,
          volatilityLabel: report.volatilityLabel,
          lowBalanceDays: report.lowBalanceDays,
          topCustomerConcentration: `${report.topCustomerConcentration}%`,
          eligibleAmount: report.eligibleAmount,
          interestRate: `${report.interestRate}%`,
          skimRate: `${report.skimRatePercent}%`,
        },
      }),
    });

    if (!explainRes.ok) {
      throw new Error('Could not fetch vernacular explanation.');
    }
    const eData = await explainRes.json();
    const providerUsed =
      eData.providerUsed === 'bedrock' || eData.providerUsed === 'gemini'
        ? eData.providerUsed
        : 'deterministic';

    return {
      engine: providerUsed,
      explanation: {
        summary: eData.data?.summary || '',
        highlights: eData.data?.keyHighlights || [],
        audioTranscript: eData.data?.audioTranscript || eData.data?.summary || '',
      },
    };
  },

  /**
   * Disburses a new loan facility on the backend
   */
  async disburseLoan(
    merchantName: string,
    shopName: string,
    lenderName: string,
    amount: number,
    tenureMonths: number,
    monthlyRate: number,
    skimPercentage: number,
    analytics?: {
      avgMonthlyIncome: number;
      avgMonthlyExpenses: number;
      volatilityScore: number;
      lowBalanceDays: number;
      topCustomerConcentration: number;
      monthsCovered?: number;
      creditCount?: number;
    }
  ): Promise<ActiveLoan> {
    const res = await fetchWithTimeout('/api/loan/disburse', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          merchantName,
          shopName,
          lenderName,
          disbursedAmount: amount,
          tenureMonths,
          interestRateMonthly: monthlyRate,
          skimPercentage,
          analytics,
        }),
      });

    const json = await res.json();
    if (!res.ok || !json.loan) {
      throw new ApiServiceError(
        extractApiError(json, 'Loan disbursal could not be saved.'),
        json?.error?.code,
        {
          status: res.status,
          decision: json?.decision,
          reasons: Array.isArray(json?.reasons) ? json.reasons : undefined,
          checks: Array.isArray(json?.checks) ? json.checks : undefined,
        }
      );
    }

    const loanPayload = json.loan as Record<string, unknown>;
    const rawDisbursedAmount =
      loanPayload.disbursedAmount ?? loanPayload.disbursed_amount;
    const rawTotalRepayable =
      loanPayload.totalRepayable ?? loanPayload.total_repayable;
    const disbursedAmount = Number(rawDisbursedAmount);
    const totalRepayable = Number(rawTotalRepayable);
    if (
      rawDisbursedAmount === undefined ||
      rawTotalRepayable === undefined ||
      !Number.isFinite(disbursedAmount) ||
      disbursedAmount <= 0 ||
      Math.abs(disbursedAmount - amount) > 0.01 ||
      !Number.isFinite(totalRepayable) ||
      totalRepayable < disbursedAmount
    ) {
      throw new ApiServiceError(
        'The server returned loan details that do not match the confirmed offer.',
        'INVALID_LOAN_CONFIRMATION',
        { status: res.status }
      );
    }

    return {
      ...json.loan,
      disbursedAmount,
      totalRepayable,
      dbLoanId: json.loan.dbLoanId,
      lenderLogo: '🏛️',
      creditScoreChange: 0,
      nextUnlockAmount: Math.round((amount * 1.6) / 10000) * 10000,
    };
  },

  /**
   * Processes a live UPI QR payment with server auto-skim calculation and soundbox announcement
   */
  async processSkimPayment(
    loanId: string,
    customerName: string,
    customerVpa: string,
    paymentAmount: number,
    skimPercentage: number,
    playAudioNotification: boolean = true,
    languageCode: LanguageCode | string = 'hi',
    dbLoanId?: string | null,
    repaymentType: 'AUTO_SKIM' | 'DIRECT_REPAYMENT' = 'AUTO_SKIM'
  ): Promise<SkimPaymentResult> {

    const res = await fetchWithTimeout('/api/repayment/skim', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          loanId,
          dbLoanId: dbLoanId ?? undefined,
          incomingAmount: paymentAmount,
          customerName,
          customerVpa,
          skimRatePercent: skimPercentage,
          repaymentType,
        }),
    });
    const json = await res.json();
    if (!res.ok || !json.skimEvent || !json.loan) {
      if (json?.error?.code === 'LOAN_NOT_FOUND' && dbLoanId == null) {
        throw new ApiServiceError(
          'This session loan was cleared when the in-memory server restarted. Start a new loan to continue.',
          'DEMO_LOAN_EXPIRED'
        );
      }
      throw new ApiServiceError(
        extractApiError(json, 'Payment could not be recorded.'),
        json?.error?.code
      );
    }

    if (playAudioNotification) {
      SoundboxAudioService.announcePayment(paymentAmount, languageCode as string);
    }

    return json as SkimPaymentResult;
  },

  /**
   * Fetches the latest saved cashflow report and active loan for the current merchant
   */
  async fetchMyLatestReport(): Promise<{ report: any | null; loan: any | null; skimEvents: any[] }> {
    const response = await fetchWithTimeout('/api/my-latest-report', {
      headers: await authHeaders(),
    });
    const data = await response.json();
    if (!data.success) throw new Error(extractApiError(data, 'Failed to fetch saved report.'));
    return { report: data.report, loan: data.loan, skimEvents: data.skimEvents || [] };
  },

  /**
   * Deletes server-stored session or account records for the active merchant
   */
  async deleteMyData(): Promise<{ deleted: boolean; deletedCount: number; mode: string }> {
    const response = await fetchWithTimeout('/api/my-data', {
      method: 'DELETE',
      headers: await authHeaders(),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.deleted) {
      throw new ApiServiceError(
        extractApiError(data, 'Could not delete your record.'),
        data?.error?.code
      );
    }
    return {
      deleted: true,
      deletedCount: Number(data.deletedCount) || 0,
      mode: String(data.mode || 'memory'),
    };
  },

  async fetchEvalResults(): Promise<EvalResultsSummary | null> {
    try {
      const res = await fetchWithTimeout('/api/eval-results', {}, 5_000);
      if (!res.ok) return null;
      const json = await res.json();
      return json?.exists ? (json as EvalResultsSummary) : null;
    } catch {
      return null;
    }
  },

  /** Recalculates offer breakdown through /api/underwrite for a chosen amount/tenure. */
  async recalculateOffer(params: {
    monthlyInflow: number;
    monthlyOutflow: number;
    dailyTxnCount: number;
    volatilityScore: number;
    lowBalanceDays: number;
    topCustomerConcentration: number;
    monthsCovered: number;
    creditCount: number;
    requestedAmount?: number;
    requestedTenureMonths?: number;
  }): Promise<{
    decision: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
    offer: {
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
    } | null;
  }> {
    const res = await fetchWithTimeout('/api/underwrite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Could not update loan terms.'),
        json?.error?.code,
        {
          status: res.status,
          decision: json?.decision,
          reasons: Array.isArray(json?.reasons) ? json.reasons : undefined,
          checks: Array.isArray(json?.checks) ? json.checks : undefined,
        }
      );
    }
    return {
      decision: json.decision,
      offer: json.offer ?? null,
    };
  },

  async previewRepaymentLedger(params: {
    loanId?: string;
    dbLoanId?: string | null;
    totalRepayable?: number;
    outstandingBalance?: number;
    skimPercentage?: number;
    createdAt?: string;
    transactions?: Array<{
      id?: string;
      date: string;
      direction: 'CREDIT' | 'DEBIT';
      amount: number;
      counterparty?: string;
      memo?: string;
    }>;
  }): Promise<{
    windowStart: string | null;
    windowEnd: string | null;
    totalCreditsInWindow: number;
    totalShareInWindow: number;
    rows: Array<{
      id: string;
      date: string;
      counterparty: string;
      saleAmount: number;
      shareTaken: number;
      balanceAfter: number;
    }>;
    projection: {
      averageDailyCredits: number;
      expectedMonthlyShare: number;
      expectedMonths: number | null;
      bestCaseMonths: number | null;
      slowCaseMonths: number | null;
    };
    nextReviewDate: string;
  }> {
    const res = await fetchWithTimeout('/api/repayment/preview', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiServiceError(
        extractApiError(json, 'Could not load repayment ledger.'),
        json?.error?.code
      );
    }
    return {
      windowStart: json.windowStart ?? null,
      windowEnd: json.windowEnd ?? null,
      totalCreditsInWindow: Number(json.totalCreditsInWindow) || 0,
      totalShareInWindow: Number(json.totalShareInWindow) || 0,
      rows: Array.isArray(json.rows) ? json.rows : [],
      projection: json.projection || {
        averageDailyCredits: 0,
        expectedMonthlyShare: 0,
        expectedMonths: null,
        bestCaseMonths: null,
        slowCaseMonths: null,
      },
      nextReviewDate: String(json.nextReviewDate || ''),
    };
  },

  async makeExtraRepayment(
    loanId: string,
    amount: number,
    dbLoanId?: string | null
  ): Promise<SkimPaymentResult> {
    const res = await fetchWithTimeout('/api/repayment/extra', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        loanId,
        dbLoanId: dbLoanId ?? undefined,
        amount,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.skimEvent || !json.loan) {
      if (json?.error?.code === 'LOAN_NOT_FOUND' && dbLoanId == null) {
        throw new ApiServiceError(
          'This session loan was cleared when the in-memory server restarted. Start a new loan to continue.',
          'DEMO_LOAN_EXPIRED'
        );
      }
      throw new ApiServiceError(
        extractApiError(json, 'Extra repayment could not be recorded.'),
        json?.error?.code
      );
    }
    return json as SkimPaymentResult;
  },

  async closeLoanEarly(
    loanId: string,
    dbLoanId?: string | null
  ): Promise<SkimPaymentResult> {
    const res = await fetchWithTimeout('/api/repayment/close', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        loanId,
        dbLoanId: dbLoanId ?? undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.skimEvent || !json.loan) {
      if (json?.error?.code === 'LOAN_NOT_FOUND' && dbLoanId == null) {
        throw new ApiServiceError(
          'This session loan was cleared when the in-memory server restarted. Start a new loan to continue.',
          'DEMO_LOAN_EXPIRED'
        );
      }
      throw new ApiServiceError(
        extractApiError(json, 'Loan closure could not be completed.'),
        json?.error?.code
      );
    }
    return json as SkimPaymentResult;
  },

  async synthesizeSpeech(text: string, language: LanguageCode): Promise<Blob> {
    const res = await fetchWithTimeout('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 1500), language }),
    });
    if (!res.ok) {
      throw new Error(`SPEAK_${res.status}`);
    }
    return res.blob();
  },

  async fetchRandomTransaction(): Promise<{ name: string; vpa: string; amt: number }> {
    try {
      const res = await fetchWithTimeout('/api/stream/random-tx', {}, 5_000);
      if (res.ok) {
        const json = await res.json();
        if (json.transaction) {
          return json.transaction;
        }
      }
    } catch {
      // Fallback
    }

    const fallbacks = [
      { name: 'Rahul Sharma', vpa: 'rahul@okaxis', amt: 500 },
      { name: 'Pooja Verma', vpa: 'pooja@ybl', amt: 350 },
      { name: 'Aarav Mehta', vpa: 'aarav@icici', amt: 850 },
    ];
    return fallbacks[Math.floor(Math.random() * fallbacks.length)];
  },

  /**
   * Multilingual audio playback helper
   */
  speakText(
    text: string,
    languageCode: LanguageCode = 'hi',
    onStart?: () => void,
    onEnd?: () => void,
    onError?: (err: any) => void
  ) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }

    window.speechSynthesis.cancel();

    const langMap: Record<LanguageCode, string> = {
      en: 'en-IN',
      hi: 'hi-IN',
      ta: 'ta-IN',
      bn: 'bn-IN',
      mr: 'mr-IN',
    };
    const targetLang = langMap[languageCode] || 'hi-IN';

    const doSpeak = () => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = targetLang;
      utterance.rate = 0.95;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const voice =
        voices.find((v) => v.lang === targetLang) ||
        voices.find((v) => v.lang.startsWith(targetLang.slice(0, 2)));
      if (voice) {
        utterance.voice = voice;
      } else {
        console.warn(`No installed voice found for ${targetLang}; falling back to system default.`);
      }

      utterance.onstart = () => onStart && onStart();
      utterance.onend = () => onEnd && onEnd();
      utterance.onerror = (e) => {
        onError && onError(e);
        onEnd && onEnd();
      };

      window.speechSynthesis.speak(utterance);
    };

    // Voices load asynchronously — wait for them if they aren't ready yet
    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.onvoiceschanged = null;
        doSpeak();
      };
    } else {
      doSpeak();
    }
  },
  stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  },
};
