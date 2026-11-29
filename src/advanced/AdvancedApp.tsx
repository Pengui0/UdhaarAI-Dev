import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogOut } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { BackgroundMesh } from '../components/BackgroundMesh';
import { UploadScreen } from '../components/UploadScreen';
import { CashflowReportScreen } from '../components/CashflowReportScreen';
import { LoanOfferScreen } from '../components/LoanOfferScreen';
import { RepaymentDashboard } from '../components/RepaymentDashboard';
import { ArchitectureModal } from '../components/ArchitectureModal';
import { EditProfileModal } from '../components/EditProfileModal';
import { AuthPage } from '../pages/AuthPage';
import { AppFlowState } from '../hooks/useAppFlowState';

export interface AdvancedAppProps {
  flow: AppFlowState;
  onSwitchToSimple: () => void;
}

export const AdvancedApp: React.FC<AdvancedAppProps> = ({
  flow,
  onSwitchToSimple,
}) => {
  const [isArchitectureOpen, setIsArchitectureOpen] = useState<boolean>(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState<boolean>(false);

  const {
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
    handleLoanApproved,
    handleExpiredDemoLoan,
  } = flow;

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Loading…
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="relative">
        <div className="fixed right-4 top-4 z-50">
          <button
            type="button"
            onClick={onSwitchToSimple}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 cursor-pointer"
          >
            Simple view
          </button>
        </div>
        <AuthPage />
      </div>
    );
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
        onSwitchToSimple={onSwitchToSimple}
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
};

export default AdvancedApp;
