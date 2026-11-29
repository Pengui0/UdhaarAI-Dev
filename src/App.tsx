import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogOut } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { BackgroundMesh } from './components/BackgroundMesh';
import { UploadScreen } from './components/UploadScreen';
import { CashflowReportScreen } from './components/CashflowReportScreen';
import { LoanOfferScreen } from './components/LoanOfferScreen';
import { RepaymentDashboard } from './components/RepaymentDashboard';
import { ArchitectureModal } from './components/ArchitectureModal';
import { AppScreen, LanguageCode, MerchantPersona, CashflowReportData, ActiveLoan } from './types';
import { MERCHANT_PERSONAS } from './data/mockData';
import { apiService } from './services/api';
import { useAuth } from './hooks/useAuth';
import { EditProfileModal } from './components/EditProfileModal';
import { AuthPage } from './pages/AuthPage';

/** A credit offer can only be shown for an analysis with real cashflow data. */
function hasUsableCashflowReport(report: any): boolean {
  const income = Number(report?.avg_monthly_income ?? report?.avgMonthlyIncome);
  const months = Number(report?.months_covered ?? report?.monthsCovered);
  return Number.isFinite(income) && income > 0 && Number.isFinite(months) && months > 0;
}

const REPORT_GENERATION_TIMEOUT_MS = 35_000;

