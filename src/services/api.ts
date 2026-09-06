import { LanguageCode, MerchantPersona, CashflowReportData, SkimPaymentResult, ActiveLoan } from '../types';
import { MERCHANT_PERSONAS } from '../data/mockData';
import { SoundboxAudioService } from './soundboxAudio';
import { supabase } from '../lib/supabaseClient';

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface ParsedStatementResult {
  success: boolean;
  transactionCount: number;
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

// Local (client-side) fallback score — used ONLY if the /api/parse-statement
// or /api/loan/disburse network call fails outright. Mirrors the server
// formula so we never silently fall back to a fabricated "good" number.
function localCreditScoreFallback(m: {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  lowBalanceDays: number;
  topCustomerConcentration: number;
}): number {
  const savingsRate = m.avgMonthlyIncome > 0 ? Math.max(0, (m.avgMonthlyIncome - m.avgMonthlyExpenses) / m.avgMonthlyIncome) : 0;
  const savingsComponent = Math.min(200, savingsRate * 400);
  const volatilityComponent = Math.max(0, 150 - m.volatilityScore * 3.5);
  const lowBalanceComponent = Math.max(0, 150 - m.lowBalanceDays * 12);
  const concentrationComponent = Math.max(0, 100 - m.topCustomerConcentration * 1.2);
  const raw = 300 + savingsComponent + volatilityComponent + lowBalanceComponent + concentrationComponent;
  return Math.round(Math.min(900, Math.max(300, raw)));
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
      summary: `Your verified monthly income is ${income} and business expenses are ${expenses}, leaving ${surplus} before repayments. Based on this statement data, your eligible working-capital limit is ${limit}.`,
      highlights: [`Cashflow volatility: ${volatility} (${report.volatilityLabel})`, `Top-customer concentration: ${concentration}; average ${scans} transactions daily.`, `${skim} of each eligible QR receipt is used for flexible repayment.`],
      audioTranscript: `Your verified income is ${income}, expenses are ${expenses}, and your eligible limit is ${limit}.`,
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
  async parseStatement(rawText: string): Promise<ParsedStatementResult> {
    const res = await fetch('/api/parse-statement', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ rawText }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to parse statement');
    }
    return json;
  },

  /** Extracts a text-based PDF statement on the server and returns the same
   * analytics contract as a CSV/TXT statement. */
  async parsePdfStatement(fileBase64: string): Promise<ParsedStatementResult> {
    const res = await fetch('/api/parse-pdf-statement', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ fileBase64 }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to parse PDF statement');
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
      const underwriteRes = await fetch('/api/underwrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyInflow: persona.avgMonthlyIncome,
          monthlyOutflow: persona.avgMonthlyExpenses,
          dailyTxnCount: persona.dailyTxnCount,
          volatilityScore: persona.volatilityScore,
          lowBalanceDays: persona.lowBalanceDays,
          topCustomerConcentration: persona.topCustomerConcentration,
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
      }
    } catch {
      // Keep local defaults
    }

    // 2. Call server vernacular AI explanation engine
    try {
      const langNames: Record<LanguageCode, string> = {
        en: 'English',
        hi: 'Hindi',
        ta: 'Tamil',
        bn: 'Bengali',
        mr: 'Marathi',
      };

      const explainRes = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantName: persona.name,
          businessType: persona.category,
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

      if (explainRes.ok) {
        const eData = await explainRes.json();
        if (eData.data?.summary) {
          report.explanation = {
            summary: eData.data.summary,
            highlights: eData.data.keyHighlights || report.explanation.highlights,
            audioTranscript: eData.data.audioTranscript || report.explanation.audioTranscript,
          };
        }
      }
    } catch {
      // Keep local fallback
    }

    return report;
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
    }
  ): Promise<ActiveLoan> {
    const totalInterest = Math.round(amount * (monthlyRate / 100) * tenureMonths);
    const totalRepayable = amount + totalInterest;
    const res = await fetch('/api/loan/disburse', {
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
      throw new Error(json.error || 'Loan disbursal could not be saved.');
    }
    return {
      ...json.loan,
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
    currentLoanBalance: number,
    playAudioNotification: boolean = true,
    languageCode: LanguageCode | string = 'hi',
    dbLoanId?: string | null,
    repaymentType: 'AUTO_SKIM' | 'DIRECT_REPAYMENT' = 'AUTO_SKIM'
  ): Promise<SkimPaymentResult> {

    const res = await fetch('/api/repayment/skim', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          loanId,
          dbLoanId,
          incomingAmount: paymentAmount,
          customerName,
          customerVpa,
          skimRatePercent: skimPercentage,
          repaymentType,
        }),
    });
    const json = await res.json();
    if (!res.ok || !json.skimEvent || !json.loan) {
      throw new Error(json.error || 'Payment could not be recorded.');
    }

    if (playAudioNotification) {
      SoundboxAudioService.announcePayment(paymentAmount, languageCode as string);
    }

    return json as SkimPaymentResult;
  },

  /**
   * Fetches a random simulated transaction from the server
   */
  async fetchMyLatestReport(): Promise<{ report: any | null; loan: any | null; skimEvents: any[] }> {
    const response = await fetch('/api/my-latest-report', {
      headers: await authHeaders(),
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch saved report.');
    return { report: data.report, loan: data.loan, skimEvents: data.skimEvents || [] };
  },

  async fetchRandomTransaction(): Promise<{ name: string; vpa: string; amt: number }> {
    try {
      const res = await fetch('/api/stream/random-tx');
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
    onError?: (err: any) => void,
    fallbackText?: string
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
