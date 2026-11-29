import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UploadCloud,
  CheckCircle2,
  QrCode,
  ArrowRight,
  ShieldCheck,
  Zap,
  RefreshCw,
  Terminal,
  Sparkles,
  Sliders,
  Store,
} from 'lucide-react';
import { MerchantPersona } from '../types';
import { MERCHANT_PERSONAS } from '../data/mockData';
import { apiService, ParsedStatementResult } from '../services/api';
import sampleStatementRaw from '../data/sample-transaction-export.csv?raw';
import demoTeaStallRaw from '../data/demo-tea-stall.csv?raw';
import demoVegetableVendorRaw from '../data/demo-vegetable-vendor.csv?raw';
import demoMobileRepairRaw from '../data/demo-mobile-repair.csv?raw';

const SYNTHETIC_DEMO_MERCHANTS = [
  {
    id: 'tea-stall',
    icon: '☕',
    shopName: 'Ramesh Chai & Bun Maska',
    merchantName: 'Ramesh Patel',
    category: 'Tea Stall',
    subtitle: 'Hinglish chai udhar + dairy & gas memos',
    fileName: 'demo-tea-stall.csv',
    rawCsv: demoTeaStallRaw,
  },
  {
    id: 'vegetable-vendor',
    icon: '🥬',
    shopName: 'Sita Sabzi Mandi',
    merchantName: 'Sita Devi',
    category: 'Vegetable Vendor',
    subtitle: 'Mandi thok + sabzi thela QR scans',
    fileName: 'demo-vegetable-vendor.csv',
    rawCsv: demoVegetableVendorRaw,
  },
  {
    id: 'mobile-repair',
    icon: '📱',
    shopName: 'Vikram Mobile Care',
    merchantName: 'Vikram Singh',
    category: 'Mobile Repair Shop',
    subtitle: 'Screen glass, spares & MSEB bijli memos',
    fileName: 'demo-mobile-repair.csv',
    rawCsv: demoMobileRepairRaw,
  },
];

interface UploadScreenProps {
  darkMode: boolean;
  selectedPersona: MerchantPersona;
  onSelectPersona: (persona: MerchantPersona) => void;
  onAnalysisComplete: (customData?: Partial<MerchantPersona>) => void;
}

