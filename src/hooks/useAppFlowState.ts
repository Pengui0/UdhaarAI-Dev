import { useEffect, useRef, useState } from 'react';
import {
  ActiveLoan,
  AppScreen,
  CashflowReportData,
  LanguageCode,
  MerchantPersona,
} from '../types';
import { apiService } from '../services/api';
import { useAuth } from './useAuth';
import { estimateProjectedRepaymentMonths } from '../../loanMath';

const INITIAL_PERSONA: MerchantPersona = {
  id: 'ramesh-tea',
  name: 'Ramesh Patel',
  shopName: 'Ramesh Chai & Bun Maska',
  category: 'Tea Stall & Quick Snacks',
  city: 'Ahmedabad',
  state: 'Gujarat',
  dailyFootfall: 140,
  qrProvider: 'Paytm Soundbox + PhonePe QR',
  vpa: 'rameshchai@paytm',
  establishedYear: 2019,
  avatar: '☕',
  accentColor: '#F2A72E',
  avgMonthlyIncome: 85000,
  avgMonthlyExpenses: 61200,
  volatilityScore: 18.2,
  volatilityLabel: 'Low Risk',
  lowBalanceDays: 4,
  topCustomerConcentration: 31.0,
  dailyTxnCount: 68,
  cashBufferDays: 28,
  eligibleAmount: 150000,
  interestRatePerMonth: 1.15,
  annualInterestRate: 13.8,
  recommendedTenureMonths: 9,
  recommendedSkimRate: 6.0,
  monthlyData: [],
  transactions: [],
  explanation: {
    en: { summary: '', highlights: [], audioTranscript: '' },
    hi: { summary: '', highlights: [], audioTranscript: '' },
    ta: { summary: '', highlights: [], audioTranscript: '' },
    bn: { summary: '', highlights: [], audioTranscript: '' },
    mr: { summary: '', highlights: [], audioTranscript: '' },
  },
};

/** A credit offer can only be shown for an analysis with real cashflow data. */
function hasUsableCashflowReport(report: any): boolean {
  const income = Number(report?.avg_monthly_income ?? report?.avgMonthlyIncome);
  const months = Number(report?.months_covered ?? report?.monthsCovered);
  return Number.isFinite(income) && income > 0 && Number.isFinite(months) && months > 0;
}

function normalizeSavedDemoReport(report: CashflowReportData): CashflowReportData {
  if (report.decision !== 'ELIGIBLE' || !report.persona?.id?.startsWith('parsed-')) return report;
  const tenureMonths = estimateProjectedRepaymentMonths(
    report.eligibleAmount,
    report.avgMonthlyIncome,
    report.interestRate,
    report.skimRatePercent
  );
  return {
    ...report,
    tenureMonths,
    persona: { ...report.persona, recommendedTenureMonths: tenureMonths },
  };
}

const REPORT_GENERATION_TIMEOUT_MS = 35_000;
const LOCAL_DEMO_STATE_KEY = 'udhaarai-state:local-demo';

function readLocalDemoState(): { report: CashflowReportData | null; loan: ActiveLoan | null } {
  if (typeof window === 'undefined') return { report: null, loan: null };
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_DEMO_STATE_KEY) || 'null');
    const report = hasUsableCashflowReport(saved?.report)
      ? normalizeSavedDemoReport(saved.report as CashflowReportData)
      : null;
    const loan = saved?.loan && typeof saved.loan.id === 'string'
      ? saved.loan as ActiveLoan
      : null;
    return { report, loan };
  } catch {
    try { localStorage.removeItem(LOCAL_DEMO_STATE_KEY); } catch { /* Storage may be blocked. */ }
    return { report: null, loan: null };
  }
}

