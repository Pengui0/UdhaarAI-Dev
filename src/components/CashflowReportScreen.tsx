import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Volume2,
  Square,
  Loader2,
  AlertCircle,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  ChevronDown,
  Receipt,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { CashflowReportData, LanguageCode } from '../types';
import { apiService, buildDataDerivedExplanation, type EvalResultsSummary } from '../services/api';
import { SUPPORTED_LANGUAGES } from '../data/mockData';

const ENGINE_LABELS: Record<'bedrock' | 'gemini' | 'deterministic', string> = {
  bedrock: 'Amazon Bedrock',
  gemini: 'Google Gemini',
  deterministic: 'Built-in rules',
};

interface CashflowReportScreenProps {
  darkMode: boolean;
  report: CashflowReportData;
  selectedLanguage: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  onProceedToLoan: () => void;
}

export const CashflowReportScreen: React.FC<CashflowReportScreenProps> = ({
  darkMode,
  report,
  selectedLanguage,
  onSelectLanguage,
  onProceedToLoan,
}) => {
  const [audioStatus, setAudioStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [audioErrorMsg, setAudioErrorMsg] = useState<string | null>(null);
  const [showTransactionLedger, setShowTransactionLedger] = useState(false);
  const [evalResults, setEvalResults] = useState<EvalResultsSummary | null>(null);
  const [explainState, setExplainState] = useState<{
    explanation: CashflowReportData['explanation'];
    engine: 'bedrock' | 'gemini' | 'deterministic';
  }>(() => ({
    explanation:
      report.explanationEngine && report.explanationEngine !== 'deterministic' && report.explanation?.summary
        ? report.explanation
        : buildDataDerivedExplanation(report, selectedLanguage),
    engine: report.explanationEngine || 'deterministic',
  }));
  const [explainError, setExplainError] = useState<string | null>(null);
  const [isRefreshingExplain, setIsRefreshingExplain] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const { persona } = report;
  const currentLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLanguage) || SUPPORTED_LANGUAGES[0];

  const localizedExplanation = explainState.explanation;

  const refreshExplanation = async () => {
    setIsRefreshingExplain(true);
    setExplainError(null);
    try {
      const res = await apiService.explainReport(report, selectedLanguage);
      if (res.engine !== 'deterministic' && res.explanation.summary) {
        setExplainState({ explanation: res.explanation, engine: res.engine });
      } else {
        setExplainState({
          explanation: buildDataDerivedExplanation(report, selectedLanguage),
          engine: 'deterministic',
        });
      }
    } catch (err: any) {
      setExplainError(err?.message || 'Could not refresh explanation.');
      setExplainState({
        explanation: buildDataDerivedExplanation(report, selectedLanguage),
        engine: 'deterministic',
      });
    } finally {
      setIsRefreshingExplain(false);
    }
  };

  useEffect(() => {
    if (report.explanationEngine && report.explanationEngine !== 'deterministic' && report.explanation?.summary) {
      setExplainState({ explanation: report.explanation, engine: report.explanationEngine });
      setExplainError(null);
    } else {
      setExplainState({
        explanation: buildDataDerivedExplanation(report, selectedLanguage),
        engine: report.explanationEngine || 'deterministic',
      });
    }
  }, [report, selectedLanguage]);

  useEffect(() => {
    let active = true;
    apiService.fetchEvalResults().then((data) => {
      if (active && data) setEvalResults(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const stopAllAudio = () => {
    apiService.stopSpeech();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioStatus('idle');
  };

  const fallbackToBrowserSpeech = (spokenText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioStatus('error');
      setAudioErrorMsg('Voice playback is unavailable in this browser.');
      return;
    }
    setAudioStatus('playing');
    apiService.speakText(
      spokenText,
      selectedLanguage,
      () => setAudioStatus('playing'),
      () => setAudioStatus('idle'),
      () => {
        setAudioStatus('error');
        setAudioErrorMsg('Could not play audio explanation.');
      }
    );
  };

  const handleToggleAudio = async () => {
    if (audioStatus === 'loading' || audioStatus === 'playing') {
      stopAllAudio();
      return;
    }

    const spokenText = (localizedExplanation.audioTranscript || localizedExplanation.summary).slice(0, 1500);
    setAudioErrorMsg(null);
    setAudioStatus('loading');

    // Allocate the Audio element synchronously during the user tap for mobile autoplay compatibility
    const audio = typeof Audio !== 'undefined' ? new Audio() : null;
    audioElRef.current = audio;

    try {
      const blob = await apiService.synthesizeSpeech(spokenText, selectedLanguage);
      if (audioElRef.current !== audio || !audio) {
        return; // Stopped while loading
      }
      const objectUrl = URL.createObjectURL(blob);
      audioUrlRef.current = objectUrl;
      audio.src = objectUrl;
      audio.onended = () => stopAllAudio();
      audio.onerror = () => {
        stopAllAudio();
        fallbackToBrowserSpeech(spokenText);
      };
      await audio.play();
      setAudioStatus('playing');
    } catch {
      // Automatic silent fallback to browser speechSynthesis on 422 / missing AWS creds / playback block
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      audioElRef.current = null;
      fallbackToBrowserSpeech(spokenText);
    }
  };

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [selectedLanguage]);

  const formatCurrency = (val: number) => {
    return `₹${val.toLocaleString('en-IN')}`;
  };

  const chartData = persona.monthlyData.map((m) => ({
    name: m.month,
    fullMonth: m.monthLabel,
    Income: m.inflow,
    Expenses: m.outflow,
  }));

  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-4 px-4 pb-28 pt-2 md:px-6 sm:space-y-5">
      {/* 1. ONE LARGE GLASS HERO CARD */}
      <motion.div
        id="hero-income-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className={`relative overflow-hidden rounded-[28px] border p-5 sm:p-7 ${
          darkMode ? 'border-white/10 bg-slate-900/90 shadow-[0_20px_60px_rgba(15,23,42,0.22)]' : 'border-slate-200 bg-white/85 shadow-[0_12px_35px_rgba(15,23,42,0.06)]'
        }`}
      >
        <div className="relative z-10 flex flex-col items-start">
          {/* Label */}
          <div className={`text-[12px] font-semibold uppercase tracking-[0.22em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Avg. Monthly Income
          </div>

          {/* Big Hero Number: 36-40px bold */}
          <div className="mt-2 flex items-baseline">
            <span className={`text-[38px] font-black tracking-[-0.06em] sm:text-[44px] ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {formatCurrency(report.avgMonthlyIncome)}
            </span>
          </div>

          {/* Small Green Trend Pill below hero number */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1.5 text-[12px] font-semibold text-emerald-700">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>▲ {report.growthVsLastQuarter}% vs first month on record</span>
          </div>

          {/* One line of supporting context in dim text */}
          <p className={`mt-4 text-[12px] sm:text-[13px] leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-500'}`}>
            Based on verified UPI QR soundbox & bank statement inflows
          </p>
        </div>
      </motion.div>

      {/* 2. HORIZONTALLY-SCROLLABLE ROW OF 4 SMALL GLASS CHIP CARDS */}
      <div className="space-y-1.5">
        <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 snap-x scrollbar-none">
          {/* 1. Avg Expenses */}
          <motion.div
            id="chip-avg-expenses"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 }}
            className={`min-w-[150px] flex-1 rounded-[22px] border p-4 snap-start shrink-0 ${
              darkMode ? 'border-white/10 bg-slate-900/80' : 'border-slate-200 bg-white/80'
            }`}
          >
            <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Avg Expenses
            </div>
            <div className={`mt-2 text-[18px] font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {formatCurrency(report.avgMonthlyExpenses)}
            </div>
            <div className={`mt-0.5 text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Operating outflow
            </div>
          </motion.div>

          {/* 2. Low-Balance Days — uses WARNING-AMBER #F2A72E accent */}
          <motion.div
            id="chip-low-balance-days"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className={`min-w-[150px] flex-1 rounded-[22px] border bg-amber-50 p-4 snap-start shrink-0 ${
              darkMode ? 'border-amber-500/30 bg-amber-500/5' : 'border-amber-200 bg-amber-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">
              <span>Low-Balance Days</span>
              <AlertTriangle className="h-3.5 w-3.5" />
            </div>
            <div className="mt-2 text-[18px] font-bold text-amber-700">
              {report.lowBalanceDays} days
            </div>
            <div className="mt-0.5 text-[11px] text-amber-700/75">
              Warning signal
            </div>
          </motion.div>

          {/* 3. Volatility */}
          <motion.div
            id="chip-volatility"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 }}
            className={`min-w-[150px] flex-1 rounded-[22px] border p-4 snap-start shrink-0 ${
              darkMode ? 'border-white/10 bg-slate-900/80' : 'border-slate-200 bg-white/80'
            }`}
          >
            <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Volatility
            </div>
            <div className="mt-2 text-[18px] font-bold text-emerald-600">
              {report.volatilityScore}%
            </div>
            <div className={`mt-0.5 text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Low Risk
            </div>
          </motion.div>

          {/* 4. Top Customer Concentration */}
          <motion.div
            id="chip-customer-concentration"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className={`min-w-[150px] flex-1 rounded-[22px] border p-4 snap-start shrink-0 ${
              darkMode ? 'border-white/10 bg-slate-900/80' : 'border-slate-200 bg-white/80'
            }`}
          >
            <div className={`text-[10px] font-bold uppercase tracking-[0.18em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Top Customer
            </div>
            <div className={`mt-2 text-[18px] font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {report.topCustomerConcentration}%
            </div>
            <div className={`mt-0.5 text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Concentration
            </div>
          </motion.div>
        </div>
      </div>

      {/* 3. GLASS CHART CARD: Income-vs-Expense Bar Chart */}
      <motion.div
        id="glass-chart-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.35 }}
        className={`rounded-[28px] border p-5 sm:p-6 ${
          darkMode ? 'border-white/10 bg-slate-900/90' : 'border-slate-200 bg-white/85'
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className={`text-[14px] font-bold sm:text-[15px] ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Income vs Expenses
            </h3>
            <p className={`text-[11px] sm:text-[12px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {report.monthsCovered}-month verified cashflow breakdown
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
            {report.monthsCovered} Months
          </span>
        </div>

        {/* Bar Chart Container */}
        <div className="h-48 w-full sm:h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: darkMode ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)', fontSize: 11 }}
                axisLine={{ stroke: darkMode ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: darkMode ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)', fontSize: 10 }}
                tickFormatter={(v) => `₹${v / 1000}k`}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)' }}
                contentStyle={{
                  backgroundColor: darkMode ? '#121426' : '#ffffff',
                  borderColor: darkMode ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.08)',
                  borderRadius: '16px',
                  color: darkMode ? '#ffffff' : '#000000',
                  fontSize: '12px',
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.2)',
                }}
                formatter={(val: number) => [`₹${val.toLocaleString('en-IN')}`, '']}
              />
              {/* Income Bar: Solid Blue #4C8BFF */}
              <Bar dataKey="Income" name="Income" fill="#2563EB" radius={[8, 8, 0, 0]} maxBarSize={22} />
              {/* Expense Bar: Faint White rgba(255,255,255,0.25) / faint slate in light */}
              <Bar dataKey="Expenses" name="Expenses" fill={darkMode ? 'rgba(255,255,255,0.24)' : 'rgba(100,116,139,0.32)'} radius={[8, 8, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Small Legend Below */}
        <div className={`mt-3 flex items-center justify-center gap-6 border-t pt-3 text-[11px] sm:text-[12px] ${darkMode ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
            <span className="font-medium">Income</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-sm ${darkMode ? 'bg-white/30' : 'bg-slate-400/40'}`} />
            <span className="font-medium">Expenses</span>
          </div>
        </div>
      </motion.div>

      {/* 4. GLASS "EXPLAINABILITY" CARD (Speaker icon on left, Plain-language text on right quoting actual numbers) */}
      <motion.div
        id="glass-explainability-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className={`rounded-[28px] border p-5 sm:p-6 ${
          darkMode ? 'border-white/10 bg-slate-900/90' : 'border-slate-200 bg-white/85'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-start gap-4">
          {/* Listen / Stop Button on Left */}
          <motion.button
            id="speaker-audio-toggle-btn"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void handleToggleAudio()}
            aria-label={audioStatus === 'playing' ? 'Stop voice explanation' : 'Listen to voice explanation'}
            className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-[12px] font-semibold transition-colors cursor-pointer ${
              audioStatus === 'playing'
                ? 'border-blue-600 bg-blue-600 text-white shadow-[0_10px_30px_rgba(37,99,235,0.35)]'
                : audioStatus === 'error'
                  ? 'border-rose-400/50 bg-rose-500/10 text-rose-500'
                  : darkMode
                    ? 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            {audioStatus === 'loading' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading…</span>
              </>
            ) : audioStatus === 'playing' ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </>
            ) : audioStatus === 'error' ? (
              <>
                <AlertCircle className="h-4 w-4" />
                <span>Retry</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                <span>Listen</span>
              </>
            )}
          </motion.button>

          {/* Plain-Language Text on Right in Selected Indian Language */}
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`text-[13px] font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                Vernacular Underwriting Explanation
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-medium ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  Engine: {ENGINE_LABELS[explainState.engine]}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                  {currentLangObj.nativeName}
                </span>
              </div>
            </div>

            {explainError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                <span>{explainError}</span>
                <button
                  type="button"
                  onClick={() => void refreshExplanation()}
                  disabled={isRefreshingExplain}
                  className="min-h-[44px] px-2 font-bold underline cursor-pointer"
                >
                  {isRefreshingExplain ? 'Retrying…' : 'Retry'}
                </button>
              </div>
            )}

            {audioStatus === 'error' && audioErrorMsg && (
              <p role="alert" className="text-[11px] font-medium text-rose-500">
                {audioErrorMsg}
              </p>
            )}

            {/* Quoting actual numbers back to the merchant */}
            <p className={`text-[12px] leading-relaxed sm:text-[13px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              {localizedExplanation.summary}
            </p>

            {/* Underwriting Highlights */}
            <div className="space-y-1.5 pt-1">
              {localizedExplanation.highlights.slice(0, 2).map((item, idx) => (
                <div key={idx} className={`flex items-start gap-2 text-[11px] sm:text-[12px] ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Collapsible Classified UPI Transaction Stream */}
      <div className={`rounded-[28px] border p-4 sm:p-5 ${darkMode ? 'border-white/10 bg-slate-900/90' : 'border-slate-200 bg-white/85'}`}>
        <button
          onClick={() => setShowTransactionLedger(!showTransactionLedger)}
          className="flex w-full cursor-pointer items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Receipt className={`h-4 w-4 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`} />
            <span className={`text-[12px] font-bold sm:text-[13px] ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              Verified UPI Transactions ({persona.transactions.length})
            </span>
          </div>
          <div className={`flex items-center gap-1 text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            <span>{showTransactionLedger ? 'Hide' : 'View Stream'}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showTransactionLedger ? 'rotate-180' : ''}`} />
          </div>
        </button>

        <AnimatePresence>
          {showTransactionLedger && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="mt-3 divide-y divide-white/10 dark:divide-white/10 divide-black/5 overflow-hidden"
            >
              {persona.transactions.map((txn) => {
                const isInflow = txn.direction === 'INFLOW';
                return (
                  <div key={txn.id} className="py-2.5 flex items-center justify-between text-[11px] sm:text-[12px]">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          isInflow
                            ? 'bg-[#23D18B]/20 text-[#23D18B]'
                            : 'bg-white/10 text-white/60 dark:text-white/60 text-slate-500'
                        }`}
                      >
                        {isInflow ? '↓' : '↑'}
                      </div>
                      <div>
                        <div className="font-semibold text-white dark:text-white text-slate-800">
                          {txn.counterparty}
                        </div>
                        <div className="text-[10px] text-white/45 dark:text-white/45 text-slate-400">
                          {txn.timestamp} &bull; {txn.memo || txn.category}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-bold ${
                          isInflow ? 'text-[#23D18B]' : 'text-white/70 dark:text-white/70 text-slate-600'
                        }`}
                      >
                        {isInflow ? '+' : '-'}₹{txn.amount.toLocaleString('en-IN')}
                      </div>
                      <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-white/10 text-white/60 dark:text-white/60 text-slate-500">
                        {txn.mode}
                      </span>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Evaluation Card (only shown when eval/results.json exists) */}
      {evalResults && (
        <div className={`rounded-[24px] border px-4 py-3 text-[11px] sm:px-5 ${darkMode ? 'border-white/10 bg-slate-900/80 text-slate-300' : 'border-slate-200 bg-white/80 text-slate-600'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`font-bold ${darkMode ? 'text-white' : 'text-slate-800'}`}>
              Statement Parser Evaluation
            </span>
            <span>
              Rows evaluated: <strong>{evalResults.evaluatedRows}</strong> &bull; Category accuracy:{' '}
              <strong>
                {evalResults.providers?.[0]?.categoryAccuracy !== null &&
                evalResults.providers?.[0]?.categoryAccuracy !== undefined
                  ? `${evalResults.providers[0].categoryAccuracy}%`
                  : 'N/A'}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="pt-1">
        <motion.button
          id="view-loan-offer-cta-btn"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={onProceedToLoan}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[22px] border border-blue-600 bg-blue-600 px-6 py-3.5 text-[15px] font-bold text-white shadow-[0_10px_28px_rgba(37,99,235,0.25)] transition-all hover:bg-blue-500 cursor-pointer"
        >
          <span>View Your Loan Offer</span>
          <ArrowRight className="h-5 w-5" />
        </motion.button>
      </div>
    </div>
  );
};
