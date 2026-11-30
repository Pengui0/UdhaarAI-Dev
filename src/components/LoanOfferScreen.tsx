import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LENDING_PARTNERS } from '../data/mockData';
import {
  ArrowRight,
  Sparkles,
  ChevronDown,
  Building2,
  Umbrella,
} from 'lucide-react';
import { CashflowReportData, ActiveLoan } from '../types';
import { apiService } from '../services/api';
import {
  calculateLoanRepaymentTotals,
  estimateProjectedRepaymentMonths,
  projectedSkimsCoverRepayment,
} from '../../loanMath';

interface LoanOfferScreenProps {
  darkMode: boolean;
  report: CashflowReportData;
  onLoanApproved: (loan: ActiveLoan) => void;
}

export const LoanOfferScreen: React.FC<LoanOfferScreenProps> = ({
  darkMode,
  report,
  onLoanApproved,
}) => {
  const { persona } = report;

  // Interactive slider controls
  const [loanAmount, setLoanAmount] = useState(report.eligibleAmount);
  const [tenureMonths, setTenureMonths] = useState(report.tenureMonths || 9);
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [showHowItWorks, setShowHowItWorks] = useState(true);
  const [selectedPartner, setSelectedPartner] = useState('Partner lender (simulated)');

  useEffect(() => {
    setLoanAmount(report.eligibleAmount);
    setTenureMonths(report.tenureMonths);
  }, [report.eligibleAmount, report.tenureMonths]);

  const monthlyRate = report.interestRate ?? 0;
  const annualRate = Math.round(monthlyRate * 12 * 10) / 10;
  const { totalInterest, totalRepayable } = calculateLoanRepaymentTotals(
    loanAmount,
    monthlyRate,
    tenureMonths
  );

  // Estimated daily skim based on avg daily income
  const skimPercentage = report.skimRatePercent ?? 0;
  const estDailySkim = Math.round((report.avgMonthlyIncome * (skimPercentage / 100)) / 30);
  const minimumFeasibleMonths = estimateProjectedRepaymentMonths(
    loanAmount,
    report.avgMonthlyIncome,
    monthlyRate,
    skimPercentage
  );
  const repaymentPlanFeasible = projectedSkimsCoverRepayment(
    loanAmount,
    report.avgMonthlyIncome,
    skimPercentage,
    monthlyRate,
    tenureMonths
  );

  const isIneligible = Boolean(report.decision && report.decision !== 'ELIGIBLE');

  const handleApply = async () => {
    if (isIneligible) {
      setApplyError('This statement does not meet the eligibility gates for a simulated loan offer.');
      return;
    }
    if (!repaymentPlanFeasible) {
      setApplyError(`At the statement's average monthly inflow, choose at least ${minimumFeasibleMonths} months or a smaller amount.`);
      return;
    }
    setIsApplying(true);
    setApplyError(null);
    try {
      const activeLoan = await apiService.disburseLoan(
      persona.name,
      persona.shopName,
      selectedPartner,
      loanAmount,
      tenureMonths,
      monthlyRate,
      skimPercentage,
      {
        avgMonthlyIncome: report.avgMonthlyIncome,
        avgMonthlyExpenses: report.avgMonthlyExpenses,
        volatilityScore: report.volatilityScore,
        lowBalanceDays: report.lowBalanceDays,
        topCustomerConcentration: report.topCustomerConcentration,
        monthsCovered: report.monthsCovered,
        creditCount: report.creditCount,
      }
      );
      onLoanApproved(activeLoan);
    } catch (error: any) {
      setApplyError(error?.message || 'Could not create this loan. Please try again.');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="relative z-10 max-w-xl md:max-w-2xl lg:max-w-4xl mx-auto px-4 md:px-6 pt-2 pb-28 space-y-4 sm:space-y-5">
      {/* Slim Demo Disclaimer Banner */}
      <div
        role="note"
        className={`rounded-2xl border px-3.5 py-2 text-center text-[11px] font-medium ${
          darkMode
            ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
            : 'border-amber-300 bg-amber-50 text-amber-800'
        }`}
      >
        Demonstration with synthetic data. Not a real loan offer.
      </div>

      {isIneligible && (
        <div
          role="alert"
          className={`rounded-2xl border px-4 py-3 text-center text-xs font-semibold ${
            darkMode
              ? 'border-rose-400/30 bg-rose-500/10 text-rose-200'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {report.decision === 'NEEDS_MORE_DATA'
            ? 'More statement history is needed (at least 3 months and 30 credits).'
            : 'Cashflow gates are not met yet for a simulated loan offer.'}
          {report.reasons && report.reasons.length > 0 ? ` (${report.reasons.join(', ')})` : ''}
        </div>
      )}

      {/* 1. HERO OFFER GLASS CARD */}
      <motion.div
        id="loan-offer-main-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`p-6 sm:p-7 relative overflow-hidden transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="text-[13px] sm:text-[14px] font-medium text-white/70 dark:text-white/70 text-slate-600">
            Simulated Credit Limit
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#23D18B]/15 text-[#23D18B] border border-[#23D18B]/30">
            <Sparkles className="w-3 h-3" />
            <span>Simulated Offer</span>
          </span>
        </div>

        {/* Hero Number: 38-40px bold */}
        <div className="mt-1 flex items-baseline">
          <span className="text-[38px] sm:text-[40px] font-bold tracking-tight text-white dark:text-white text-slate-900 leading-tight">
            ₹{loanAmount.toLocaleString('en-IN')}
          </span>
        </div>

        <p className="mt-2 text-[12px] sm:text-[13px] text-white/60 dark:text-white/60 text-slate-500">
          Computed from your monthly inflow and cashflow volatility. The interest rate is a fixed demo assumption; estimated repayment time follows your average inflow and skim rate.
        </p>

        {/* Quick Rate & Skim Metrics */}
        <div className="grid grid-cols-2 gap-2.5 mt-5 pt-4 border-t border-white/10 dark:border-white/10 border-black/5">
          <div
            className={`p-3 rounded-[20px] ${
              darkMode ? 'glass-chip' : 'glass-chip-light'
            }`}
          >
            <div className="text-[11px] text-white/60 dark:text-white/60 text-slate-500 font-medium">
              Interest Rate
            </div>
            <div className="text-[16px] font-bold text-white dark:text-white text-slate-900 mt-0.5">
              {monthlyRate}% / mo
            </div>
            <div className="text-[10px] text-white/45 dark:text-white/45 text-slate-400">
              {annualRate}% p.a. (flat)
            </div>
          </div>

          <div
            className={`p-3 rounded-[20px] ${
              darkMode ? 'glass-chip' : 'glass-chip-light'
            }`}
          >
            <div className="text-[11px] text-white/60 dark:text-white/60 text-slate-500 font-medium">
              Daily Auto-Skim
            </div>
            <div className="text-[16px] font-bold text-[#23D18B] mt-0.5">
              {skimPercentage}%
            </div>
            <div className="text-[10px] text-white/45 dark:text-white/45 text-slate-400">
              Per QR Scan
            </div>
          </div>
        </div>

        {/* Interactive Customizer Sliders */}
        <div className="mt-5 pt-4 border-t border-white/10 dark:border-white/10 border-black/5 space-y-4">
          {/* Loan Amount Slider */}
          <div>
            <div className="flex items-center justify-between text-[12px] font-semibold mb-2">
              <span className="text-white/70 dark:text-white/70 text-slate-600">Borrow Amount:</span>
              <span className="text-white dark:text-white text-slate-900 font-bold">
                ₹{loanAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              type="range"
              min={isIneligible ? 0 : 25000}
              max={report.eligibleAmount}
              step={5000}
              disabled={isIneligible}
              value={loanAmount}
              onChange={(e) => setLoanAmount(Number(e.target.value))}
              className="w-full h-2 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#4C8BFF]"
            />
            <div className="flex justify-between text-[10px] text-white/50 dark:text-white/50 text-slate-400 mt-1">
              <span>₹25,000</span>
              <span>Max: ₹{report.eligibleAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Tenure Slider */}
          <div>
            <div className="flex items-center justify-between text-[12px] font-semibold mb-2">
              <span className="text-white/70 dark:text-white/70 text-slate-600">Target Repayment Window:</span>
              <span className="text-white dark:text-white text-slate-900 font-bold">
                {tenureMonths} Months
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={120}
              step={1}
              value={tenureMonths}
              onChange={(e) => setTenureMonths(Number(e.target.value))}
              className="w-full h-2 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#4C8BFF]"
            />
            <div className="flex justify-between text-[10px] text-white/50 dark:text-white/50 text-slate-400 mt-1">
              <span>3 Months</span>
              <span>120 Months</span>
            </div>
          </div>
        </div>

        {/* Underwriting Repayment Summary Chips */}
        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-white/10 dark:border-white/10 border-black/5 text-center">
          <div className="p-2.5 rounded-[18px] bg-white/5">
            <div className="text-[10px] text-white/60 dark:text-white/60 text-slate-500">Total flat interest</div>
            <div className="text-[13px] sm:text-[14px] font-bold text-white dark:text-white text-slate-900 mt-0.5">
              ₹{totalInterest.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="p-2.5 rounded-[18px] bg-white/5">
            <div className="text-[10px] text-white/60 dark:text-white/60 text-slate-500">Daily Skim</div>
            <div className="text-[13px] sm:text-[14px] font-bold text-[#23D18B] mt-0.5">
              ~₹{estDailySkim}/day
            </div>
          </div>

          <div className="p-2.5 rounded-[18px] bg-white/5">
            <div className="text-[10px] text-white/60 dark:text-white/60 text-slate-500">Total Due</div>
            <div className="text-[13px] sm:text-[14px] font-bold text-white dark:text-white text-slate-900 mt-0.5">
              ₹{totalRepayable.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
        {!repaymentPlanFeasible && (
          <p role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            At this amount, the statement&apos;s average monthly inflow needs at least {minimumFeasibleMonths} months to cover the projected repayment. Choose a longer window or a smaller amount.
          </p>
        )}
      </motion.div>

      {/* 2. HOW AUTO-SKIM WORKS GLASS CARD */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.35 }}
        className={`p-5 sm:p-6 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <button
          onClick={() => setShowHowItWorks(!showHowItWorks)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <div>
            <h3 className="text-[14px] sm:text-[15px] font-bold text-white dark:text-white text-slate-900">
              How Auto-Skim Works (No Fixed EMIs)
            </h3>
            <p className="text-[11px] sm:text-[12px] text-white/50 dark:text-white/50 text-slate-500">
              Zero penalty on slow days &bull; Seamless micro-repayment
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-white/60 transition-transform ${
              showHowItWorks ? 'rotate-180' : ''
            }`}
          />
        </button>

        <AnimatePresence>
          {showHowItWorks && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 pt-3 border-t border-white/10 dark:border-white/10 border-black/5 space-y-3"
            >
              {/* Visual 3-Step Flow */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] sm:text-[12px]">
                <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                  <div className="font-bold text-[#4C8BFF]">1. Customer Scans QR</div>
                  <div className="text-white/70 dark:text-white/70 text-slate-600 mt-1">
                    Pays ₹500 via GPay / PhonePe / Paytm
                  </div>
                </div>

                <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                  <div className="font-bold text-[#23D18B]">2. Auto {skimPercentage}% Skim</div>
                  <div className="text-white/70 dark:text-white/70 text-slate-600 mt-1">
                    ₹{Math.round(500 * (skimPercentage / 100))} automatically repays loan balance
                  </div>
                </div>

                <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                  <div className="font-bold text-white dark:text-white text-slate-900">3. {100 - skimPercentage}% Bank Credit</div>
                  <div className="text-white/70 dark:text-white/70 text-slate-600 mt-1">
                    ₹{Math.round(500 - 500 * (skimPercentage / 100))} hits your merchant account instantly
                  </div>
                </div>
              </div>

              {/* Protection Notice */}
              <div className="p-3 rounded-[20px] bg-[#F2A72E]/10 border border-[#F2A72E]/25 text-[11px] sm:text-[12px] flex items-start gap-2.5">
                <Umbrella className="w-4 h-4 text-[#F2A72E] shrink-0 mt-0.5" />
                <div className="text-white/85 dark:text-white/85 text-slate-700">
                  <strong className="text-[#F2A72E]">Rainy Day Protection:</strong> On slow business days, your repayment reduces proportionately with zero bounce fees or penalties.
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 3. LENDING PARTNER SELECTOR */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className={`p-5 sm:p-6 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="text-[13px] font-bold text-white dark:text-white text-slate-900 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-white/70" />
            <span>Select Partner Lender (Simulated)</span>
          </div>
          <span className="text-[10px] font-semibold text-[#23D18B]">Demo Flow Only</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {LENDING_PARTNERS.map((p) => {
            const isSelected = selectedPartner === p.name;
            return (
              <button
                key={p.name}
                onClick={() => setSelectedPartner(p.name)}
                className={`p-3 rounded-[20px] text-left transition-all border cursor-pointer ${
                  isSelected
                    ? 'bg-[#4C8BFF] text-white border-[#4C8BFF] shadow-[0_4px_20px_rgba(76,139,255,0.4)]'
                    : darkMode
                    ? 'glass-chip hover:bg-white/12 text-white/80'
                    : 'glass-chip-light hover:bg-white/90 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg">{p.logo}</span>
                  <span className="text-[10px] font-bold opacity-85">{p.rating}</span>
                </div>
                <div className="text-[12px] font-bold mt-1.5 truncate">{p.name}</div>
                <div className="text-[9px] opacity-70 mt-0.5">{p.subtitle}</div>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* 4. ANCHORED PRIMARY CTA BUTTON */}
      <div className="fixed bottom-0 left-0 right-0 p-4 z-30 pointer-events-none flex justify-center">
        <div className="w-full max-w-md pointer-events-auto">
          <motion.button
            id="apply-loan-cta-btn"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleApply}
            disabled={isApplying || isIneligible || !repaymentPlanFeasible}
            className="w-full py-4 px-6 rounded-full text-white font-bold text-[15px] sm:text-[16px] tracking-wide flex items-center justify-center gap-2 primary-cta-glow cursor-pointer transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isApplying ? (
              <>
                <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Disbursing to Bank Account...</span>
              </>
            ) : (
              <>
                <span>Disburse Loan via {selectedPartner.split(' ')[0]}</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </motion.button>
          {applyError && (
            <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <span>{applyError}</span>
              <button
                type="button"
                onClick={handleApply}
                className="min-h-[44px] px-2 font-bold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