export function useAppFlowState() {
  const { isAuthenticated, loading: authLoading, merchant, signOut, updateProfile } = useAuth();
  const [localDemoState] = useState(readLocalDemoState);
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(() =>
    localDemoState.loan ? 'repayment' : localDemoState.report ? 'cashflow' : 'upload'
  );
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>('hi');
  const [selectedPersona, setSelectedPersona] = useState<MerchantPersona>(INITIAL_PERSONA);
  const [reportData, setReportData] = useState<CashflowReportData | null>(localDemoState.report);
  const [activeLoan, setActiveLoan] = useState<ActiveLoan | null>(localDemoState.loan);
  const [hasAnalysis, setHasAnalysis] = useState(Boolean(localDemoState.report));
  const [analysisInput, setAnalysisInput] = useState<Partial<MerchantPersona> | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportRetryNonce, setReportRetryNonce] = useState(0);
  const [hasCheckedSavedReport, setHasCheckedSavedReport] = useState(false);
  const loadedFromServerRef = useRef(Boolean(localDemoState.report));

  // On login, check backend for a previously saved report/loan and restore it.
  useEffect(() => {
    if (!isAuthenticated || hasCheckedSavedReport) return;

    apiService
      .fetchMyLatestReport()
      .then(({ report: remoteReport, loan: remoteLoan, skimEvents: remoteSkimEvents }) => {
        let cached: { report?: CashflowReportData; loan?: ActiveLoan } | null = null;
        if (merchant) {
          try {
            cached = JSON.parse(localStorage.getItem(`udhaarai-state:${merchant.id}`) || 'null');
          } catch {
            try {
              localStorage.removeItem(`udhaarai-state:${merchant.id}`);
            } catch {
              // Ignore blocked storage
            }
          }
        }
        const report = remoteReport || cached?.report || null;
        const cachedLoan = cached?.loan && (!remoteLoan || cached.loan.id === remoteLoan.id) ? cached.loan : null;
        const loan = remoteLoan || cachedLoan || null;
        const skimEvents = remoteLoan && remoteSkimEvents.length > 0 ? remoteSkimEvents : (cachedLoan?.skimHistory || []);
        if (!remoteLoan && cached?.report && cachedLoan && hasUsableCashflowReport(cached.report)) {
          setReportData(cached.report);
          setActiveLoan(cached.loan || null);
          setHasAnalysis(true);
          loadedFromServerRef.current = true;
          setCurrentScreen(cached.loan ? 'repayment' : 'cashflow');
          return;
        }
        if (hasUsableCashflowReport(report)) {
          const restoredMonthlyData = Array.isArray(report.monthly_data) && report.monthly_data.length > 0
            ? report.monthly_data
            : [];

          const eligibleAmount = loan?.disbursed_amount ?? report.eligible_amount ?? 0;
          const interestRate = loan?.interest_rate_monthly ?? report.interest_rate ?? 0;
          const skimRatePercent = loan?.skim_percentage ?? report.skim_rate_percent ?? 0;
          const tenureMonths = loan?.tenure_months ?? estimateProjectedRepaymentMonths(
            eligibleAmount,
            Number(report.avg_monthly_income),
            interestRate,
            skimRatePercent
          );

          const restoredPersona: MerchantPersona = {
            ...selectedPersona,
            name: merchant?.name || selectedPersona.name,
            shopName: merchant?.shopName || selectedPersona.shopName,
            category: merchant?.category || selectedPersona.category,
            avgMonthlyIncome: report.avg_monthly_income,
            avgMonthlyExpenses: report.avg_monthly_expenses,
            volatilityScore: report.volatility_score,
            volatilityLabel: report.volatility_label,
            lowBalanceDays: report.low_balance_days,
            topCustomerConcentration: report.top_customer_concentration,
            dailyTxnCount: report.daily_txn_count ?? 0,
            eligibleAmount,
            interestRatePerMonth: interestRate,
            recommendedTenureMonths: tenureMonths,
            recommendedSkimRate: skimRatePercent,
            monthlyData: restoredMonthlyData,
          };

          const restoredSummary = `Your recorded monthly cashflow is ₹${Math.round(report.avg_monthly_income).toLocaleString('en-IN')}, with average expenses of ₹${Math.round(report.avg_monthly_expenses).toLocaleString('en-IN')}. Indicative limit: ₹${Math.round(eligibleAmount).toLocaleString('en-IN')} at ${interestRate}% per month.`;

          setReportData({
            reportId: report.id,
            generatedAt: report.created_at,
            persona: restoredPersona,
            avgMonthlyIncome: report.avg_monthly_income,
            avgMonthlyExpenses: report.avg_monthly_expenses,
            growthVsLastQuarter: 0,
            monthsCovered: report.months_covered ?? 0,
            volatilityScore: report.volatility_score,
            volatilityLabel: report.volatility_label,
            lowBalanceDays: report.low_balance_days,
            topCustomerConcentration: report.top_customer_concentration,
            dailyTxnCount: report.daily_txn_count ?? 0,
            cashBufferDays: 0,
            eligibleAmount,
            interestRate,
            tenureMonths,
            skimRatePercent,
            explanationEngine: 'deterministic',
            explanation: {
              summary: restoredSummary,
              highlights: [],
              audioTranscript: restoredSummary,
            },
          });
          setHasAnalysis(true);
          loadedFromServerRef.current = true;

          if (loan) {
            setActiveLoan({
              id: loan.id,
              dbLoanId: loan.id,
              lenderName: loan.lender_name,
              lenderLogo: '🏛️',
              disbursedAmount: Number(loan.disbursed_amount),
              totalRepayable: Number(loan.total_repayable),
              amountRepaid: Math.max(Number(loan.amount_repaid) || 0, Number(cachedLoan?.amountRepaid) || 0),
              outstandingBalance: Math.min(
                Number(loan.outstanding_balance) || Number(loan.total_repayable),
                Number(cachedLoan?.outstandingBalance) || Number(loan.total_repayable)
              ),
              interestRateMonthly: Number(loan.interest_rate_monthly),
              skimPercentage: Number(loan.skim_percentage),
              tenureMonths: Number(loan.tenure_months),
              disbursedDate: new Date(loan.created_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }),
              status: loan.status,
              skimHistory: skimEvents.map((event: any) => ({
                id: event.id,
                timestamp: event.timestamp || new Date(event.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
                customerName: event.customerName || event.customer_name,
                customerVpa: event.customerVpa || event.customer_vpa,
                paymentAmount: Number(event.paymentAmount ?? event.payment_amount),
                skimAmount: Number(event.skimAmount ?? event.skim_amount),
                netSettlement: Number(event.netSettlement ?? event.net_settlement),
                skimPercentage: Number(event.skimPercentage ?? event.skim_percentage),
                loanBalanceAfter: Number(event.loanBalanceAfter ?? event.loan_balance_after),
                repaymentType: event.repaymentType || (Number(event.skimPercentage ?? event.skim_percentage) >= 100 ? 'DIRECT_REPAYMENT' : 'AUTO_SKIM'),
              })),
              creditScore: Number(loan.credit_score),
              creditScoreChange: 0,
              nextUnlockAmount: Number(loan.disbursed_amount) * 1.5,
            });
            setCurrentScreen('repayment');
          } else {
            setCurrentScreen('cashflow');
          }
        } else {
          setReportData(null);
          setActiveLoan(null);
          setHasAnalysis(false);
          setCurrentScreen('upload');
        }
      })
      .catch((err) => {
        setReportError(err?.message || 'Could not restore your previous report.');
      })
      .finally(() => setHasCheckedSavedReport(true));
  }, [isAuthenticated, hasCheckedSavedReport, selectedPersona, merchant]);

  useEffect(() => {
    if (!hasAnalysis && !reportData && !activeLoan) return;
    try {
      const value = JSON.stringify({ report: reportData, loan: activeLoan });
      localStorage.setItem(merchant ? `udhaarai-state:${merchant.id}` : LOCAL_DEMO_STATE_KEY, value);
      if (merchant) localStorage.setItem(LOCAL_DEMO_STATE_KEY, value);
    } catch { /* Ignore blocked or full storage. */ }
  }, [activeLoan, hasAnalysis, merchant, reportData]);

  useEffect(() => {
    if (!hasAnalysis) return;
    if (loadedFromServerRef.current) return;

    let requestIsCurrent = true;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      setReportError('Cashflow analysis is taking longer than expected. Please retry.');
      setIsLoadingReport(false);
    }, REPORT_GENERATION_TIMEOUT_MS);

    setIsLoadingReport(true);
    setReportError(null);
    apiService
      .generateFullReport(selectedPersona.id, selectedLanguage, analysisInput || undefined)
      .then((res) => {
        if (!requestIsCurrent || timedOut) return;
        setReportData(res);
        setReportError(null);
      })
      .catch((err) => {
        if (!requestIsCurrent || timedOut) return;
        setReportError(err?.message || 'Could not generate your cashflow report. Please try again.');
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (requestIsCurrent && !timedOut) setIsLoadingReport(false);
      });

    return () => {
      requestIsCurrent = false;
      window.clearTimeout(timeoutId);
    };
  }, [analysisInput, hasAnalysis, selectedLanguage, selectedPersona.id, reportRetryNonce]);

  const handleAnalysisComplete = (customData?: Partial<MerchantPersona>) => {
    loadedFromServerRef.current = false;
    setAnalysisInput(customData || null);
    setReportData(null);
    setReportError(null);
    setHasAnalysis(true);
    setIsLoadingReport(true);
    setCurrentScreen('cashflow');
  };

  const applyParsedReport = (report: CashflowReportData) => {
    loadedFromServerRef.current = true;
    setAnalysisInput(null);
    setReportData(report);
    setReportError(null);
    setHasAnalysis(true);
    setIsLoadingReport(false);
  };

  const handleLoanApproved = (loan: ActiveLoan) => {
    setActiveLoan(loan);
    setCurrentScreen('repayment');
  };

  const handleExpiredDemoLoan = () => {
    setActiveLoan(null);
    setCurrentScreen('loan-offer');
  };

  const clearAllData = () => {
    setReportData(null);
    setActiveLoan(null);
    setHasAnalysis(false);
    setAnalysisInput(null);
    setReportError(null);
    setIsLoadingReport(false);
    setCurrentScreen('upload');
    try {
      localStorage.removeItem(LOCAL_DEMO_STATE_KEY);
      if (merchant) localStorage.removeItem(`udhaarai-state:${merchant.id}`);
    } catch { /* Storage may be blocked. */ }
  };

  return {
    isAuthenticated,
    authLoading,
    merchant,
    signOut,
    updateProfile,
    currentScreen,
    setCurrentScreen,
    darkMode,
    setDarkMode,
    selectedLanguage,
    setSelectedLanguage,
    selectedPersona,
    setSelectedPersona,
    reportData,
    activeLoan,
    setActiveLoan,
    hasAnalysis,
    isLoadingReport,
    reportError,
    setReportRetryNonce,
    handleAnalysisComplete,
    applyParsedReport,
    handleLoanApproved,
    handleExpiredDemoLoan,
    clearAllData,
  };
}

export type AppFlowState = ReturnType<typeof useAppFlowState>;