export default function App() {
  const { isAuthenticated, loading: authLoading, merchant, signOut, updateProfile } = useAuth();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('upload');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>('hi');
  const [selectedPersona, setSelectedPersona] = useState<MerchantPersona>(MERCHANT_PERSONAS[0]);
  const [reportData, setReportData] = useState<CashflowReportData | null>(null);
  const [activeLoan, setActiveLoan] = useState<ActiveLoan | null>(null);
  const [isArchitectureOpen, setIsArchitectureOpen] = useState<boolean>(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState<boolean>(false);
  const [hasAnalysis, setHasAnalysis] = useState(false);
  const [analysisInput, setAnalysisInput] = useState<Partial<MerchantPersona> | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportRetryNonce, setReportRetryNonce] = useState(0);
  const [hasCheckedSavedReport, setHasCheckedSavedReport] = useState(false);
  const loadedFromServerRef = React.useRef(false);

  // On login, check Supabase for a previously saved report/loan and restore it
  // instead of showing demo data — fixes data being lost on refresh/logout.
  useEffect(() => {
    if (!isAuthenticated || hasCheckedSavedReport) return;

    apiService
      .fetchMyLatestReport()
      .then(({ report: remoteReport, loan: remoteLoan, skimEvents: remoteSkimEvents }) => {
        // The configured backend is authoritative. Demo/offline mode has no
        // database, so retain that user's own generated state across refresh.
        let cached: { report?: CashflowReportData; loan?: ActiveLoan } | null = null;
        if (merchant) {
          try {
            cached = JSON.parse(localStorage.getItem(`udhaarai-state:${merchant.id}`) || 'null');
          } catch {
            localStorage.removeItem(`udhaarai-state:${merchant.id}`);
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
          // A saved report is the source of truth. Older rows without chart
          // data remain visibly incomplete instead of being mixed with demo data.
          const restoredMonthlyData = Array.isArray(report.monthly_data) && report.monthly_data.length > 0
            ? report.monthly_data
            : [];

          const eligibleAmount = loan?.disbursed_amount ?? report.eligible_amount ?? 0;
          const interestRate = loan?.interest_rate_monthly ?? report.interest_rate ?? 0;
          const tenureMonths = loan?.tenure_months ?? report.tenure_months ?? 0;
          const skimRatePercent = loan?.skim_percentage ?? report.skim_rate_percent ?? 0;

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
              highlights: MERCHANT_PERSONAS[0].explanation.en.highlights,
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
          // Never label an account without an analysed statement as approved.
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
  }, [isAuthenticated, hasCheckedSavedReport, selectedPersona]);

  useEffect(() => {
    if (merchant && hasAnalysis) {
      localStorage.setItem(`udhaarai-state:${merchant.id}`, JSON.stringify({ report: reportData, loan: activeLoan }));
    }
  }, [activeLoan, hasAnalysis, merchant, reportData]);

  // A report exists only after a statement upload or an explicit sandbox demo.
  // Never overwrites a report that was just restored from the server.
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

  const handleLoanApproved = (loan: ActiveLoan) => {
    setActiveLoan(loan);
    setCurrentScreen('repayment');
  };

  const handleExpiredDemoLoan = () => {
    setActiveLoan(null);
    setCurrentScreen('loan-offer');
  };

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading…</div>;
  }

  if (!isAuthenticated) {
    return <AuthPage />;
  }

  return (
    <div
      data-theme={darkMode ? 'dark' : 'light'}
      className={`relative min-h-screen overflow-hidden transition-colors duration-500 ${darkMode ? 'bg-slate-950 text-white' : 'bg-[#edf3f8] text-slate-900'}`}
    >
      <div className={`pointer-events-none absolute inset-0 ${darkMode ? 'bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.16),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.12),_transparent_35%)]' : 'bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.10),_transparent_24%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.10),_transparent_30%)]'}`} />

      <BackgroundMesh darkMode={darkMode} />

      <Navbar
        currentScreen={currentScreen}
        hasAnalysis={hasAnalysis}
        hasActiveLoan={Boolean(activeLoan)}
        onNavigate={(screen) => {
          if (screen === 'upload' || (hasAnalysis && screen !== 'repayment') || (activeLoan && screen === 'repayment')) {
            setCurrentScreen(screen);
          }
        }}
        selectedLanguage={selectedLanguage}
        onSelectLanguage={(lang) => {
          setSelectedLanguage(lang);
        }}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        onOpenArchitecture={() => setIsArchitectureOpen(true)}
        onSignOut={signOut}
        onOpenEditProfile={() => setIsEditProfileOpen(true)}
        merchant={merchant}
      />

      {merchant && currentScreen === 'upload' && (
        <div className="relative z-10 mx-auto max-w-5xl px-4 pt-5 md:px-6">
          <div className={`rounded-[30px] border p-4 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl ${
            darkMode ? 'border-white/10 bg-slate-900/80' : 'border-slate-200/80 bg-white/80'
          }`}>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-2xl font-bold text-white shadow-lg shadow-emerald-500/20 transition-transform hover:scale-105"
                  title="Edit profile"
                >
                  {merchant.avatar || '🏪'}
                </button>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-emerald-500">Merchant profile</p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight">{merchant.name}</h2>
                  <p className={`text-sm ${darkMode ? 'text-slate-300' : 'text-slate-500'}`}>{merchant.shopName}</p>
                </div>
              </div>

              <div className="grid w-full max-w-xl grid-cols-2 gap-3">
                {[
                  { label: 'Category', value: merchant.category },
                  { label: 'Location', value: `${merchant.city}` },
                  { label: 'Email', value: merchant.email },
                  { label: 'UPI', value: merchant.vpa },
                ].map((item) => (
                  <div key={item.label} className={`rounded-2xl px-3 py-2 ${darkMode ? 'bg-slate-800/80' : 'bg-slate-100/80'}`}>
                    <div className={`text-[9px] font-bold uppercase tracking-[0.22em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{item.label}</div>
                    <div className="mt-1 break-words text-sm font-semibold">{item.value}</div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void signOut()}
                className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
              >
                <LogOut className="h-4 w-4" />
                Log out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="relative z-10 flex flex-1 flex-col">
        <AnimatePresence mode="wait">
          {currentScreen === 'upload' && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
            >
              <UploadScreen
                darkMode={darkMode}
                selectedPersona={selectedPersona}
                onSelectPersona={(p) => setSelectedPersona(p)}
                onAnalysisComplete={handleAnalysisComplete}
              />
            </motion.div>
          )}

          {currentScreen === 'cashflow' && isLoadingReport && (
            <motion.div
              key="cashflow-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex min-h-[50vh] items-center justify-center px-4"
            >
              <div className={`rounded-2xl border px-5 py-4 text-sm font-semibold shadow-sm ${darkMode ? 'border-white/10 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>
                Analysing your transaction history…
              </div>
            </motion.div>
          )}

          {currentScreen === 'cashflow' && !isLoadingReport && reportError && !reportData && (
            <motion.div
              key="cashflow-error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center"
            >
              <div className={`w-full rounded-2xl border p-5 text-sm shadow-sm ${darkMode ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
                <p className="font-semibold">{reportError}</p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReportRetryNonce((n) => n + 1)}
                    className="min-h-[44px] rounded-full bg-[#2563EB] px-5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Retry analysis
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('upload')}
                    className="min-h-[44px] rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Back to Upload
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {currentScreen === 'cashflow' && reportData && !isLoadingReport && (
            <motion.div
              key="cashflow"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
            >
              <CashflowReportScreen
                darkMode={darkMode}
                report={reportData}
                selectedLanguage={selectedLanguage}
                onSelectLanguage={(lang) => {
                  setSelectedLanguage(lang);
                }}
                onProceedToLoan={() => setCurrentScreen('loan-offer')}
              />
            </motion.div>
          )}

          {currentScreen === 'loan-offer' && reportData && (
            <motion.div
              key="loan-offer"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
            >
              <LoanOfferScreen
                darkMode={darkMode}
                report={reportData}
                onLoanApproved={handleLoanApproved}
              />
            </motion.div>
          )}

          {currentScreen === 'repayment' && activeLoan && (
            <motion.div
              key="repayment"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25 }}
            >
              <RepaymentDashboard
                darkMode={darkMode}
                selectedLanguage={selectedLanguage}
                activeLoan={activeLoan}
                onUpdateLoan={(updated) => setActiveLoan(updated)}
                onRecoverExpiredDemoLoan={handleExpiredDemoLoan}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <ArchitectureModal
        isOpen={isArchitectureOpen}
        onClose={() => setIsArchitectureOpen(false)}
        darkMode={darkMode}
      />

      {merchant && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          darkMode={darkMode}
          merchant={merchant}
          onSave={updateProfile}
        />
      )}
    </div>
  );
}
