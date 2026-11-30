import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Sparkles,
  Coins,
  Zap,
  Volume2,
  VolumeX,
  Radio,
  Pause,
} from 'lucide-react';
import { ActiveLoan, SkimEvent, LanguageCode } from '../types';
import { ApiServiceError, apiService } from '../services/api';

interface RepaymentDashboardProps {
  darkMode: boolean;
  activeLoan: ActiveLoan;
  selectedLanguage?: LanguageCode;
  onUpdateLoan: (loan: ActiveLoan) => void;
  onRecoverExpiredDemoLoan: () => void;
}

export const RepaymentDashboard: React.FC<RepaymentDashboardProps> = ({
  darkMode,
  activeLoan,
  selectedLanguage = 'hi',
  onUpdateLoan,
  onRecoverExpiredDemoLoan,
}) => {
  const [incomingAmount, setIncomingAmount] = useState('500');
  const [paymentMode, setPaymentMode] = useState<'AUTO_SKIM' | 'DIRECT_REPAYMENT'>('AUTO_SKIM');
  const [customerName, setCustomerName] = useState('Anand Kumar');
  const [customerVpa] = useState('anand@okhdfcbank');
  const [isSimulating, setIsSimulating] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [demoLoanExpired, setDemoLoanExpired] = useState(false);
  const [lastSkimEvent, setLastSkimEvent] = useState<SkimEvent | null>(null);
  const [soundboxAudioEnabled, setSoundboxAudioEnabled] = useState(true);
  const [isLiveStreamRunning, setIsLiveStreamRunning] = useState(false);
  const [showDeveloperTools, setShowDeveloperTools] = useState(false);

  const liveStreamIntervalRef = useRef<any>(null);
  const inFlightRef = useRef(false);
  const activeLoanRef = useRef(activeLoan);
  activeLoanRef.current = activeLoan;

  const totalRepayable = Number(activeLoan.totalRepayable) || 0;
  const amountRepaid = Number(activeLoan.amountRepaid) || 0;
  const rawPercentRepaid = totalRepayable > 0 ? Math.min(100, Math.max(0, (amountRepaid / totalRepayable) * 100)) : 0;
  // A small minimum arc makes a real, small repayment visible without changing its label.
  const progressArcPercent = rawPercentRepaid > 0 ? Math.max(0.5, rawPercentRepaid) : 0;
  const percentRepaidLabel = rawPercentRepaid > 0 && rawPercentRepaid < 0.1 ? '<0.1' : rawPercentRepaid.toFixed(1);

  const processPayment = async (amt: number, cName: string, cVpa: string) => {
    if (inFlightRef.current) return;
    const currentLoan = activeLoanRef.current;
    inFlightRef.current = true;
    setIsSimulating(true);
    setPaymentError(null);
    try {
      const result = await apiService.processSkimPayment(
        currentLoan.id,
        cName || 'Customer QR',
        cVpa || 'customer@upi',
        amt,
        paymentMode === 'DIRECT_REPAYMENT' ? 100 : currentLoan.skimPercentage,
        soundboxAudioEnabled,
        selectedLanguage,
        currentLoan.dbLoanId,
        paymentMode
      );

      const { skimEvent } = result;

      const updatedLoan: ActiveLoan = {
        ...currentLoan,
        amountRepaid: Number(result.loan.amountRepaid),
        outstandingBalance: Number(result.loan.outstandingBalance),
        status: result.loan.status,
        creditScore: currentLoan.creditScore,
        skimHistory: [skimEvent, ...currentLoan.skimHistory],
      };

      onUpdateLoan(updatedLoan);
      setLastSkimEvent(skimEvent);
    } catch (error: any) {
      setPaymentError(error?.message || 'Payment could not be recorded.');
      if (error instanceof ApiServiceError && error.code === 'DEMO_LOAN_EXPIRED') {
        setDemoLoanExpired(true);
        setIsLiveStreamRunning(false);
      }
    } finally {
      inFlightRef.current = false;
      setIsSimulating(false);
    }
  };

  const handleManualSimulate = async () => {
    const amountNum = Number(incomingAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setPaymentError('Enter a valid payment amount greater than ₹0.');
      return;
    }
    await processPayment(Math.round(amountNum * 100) / 100, customerName.trim(), customerVpa.trim());
  };

  // Live Soundbox Automated Stream
  useEffect(() => {
    if (isLiveStreamRunning) {
      liveStreamIntervalRef.current = setInterval(async () => {
        if (inFlightRef.current) return;
        const tx = await apiService.fetchRandomTransaction();
        await processPayment(tx.amt, tx.name, tx.vpa);
      }, 4500);
    } else if (liveStreamIntervalRef.current) {
      clearInterval(liveStreamIntervalRef.current);
      liveStreamIntervalRef.current = null;
    }

    return () => {
      if (liveStreamIntervalRef.current) {
        clearInterval(liveStreamIntervalRef.current);
        liveStreamIntervalRef.current = null;
      }
    };
  }, [isLiveStreamRunning, soundboxAudioEnabled, selectedLanguage, paymentMode]);

  return (
    <div className="relative z-10 max-w-xl md:max-w-2xl lg:max-w-4xl mx-auto px-4 md:px-6 pt-2 pb-28 space-y-4 sm:space-y-5">
      {/* 1. PROGRESS GAUGE & ACTIVE LOAN STATUS HERO CARD */}
      <motion.div
        id="repayment-progress-hero"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`p-6 sm:p-7 relative overflow-hidden transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#23D18B] animate-pulse" />
            <span className="text-[13px] sm:text-[14px] font-medium text-white/70 dark:text-white/70 text-slate-600">
              Active Facility #{activeLoan.id}
            </span>
          </div>

        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 mt-4">
          {/* Circular Progress Gauge */}
          <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="64"
                cy="64"
                r={52}
                stroke={darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}
                strokeWidth="10"
                fill="transparent"
              />
              <circle
                cx="64"
                cy="64"
                r={52}
                stroke="#23D18B"
                strokeWidth="10"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={2 * Math.PI * 52 - (progressArcPercent / 100) * 2 * Math.PI * 52}
                strokeLinecap="round"
                fill="transparent"
                className="transition-all duration-700 ease-out"
              />
            </svg>

            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className="text-[26px] font-bold text-white dark:text-white text-slate-900 leading-none">
                {percentRepaidLabel}%
              </span>
              <span className="text-[10px] uppercase font-semibold text-[#23D18B] mt-1">
                Repaid
              </span>
            </div>
          </div>

          {/* Balances */}
          <div className="flex-1 text-center sm:text-left">
            <div className="text-[12px] text-white/60 dark:text-white/60 text-slate-500 font-medium">
              Remaining Outstanding
            </div>
            <div className="text-[36px] sm:text-[38px] font-bold text-white dark:text-white text-slate-900 leading-tight mt-0.5">
              ₹{activeLoan.outstandingBalance.toLocaleString('en-IN')}
            </div>
            <div className="text-[12px] text-white/60 dark:text-white/60 text-slate-500 mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span>Disbursed: <strong className="text-white dark:text-white text-slate-900">₹{activeLoan.disbursedAmount.toLocaleString('en-IN')}</strong></span>
              <span>&bull;</span>
              <span>Auto-Skim: <strong className="text-[#23D18B]">{activeLoan.skimPercentage}% per QR</strong></span>
            </div>
          </div>
        </div>

        {/* Step-up Unlock Bar */}
        <div className="mt-5 pt-4 border-t border-white/10 dark:border-white/10 border-black/5 flex items-center justify-between text-[11px] sm:text-[12px]">
          <div className="flex items-center gap-1.5 text-white/75 dark:text-white/75 text-slate-600">
            <Sparkles className="w-3.5 h-3.5 text-[#23D18B]" />
            <span>Trust Score: <strong className="text-white dark:text-white text-slate-900">{activeLoan.creditScore}/900</strong></span>
          </div>
          <div className="text-white/70 dark:text-white/70 text-slate-600">
            Next Unlock Limit: <strong className="text-[#23D18B]">₹{activeLoan.nextUnlockAmount.toLocaleString('en-IN')}</strong>
          </div>
        </div>
      </motion.div>

      {/* 2. DEVELOPER TOOLS (OFF BY DEFAULT) */}
      <motion.div
        id="developer-tools-simulator"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.35 }}
        className={`p-5 sm:p-6 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] sm:text-[15px] font-bold text-white dark:text-white text-slate-900 flex items-center gap-2">
              <span>Developer tools</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#4C8BFF]/20 text-[#4C8BFF] border border-[#4C8BFF]/30">
                Sale simulator
              </span>
            </h3>
            <p className="text-[11px] sm:text-[12px] text-white/50 dark:text-white/50 text-slate-500">
              Test incoming QR auto-skim and soundbox events manually. Off by default.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowDeveloperTools((prev) => {
                if (prev) setIsLiveStreamRunning(false);
                return !prev;
              });
            }}
            aria-expanded={showDeveloperTools}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              showDeveloperTools
                ? 'bg-[#23D18B]/20 text-[#23D18B] border-[#23D18B]/30'
                : 'bg-white/10 dark:bg-white/10 bg-black/5 text-white/80 dark:text-white/80 text-slate-700 border-white/15'
            }`}
          >
            {showDeveloperTools ? 'Hide tools' : 'Enable tools'}
          </button>
        </div>

        {showDeveloperTools && (
          <div id="qr-skim-simulator-card" className="mt-4 pt-4 border-t border-white/10 dark:border-white/10 border-black/5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h4 className="text-[13px] font-bold text-white dark:text-white text-slate-900">
                  UPI QR & Soundbox Simulator
                </h4>
                <p className="text-[11px] sm:text-[12px] text-white/50 dark:text-white/50 text-slate-500">
                  {paymentMode === 'DIRECT_REPAYMENT'
                    ? 'Make a direct loan repayment — the full amount reduces the outstanding balance.'
                    : `Record a customer QR sale — ${activeLoan.skimPercentage}% is applied to the loan and the rest settles to the merchant.`}
                </p>
              </div>

              {/* Soundbox Audio Switch & Live Broadcast Stream Toggle */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSoundboxAudioEnabled(!soundboxAudioEnabled)}
                  title={soundboxAudioEnabled ? 'Mute Soundbox Chime' : 'Enable Soundbox Chime'}
                  className={`p-2 rounded-full border transition-all cursor-pointer ${
                    soundboxAudioEnabled
                      ? 'bg-[#23D18B]/20 text-[#23D18B] border-[#23D18B]/30'
                      : 'bg-white/10 text-white/50 border-white/15'
                  }`}
                >
                  {soundboxAudioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setIsLiveStreamRunning(!isLiveStreamRunning)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                isLiveStreamRunning
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse'
                  : 'bg-[#4C8BFF]/20 text-[#4C8BFF] border-[#4C8BFF]/30 hover:bg-[#4C8BFF]/30'
              }`}
            >
              {isLiveStreamRunning ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span>Stop Live Stream</span>
                </>
              ) : (
                <>
                  <Radio className="w-3 h-3" />
                  <span>Auto Live Stream</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Payment type and input controls */}
        <div className="mb-3 flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-[11px] font-semibold dark:border-white/15 dark:bg-white/5">
          <button type="button" onClick={() => setPaymentMode('AUTO_SKIM')} className={`flex-1 rounded-lg px-3 py-2 ${paymentMode === 'AUTO_SKIM' ? 'bg-[#4C8BFF] text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Customer QR sale ({activeLoan.skimPercentage}% to loan)
          </button>
          <button type="button" onClick={() => setPaymentMode('DIRECT_REPAYMENT')} className={`flex-1 rounded-lg px-3 py-2 ${paymentMode === 'DIRECT_REPAYMENT' ? 'bg-[#4C8BFF] text-white' : 'text-slate-600 dark:text-slate-300'}`}>
            Direct loan repayment (100%)
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-[11px] font-medium text-white/60 dark:text-white/60 text-slate-500 block mb-1">
              Customer Payment Amount (₹)
            </label>
            <input
              type="number"
              value={incomingAmount}
              onChange={(e) => setIncomingAmount(e.target.value)}
              placeholder="e.g. 500"
              className={`w-full px-3.5 py-2.5 rounded-[18px] text-[13px] border focus:outline-none transition-all ${
                darkMode
                  ? 'bg-white/5 border-white/15 text-white focus:border-[#4C8BFF]'
                  : 'bg-white border-black/15 text-slate-900 focus:border-[#4C8BFF]'
              }`}
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-white/60 dark:text-white/60 text-slate-500 block mb-1">
              Customer Name
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Anand Kumar"
              className={`w-full px-3.5 py-2.5 rounded-[18px] text-[13px] border focus:outline-none transition-all ${
                darkMode
                  ? 'bg-white/5 border-white/15 text-white focus:border-[#4C8BFF]'
                  : 'bg-white border-black/15 text-slate-900 focus:border-[#4C8BFF]'
              }`}
            />
          </div>
        </div>

        {/* Quick Amount Presets */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/60 dark:text-white/60 text-slate-500 mb-4">
          <span>Presets:</span>
          {['150', '350', '500', '850', '1200', '2500'].map((amt) => (
            <button
              key={amt}
              onClick={() => setIncomingAmount(amt)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer ${
                incomingAmount === amt
                  ? 'bg-[#4C8BFF] text-white border-[#4C8BFF]'
                  : darkMode
                  ? 'bg-white/5 hover:bg-white/15 text-white/80 border-white/15'
                  : 'bg-black/5 hover:bg-black/10 text-slate-700 border-black/10'
              }`}
            >
              ₹{amt}
            </button>
          ))}
        </div>

        {/* Trigger Button */}
        <motion.button
          id="simulate-qr-payment-btn"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleManualSimulate}
          disabled={isSimulating || isLiveStreamRunning}
          className="min-h-[48px] w-full py-3 px-4 rounded-full text-white font-bold text-[14px] flex items-center justify-center gap-2 primary-cta-glow cursor-pointer transition-transform disabled:opacity-50"
        >
          {isSimulating ? (
            <>
              <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
              <span>Processing Backend Split...</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4" />
              <span>Simulate Customer QR Payment</span>
            </>
          )}
        </motion.button>
        {paymentError && (
          <div role="alert" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            <span>{paymentError}</span>
            <button
              type="button"
              onClick={() => {
                if (demoLoanExpired) {
                  onRecoverExpiredDemoLoan();
                } else {
                  void handleManualSimulate();
                }
              }}
              className="min-h-[44px] px-2 font-bold underline cursor-pointer"
            >
              {demoLoanExpired ? 'Start a new loan' : 'Retry'}
            </button>
          </div>
        )}

        {/* Real-time Skim Result Callout */}
        <AnimatePresence>
          {lastSkimEvent && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 p-3 rounded-[20px] bg-[#23D18B]/15 border border-[#23D18B]/30 flex items-center justify-between text-[11px] sm:text-[12px]"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#23D18B] shrink-0" />
                <div>
                  <div className="font-bold text-white dark:text-white text-slate-900">
                    Received ₹{lastSkimEvent.paymentAmount} from {lastSkimEvent.customerName}
                  </div>
                  <div className="text-white/60 dark:text-white/60 text-slate-500 text-[10px]">
                    Settled ₹{lastSkimEvent.netSettlement} to merchant bank &bull; Skimmed ₹{lastSkimEvent.skimAmount}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[#23D18B] font-bold">
                  {lastSkimEvent.repaymentType === 'DIRECT_REPAYMENT' ? '100% Direct repayment' : `-${lastSkimEvent.skimPercentage}% Auto-Skim`}
                </div>
                <div className="text-white/50 text-[10px]">
                  Rem: ₹{lastSkimEvent.loanBalanceAfter.toLocaleString('en-IN')}
                </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        )}
      </motion.div>

      {/* 3. AUTO-SKIM SETTLEMENT LEDGER */}
      <motion.div
        id="skim-history-list"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className={`p-5 sm:p-6 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-white/70" />
            <h3 className="text-[13px] sm:text-[14px] font-bold text-white dark:text-white text-slate-900">
              Automatic Skim Settlement Ledger
            </h3>
          </div>
          <span className="text-[10px] text-white/50 dark:text-white/50 text-slate-500">
            {activeLoan.skimHistory.length} events logged
          </span>
        </div>

        <div className="divide-y divide-white/10 dark:divide-white/10 divide-black/5">
          {activeLoan.skimHistory.length === 0 ? (
            <div className="py-4 text-center text-[12px] text-white/50 dark:text-white/50 text-slate-400">
              No QR scans processed yet. Tap 'Simulate Customer QR Payment' above.
            </div>
          ) : (
            activeLoan.skimHistory.slice(0, 10).map((skim) => (
              <div
                key={skim.id}
                className="py-2.5 flex items-center justify-between gap-3 text-[11px] sm:text-[12px]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-[#23D18B]/20 text-[#23D18B] flex items-center justify-center font-bold text-[10px]">
                    %
                  </div>
                  <div>
                    <div className="font-semibold text-white dark:text-white text-slate-800">
                      {skim.customerName}
                    </div>
                    <div className="text-[10px] text-white/50 dark:text-white/50 text-slate-400">
                      {skim.timestamp} &bull; Paid ₹{skim.paymentAmount} &bull; Net ₹{skim.netSettlement}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-bold text-[#23D18B]">
                    -₹{skim.skimAmount}
                  </div>
                  <div className="text-[9px] text-white/50 dark:text-white/50 text-slate-400">
                    Bal: ₹{skim.loanBalanceAfter.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
};