export const UploadScreen: React.FC<UploadScreenProps> = ({
  darkMode,
  selectedPersona,
  onSelectPersona,
  onAnalysisComplete,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState(0);
  const [progressPercent, setProgressPercent] = useState(0);
  const [showCustomConfig, setShowCustomConfig] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastRetryAction, setLastRetryAction] = useState<(() => void) | null>(null);

  // Custom simulation inputs
  const [customIncome, setCustomIncome] = useState(85000);
  const [customExpenses, setCustomExpenses] = useState(51000);
  const [customDailyScans, setCustomDailyScans] = useState(48);
  const [customShopName, setCustomShopName] = useState('Shiv Shakti General Store');
  const [customMerchantName, setCustomMerchantName] = useState('Suresh Patel');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const processingSteps = [
    { title: 'Statement Ingestion', desc: 'Extracting transaction records from your statement...' },
    { title: 'Memo & Entity Extraction', desc: 'Classifying UPI handles, merchant QRs & recurring payers...' },
    { title: 'Anti-Fraud & Roundtrip Scrub', desc: 'Filtering circular transfers & non-retail inflows...' },
    { title: 'Cashflow Underwriting Engine', desc: 'Computing volatility index, HHI concentration & liquidity buffer...' },
    { title: 'Vernacular Credit Synthesis', desc: 'Synthesizing plain-language underwriting memo...' },
  ];

  // When resolveCustomData is provided, this runs REAL parsing (either an
  // uploaded file or the bundled sample export) through /api/parse-statement
  // and feeds genuine computed analytics into the report. Persona quick-demo
  // clicks pass no resolver and keep using the curated persona data.
  const startAnalysis = (fileName: string, resolveCustomData?: () => Promise<Partial<MerchantPersona>>) => {
    setParseError(null);
    setUploadedFileName(fileName);
    setIsProcessing(true);
    setProcessingStage(0);
    setProgressPercent(15);

    const timers = [
      setTimeout(() => {
      setProcessingStage(1);
      setProgressPercent(38);
      }, 500),
      setTimeout(() => {
      setProcessingStage(2);
      setProgressPercent(62);
      }, 1100),
      setTimeout(() => {
      setProcessingStage(3);
      setProgressPercent(84);
      }, 1700),
      setTimeout(() => {
      setProcessingStage(4);
      setProgressPercent(90);
      }, 2300),
    ];

    // Start parsing right away. Progress animation must not delay the actual
    // network request, which was especially noticeable on larger statements.
    const clearProgressTimers = () => timers.forEach(clearTimeout);
    const finish = async () => {
      try {
        const customData = resolveCustomData ? await resolveCustomData() : undefined;
        clearProgressTimers();
        setProcessingStage(processingSteps.length - 1);
        setProgressPercent(100);
        setIsProcessing(false);
        onAnalysisComplete(customData);
      } catch (err: any) {
        clearProgressTimers();
        setIsProcessing(false);
        setParseError(err?.message || 'Could not parse this file. Try a CSV/TXT export, or use the sample dataset below.');
      }
    };
    void finish();
  };

  // Turns a real parsed statement into the same shape the rest of the app
  // expects, so real data flows through the exact same report/loan pipeline
  // the curated demo personas use — no separate "fake" code path.
  const buildCustomDataFromRawText = async (
    rawText: string,
    shopLabel: string,
    merchantLabel: string
  ): Promise<Partial<MerchantPersona>> => {
    const result = await apiService.parseStatement(rawText);
    return buildCustomDataFromParsedStatement(result, shopLabel, merchantLabel);
  };

  const buildCustomDataFromParsedStatement = (
    result: ParsedStatementResult,
    shopLabel: string,
    merchantLabel: string
  ): Partial<MerchantPersona> & { reportId?: string } => {
    const a = result.analytics;
    const u = result.underwriting;
    const transactions = (result.transactions || []).map((txn) => ({
      id: txn.id,
      timestamp: txn.date,
      counterparty: txn.counterparty,
      counterpartyUPI: '',
      category: txn.category,
      direction: txn.direction === 'CREDIT' ? 'INFLOW' as const : 'OUTFLOW' as const,
      amount: txn.amount,
      mode: txn.category === 'CUSTOMER_QR_INFLOW' ? 'UPI_QR' as const : 'UPI_P2P' as const,
      memo: txn.memo,
    }));

    return {
      reportId: result.savedReport?.id,
      id: `parsed-${Date.now()}`,
      name: merchantLabel,
      shopName: shopLabel,
      category: 'Parsed from Statement',
      avgMonthlyIncome: a.avgMonthlyIncome,
      avgMonthlyExpenses: a.avgMonthlyExpenses,
      volatilityScore: a.volatilityScore,
      volatilityLabel: a.volatilityLabel as MerchantPersona['volatilityLabel'],
      lowBalanceDays: a.lowBalanceDays,
      topCustomerConcentration: a.topCustomerConcentration,
      dailyTxnCount: a.dailyTxnCount,
      cashBufferDays: Math.max(1, Math.round((a.avgMonthlyIncome - a.avgMonthlyExpenses) / (a.avgMonthlyExpenses / 30 || 1))),
      monthlyData: a.monthlyData,
      transactions,
      ...(u
        ? {
            eligibleAmount: u.eligibleAmount,
            interestRatePerMonth: u.interestRateMonthly,
            recommendedTenureMonths: u.recommendedTenureMonths,
            recommendedSkimRate: u.recommendedSkimRate,
          }
        : {}),
    };
  };

  const readFileAsText = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the file.'));
      reader.readAsText(file);
    });

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
      };
      reader.onerror = () => reject(new Error('Could not read the PDF file.'));
      reader.readAsDataURL(file);
    });

  const analyseUploadedFile = (file: File) => {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isTextExport = /\.(csv|txt)$/i.test(file.name);
    if (!isPdf && !isTextExport) {
      setParseError('Upload a PDF, CSV, or TXT transaction statement.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setParseError('File is too large. Upload a statement smaller than 10 MB.');
      return;
    }

    startAnalysis(file.name, async () => {
      const result = isPdf
        ? await apiService.parsePdfStatement(await readFileAsBase64(file), file.name, file.type || 'application/pdf')
        : await apiService.parseStatement(await readFileAsText(file), file.name, file.type || 'text/csv');
      return buildCustomDataFromParsedStatement(result, file.name.replace(/\.[^.]+$/, ''), 'Uploaded Statement');
    });
    setLastRetryAction(() => () => analyseUploadedFile(file));
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      analyseUploadedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      analyseUploadedFile(e.target.files[0]);
    }
  };

  const handleRunRealParserOnSample = () => {
    const run = () =>
      startAnalysis('sample-transaction-export.csv (real parser)', () =>
        buildCustomDataFromRawText(sampleStatementRaw, 'Sunrise Tea Stall (Sample)', 'Demo Statement Parse')
      );
    setLastRetryAction(() => run);
    run();
  };

  const handleRunSyntheticMerchant = (m: (typeof SYNTHETIC_DEMO_MERCHANTS)[number]) => {
    const run = () =>
      startAnalysis(`${m.fileName} (real parser)`, () =>
        buildCustomDataFromRawText(m.rawCsv, m.shopName, m.merchantName)
      );
    setLastRetryAction(() => run);
    run();
  };

  const handleDemoClick = (persona: MerchantPersona) => {
    onSelectPersona(persona);
    startAnalysis(`${persona.shopName.replace(/\s+/g, '_')}_UPI_Statement_6M.pdf`);
  };

  const handleCustomSubmit = () => {
    const customPersona: MerchantPersona = {
      ...selectedPersona,
      id: `custom-${Date.now()}`,
      name: customMerchantName,
      shopName: customShopName,
      avgMonthlyIncome: customIncome,
      avgMonthlyExpenses: customExpenses,
      dailyTxnCount: customDailyScans,
      eligibleAmount: Math.round((customIncome * 1.8) / 10000) * 10000,
    };

    onSelectPersona(customPersona);
    startAnalysis(`${customShopName.replace(/\s+/g, '_')}_Custom_Statement.csv`);
  };

  return (
    <div className="relative z-10 mx-auto max-w-5xl space-y-4 px-4 pb-28 pt-2 md:px-6 sm:space-y-5">
      {/* Screen Heading Glass Card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`p-6 sm:p-7 relative overflow-hidden transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/10 text-white/80 dark:text-white/80 text-slate-700 border border-white/15 w-fit">
            <QrCode className="w-3.5 h-3.5" />
            <span>Statement Ingestion & Underwriting</span>
          </div>

          <button
            onClick={() => setShowCustomConfig(!showCustomConfig)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
              showCustomConfig
                ? 'bg-[#4C8BFF] text-white border-[#4C8BFF]'
                : darkMode
                ? 'bg-white/10 text-white/80 border-white/15'
                : 'bg-white text-slate-700 border-black/10 shadow-sm'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span>{showCustomConfig ? 'Dropzone Mode' : 'Custom Builder'}</span>
          </button>
        </div>

        <h1 className="text-[24px] sm:text-[28px] font-bold text-white dark:text-white text-slate-900 leading-tight">
          Upload UPI Statement
        </h1>
        <p className="text-[12px] sm:text-[13px] text-white/60 dark:text-white/60 text-slate-500 mt-1">
          Export statement from Google Pay, PhonePe, Paytm, BHIM, or any bank account for instant evaluation.
        </p>

        {/* Custom Builder or Dropzone */}
        {!isProcessing ? (
          <div className="mt-5 space-y-5">
            {showCustomConfig ? (
              <div className={`p-4 sm:p-5 rounded-[22px] border space-y-3.5 ${
                darkMode ? 'bg-white/5 border-white/15' : 'bg-white/70 border-black/10'
              }`}>
                <div className="text-[13px] font-bold text-white dark:text-white text-slate-900 flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#4C8BFF]" />
                  <span>Custom Shop Cashflow Parameters</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                  <div>
                    <label className="text-white/60 dark:text-white/60 text-slate-500 block mb-1">
                      Shop / Business Name
                    </label>
                    <input
                      type="text"
                      value={customShopName}
                      onChange={(e) => setCustomShopName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-[16px] border text-[12px] focus:outline-none ${
                        darkMode ? 'bg-white/5 border-white/15 text-white' : 'bg-white border-black/15 text-slate-900'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-white/60 dark:text-white/60 text-slate-500 block mb-1">
                      Merchant Name
                    </label>
                    <input
                      type="text"
                      value={customMerchantName}
                      onChange={(e) => setCustomMerchantName(e.target.value)}
                      className={`w-full px-3 py-2 rounded-[16px] border text-[12px] focus:outline-none ${
                        darkMode ? 'bg-white/5 border-white/15 text-white' : 'bg-white border-black/15 text-slate-900'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-white/60 dark:text-white/60 text-slate-500 block mb-1">
                      Avg Monthly Income: ₹{customIncome.toLocaleString('en-IN')}
                    </label>
                    <input
                      type="range"
                      min={30000}
                      max={400000}
                      step={5000}
                      value={customIncome}
                      onChange={(e) => setCustomIncome(Number(e.target.value))}
                      className="w-full accent-[#4C8BFF]"
                    />
                  </div>

                  <div>
                    <label className="text-white/60 dark:text-white/60 text-slate-500 block mb-1">
                      Avg Monthly Expenses: ₹{customExpenses.toLocaleString('en-IN')}
                    </label>
                    <input
                      type="range"
                      min={15000}
                      max={300000}
                      step={5000}
                      value={customExpenses}
                      onChange={(e) => setCustomExpenses(Number(e.target.value))}
                      className="w-full accent-[#F2A72E]"
                    />
                  </div>
                </div>

                <button
                  onClick={handleCustomSubmit}
                  className="w-full py-2.5 rounded-full bg-[#4C8BFF] text-white font-bold text-[13px] primary-cta-glow flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  <Zap className="w-4 h-4" />
                  <span>Run Underwriting on Custom Profile</span>
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-[22px] p-6 sm:p-8 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-[#4C8BFF] bg-[#4C8BFF]/10'
                    : darkMode
                    ? 'border-white/20 hover:border-white/40 bg-white/5'
                    : 'border-black/15 hover:border-black/30 bg-black/5'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileInputChange}
                  accept=".pdf,.csv,.txt"
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-2 bg-[#4C8BFF]/20 text-[#4C8BFF]">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className="text-[14px] sm:text-[15px] font-bold text-white dark:text-white text-slate-900">
                  Tap to upload or drag & drop statement
                </div>
                <p className="text-[11px] text-white/50 dark:text-white/50 text-slate-500 mt-1">
                  Supports PDF passbooks, UPI CSVs, or merchant QR exports
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] bg-white/10 text-white/80 dark:text-white/80 text-slate-700 mt-3 border border-white/15">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#23D18B]" />
                  <span>Parsed in memory &bull; Max 10 MB (CSV, TXT, or PDF)</span>
                </div>
                <p className="text-[10px] text-white/40 dark:text-white/40 text-slate-400 mt-2">
                  PDF text statements and CSV/TXT exports are parsed securely. Scanned or password-protected PDFs need a CSV export.
                </p>
              </div>
            )}

            {parseError && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-600 dark:text-red-300">
                <span>{parseError}</span>
                {lastRetryAction && (
                  <button
                    type="button"
                    onClick={() => lastRetryAction()}
                    className="min-h-[44px] rounded-full border border-red-400/40 px-4 py-1.5 text-[11px] font-bold hover:bg-red-500/15 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* Real parser on bundled sample statement — genuinely runs the
                same /api/parse-statement pipeline as a real upload */}
            <button
              onClick={handleRunRealParserOnSample}
              className={`w-full min-h-[44px] p-3 rounded-[20px] text-left border flex items-center gap-2.5 cursor-pointer transition-all ${
                darkMode ? 'glass-chip hover:bg-white/12 text-white/80' : 'glass-chip-light hover:bg-white/90 text-slate-700'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#23D18B] shrink-0" />
              <div className="flex-1">
                <div className="text-[12px] font-bold">Run Real Parser on Sample 6-Month Export</div>
                <div className="text-[10px] opacity-70">2,900+ real CSV rows &middot; genuinely parsed, not a canned persona</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            {/* 3 Synthetic Demo Merchants (messy Hinglish CSV exports) */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-bold text-white/80 dark:text-white/80 text-slate-700">
                  Synthetic Demo Merchants (Sample Statements)
                </span>
                <span className="text-[10px] font-semibold text-[#23D18B]">Messy Hinglish CSV</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {SYNTHETIC_DEMO_MERCHANTS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleRunSyntheticMerchant(m)}
                    className={`min-h-[44px] p-3 rounded-[18px] text-left border transition-all cursor-pointer ${
                      darkMode ? 'glass-chip hover:bg-white/12 text-white/85' : 'glass-chip-light hover:bg-white/90 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-lg">{m.icon}</span>
                      <span className="text-[10px] font-semibold text-[#4C8BFF]">{m.category}</span>
                    </div>
                    <div className="mt-1 text-[12px] font-bold truncate">{m.shopName}</div>
                    <div className="text-[10px] opacity-70 truncate">{m.subtitle}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Demo Personas */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[12px] font-bold text-white/80 dark:text-white/80 text-slate-700 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#4C8BFF]" />
                  <span>Try Sample Merchant Profiles (1-Click)</span>
                </span>
                <span className="text-[10px] font-semibold text-[#23D18B]">Instant Analysis</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MERCHANT_PERSONAS.map((persona) => {
                  const isSelected = selectedPersona.id === persona.id;
                  return (
                    <motion.button
                      key={persona.id}
                      id={`demo-persona-${persona.id}`}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleDemoClick(persona)}
                      className={`p-3 rounded-[20px] text-left transition-all border cursor-pointer ${
                        isSelected
                          ? 'bg-[#4C8BFF] text-white border-[#4C8BFF] shadow-[0_4px_20px_rgba(76,139,255,0.4)]'
                          : darkMode
                          ? 'glass-chip hover:bg-white/12 text-white/80'
                          : 'glass-chip-light hover:bg-white/90 text-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-2xl">{persona.avatar}</span>
                        <div className="flex-1">
                          <div className="text-[12px] font-bold truncate">
                            {persona.shopName}
                          </div>
                          <div className="text-[10px] opacity-70">
                            {persona.name} &bull; {persona.city}
                          </div>
                          <div className="text-[10px] font-semibold mt-1 text-[#23D18B]">
                            ₹{persona.avgMonthlyIncome.toLocaleString('en-IN')}/mo &bull; {persona.dailyTxnCount} scans/day
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 opacity-60 mt-1" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Processing State */
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto bg-[#4C8BFF]/20 text-[#4C8BFF]">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>

            <div>
              <h3 className="text-[17px] font-bold text-white dark:text-white text-slate-900">
                Analyzing Cashflow Stream...
              </h3>
              <p className="text-[11px] text-white/50 dark:text-white/50 text-slate-500 mt-0.5">
                {uploadedFileName || 'UPI_Statement_6M.pdf'}
              </p>
            </div>

            {/* Progress Bar */}
            <div className="w-full max-w-sm mx-auto">
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ ease: 'easeOut', duration: 0.3 }}
                  className="h-full rounded-full bg-gradient-to-r from-[#4C8BFF] to-[#23D18B]"
                />
              </div>
              <div className="flex justify-between text-[10px] text-white/60 dark:text-white/60 text-slate-500 mt-1">
                <span>{processingSteps[processingStage]?.title}</span>
                <span className="font-bold text-white dark:text-white text-slate-900">{progressPercent}%</span>
              </div>
            </div>

            {/* Stepped Checkpoints */}
            <div className="max-w-sm mx-auto text-left space-y-2 rounded-[20px] p-3.5 bg-white/5 border border-white/10">
              {processingSteps.map((step, idx) => {
                const isDone = processingStage > idx;
                const isCurrent = processingStage === idx;

                return (
                  <div key={idx} className="flex items-start gap-2 text-[11px]">
                    <div className="mt-0.5">
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#23D18B] shrink-0" />
                      ) : isCurrent ? (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-[#4C8BFF] border-t-transparent animate-spin shrink-0" />
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0" />
                      )}
                    </div>
                    <div>
                      <div
                        className={`font-semibold ${
                          isDone
                            ? 'text-white/90'
                            : isCurrent
                            ? 'text-[#4C8BFF] font-bold'
                            : 'text-white/40'
                        }`}
                      >
                        {step.title}
                      </div>
                      <div className="text-[10px] text-white/50">{step.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
