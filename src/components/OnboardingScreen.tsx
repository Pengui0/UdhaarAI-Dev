import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  QrCode,
  ShieldCheck,
  Percent,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Zap,
  Sparkles,
} from 'lucide-react';
import { LanguageCode } from '../types';
import { SUPPORTED_LANGUAGES } from '../data/mockData';

interface OnboardingScreenProps {
  darkMode: boolean;
  selectedLanguage: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  onContinue: () => void;
  onQuickDemo: (personaId: string) => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  darkMode,
  selectedLanguage,
  onSelectLanguage,
  onContinue,
  onQuickDemo,
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);

  const slides = [
    {
      id: 'slide-1',
      badge: 'Cashflow Underwriting',
      title: 'Your UPI transaction stream is your credit score.',
      subtitle: 'No CIBIL score? No tax filings? No collateral needed.',
      description:
        'Tea stalls, tailors, automobile workshops and kirana stores process hundreds of QR payments daily. UdhaarAI analyzes genuine transactional footfall and cash balance volatility to unlock institutional credit limits.',
      graphic: (
        <div className="relative w-full h-36 flex items-center justify-center">
          <div className="flex items-center gap-3">
            <div className={`w-16 h-16 rounded-[20px] p-2 flex flex-col items-center justify-center ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
              <QrCode className="w-7 h-7 text-[#4C8BFF]" />
              <span className="text-[9px] font-semibold text-white/70 dark:text-white/70 text-slate-600 mt-1 uppercase">UPI Inflow</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#23D18B]/20 text-[#23D18B] border border-[#23D18B]/30">
                100% Digital
              </span>
              <ArrowRight className="w-4 h-4 text-white/50" />
            </div>
            <div className={`p-3 rounded-[22px] text-center ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
              <span className="text-[10px] text-white/60 dark:text-white/60 text-slate-500 block">Credit Limit</span>
              <span className="text-[20px] font-bold text-white dark:text-white text-slate-900 leading-tight">₹1,50,000</span>
              <span className="text-[10px] font-semibold text-[#23D18B] block mt-0.5">Instant Disbursal</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'slide-2',
      badge: 'Zero Bureaucracy',
      title: 'Zero paperwork. 3-minute cashflow intelligence.',
      subtitle: 'Fast, secure, and transparent.',
      description:
        'Upload your UPI statement export or Google Pay / PhonePe statement. Our algorithms classify retail footfall, detect circular transfers, and compute maximum safe borrowing capacity.',
      graphic: (
        <div className="relative w-full h-36 flex items-center justify-center">
          <div className="grid grid-cols-2 gap-2 w-full max-w-xs">
            <div className={`p-2.5 rounded-[18px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
              <div className="text-[10px] text-white/60 dark:text-white/60 text-slate-500">Daily QR Scans</div>
              <div className="text-[13px] font-bold text-white dark:text-white text-slate-900">68 scans/day</div>
              <div className="text-[10px] text-[#23D18B] font-semibold">High Velocity</div>
            </div>
            <div className={`p-2.5 rounded-[18px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
              <div className="text-[10px] text-white/60 dark:text-white/60 text-slate-500">Volatility Index</div>
              <div className="text-[13px] font-bold text-[#23D18B]">12.4% (Low)</div>
              <div className="text-[10px] text-white/50">Steady Inflow</div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'slide-3',
      badge: 'Smart Auto-Skim',
      title: 'Repay automatically with 6% micro-skims per QR scan.',
      subtitle: 'Zero fixed monthly EMIs. Zero bounce fees.',
      description:
        'Instead of stressful monthly EMI lump-sums, a 6% micro-deduction is made from incoming customer QR payments. High sales day? Repay faster. Rainy or slow day? Deduction shrinks proportionately.',
      graphic: (
        <div className="relative w-full h-36 flex items-center justify-center">
          <div className={`w-full max-w-xs p-3.5 rounded-[20px] space-y-2 ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-white/70 dark:text-white/70 text-slate-600">Customer Scans QR</span>
              <span className="font-bold text-white dark:text-white text-slate-900">₹500.00</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden flex">
              <div className="bg-[#4C8BFF] h-full w-[94%]" />
              <div className="bg-[#23D18B] h-full w-[6%]" />
            </div>
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-white/60">₹470 to your bank</span>
              <span className="text-[#23D18B] font-bold">₹30 loan skim</span>
            </div>
          </div>
        </div>
      ),
    },
  ];

  const handleNext = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    } else {
      onContinue();
    }
  };

  const handlePrev = () => {
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  return (
    <div className="relative z-10 max-w-xl md:max-w-2xl lg:max-w-4xl mx-auto px-4 md:px-6 pt-2 pb-28 space-y-4 sm:space-y-5">
      {/* Top Banner Tag */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-center"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-semibold bg-white/10 text-white/80 dark:text-white/80 text-slate-700 border border-white/15">
          <span className="w-2 h-2 rounded-full bg-[#23D18B] animate-pulse" />
          <span>Cashflow Underwriting for Bharat's 63M+ Enterprises</span>
        </div>
      </motion.div>

      {/* Main Glass Carousel Card */}
      <motion.div
        id="onboarding-main-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`p-6 sm:p-7 relative overflow-hidden transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={slides[currentSlide].id}
            initial={{ opacity: 0, x: 15 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -15 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col items-center text-center"
          >
            {/* Slide Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-[#4C8BFF]/20 text-[#4C8BFF] border border-[#4C8BFF]/30 mb-2">
              {slides[currentSlide].badge}
            </div>

            {/* Slide Graphic */}
            <div className="w-full my-1">{slides[currentSlide].graphic}</div>

            {/* Slide Headline */}
            <h2 className="text-[20px] sm:text-[22px] font-bold text-white dark:text-white text-slate-900 leading-tight mb-1.5">
              {slides[currentSlide].title}
            </h2>

            {/* Slide Description */}
            <p className="text-[12px] sm:text-[13px] text-white/60 dark:text-white/60 text-slate-500 leading-relaxed max-w-md mb-4">
              {slides[currentSlide].description}
            </p>
          </motion.div>
        </AnimatePresence>

        {/* Carousel Dots & Navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-white/10 dark:border-white/10 border-black/5">
          <div className="flex items-center gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                id={`carousel-dot-${idx}`}
                onClick={() => setCurrentSlide(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentSlide === idx
                    ? 'w-6 bg-[#4C8BFF]'
                    : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
                aria-label={`Slide ${idx + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentSlide > 0 && (
              <button
                id="onboarding-prev-btn"
                onClick={handlePrev}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/80 border border-white/15 cursor-pointer"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <button
              id="onboarding-next-btn"
              onClick={handleNext}
              className="px-5 py-2.5 rounded-full text-white font-bold text-[13px] flex items-center gap-1.5 primary-cta-glow cursor-pointer"
            >
              <span>{currentSlide === slides.length - 1 ? 'Start Assessment' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.div>

      {/* Language Selection Grid */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.35 }}
        className={`p-4 sm:p-5 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="text-center mb-2.5 text-[11px] font-semibold text-white/70 dark:text-white/70 text-slate-600">
          Select Language / अपनी भाषा चुनें
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <button
                key={lang.code}
                id={`onboarding-lang-${lang.code}`}
                onClick={() => onSelectLanguage(lang.code)}
                className={`p-2 rounded-[18px] text-center border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#4C8BFF] text-white border-[#4C8BFF] shadow-[0_4px_15px_rgba(76,139,255,0.4)]'
                    : darkMode
                    ? 'glass-chip hover:bg-white/12 text-white/80'
                    : 'glass-chip-light hover:bg-white/90 text-slate-700'
                }`}
              >
                <div className="text-[12px] font-bold">{lang.nativeName}</div>
                <div className="text-[9px] opacity-70 mt-0.5">{lang.name}</div>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Instant Demo Quick-Select Personas */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className={`p-4 sm:p-5 transition-all ${
          darkMode ? 'glass-card' : 'glass-card-light'
        }`}
      >
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[12px] font-bold text-white/80 dark:text-white/80 text-slate-700">
            Pre-Analyzed Merchant Profiles (1-Click)
          </span>
          <span className="text-[10px] font-semibold text-[#23D18B]">Live Sandbox</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: 'ramesh-tea', name: 'Ramesh Patel', tag: 'Tea Stall', earn: '₹85k/mo', icon: '☕' },
            { id: 'priya-tailor', name: 'Priya Sundaram', tag: 'Boutique', earn: '₹1.4L/mo', icon: '🧵' },
            { id: 'balaji-tyre', name: 'Balaji S.', tag: 'Tyre Shop', earn: '₹98k/mo', icon: '🛞' },
            { id: 'ananya-kirana', name: 'Ananya Gupta', tag: 'Grocery', earn: '₹2.1L/mo', icon: '🛒' },
          ].map((item) => (
            <motion.button
              key={item.id}
              id={`quick-demo-${item.id}`}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onQuickDemo(item.id)}
              className={`p-2.5 rounded-[18px] text-left transition-all border cursor-pointer ${
                darkMode
                  ? 'glass-chip hover:bg-white/12 text-white/80'
                  : 'glass-chip-light hover:bg-white/90 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base">{item.icon}</span>
                <span className="text-[10px] font-bold text-[#23D18B]">{item.earn}</span>
              </div>
              <div className="text-[11px] font-bold mt-1 truncate text-white dark:text-white text-slate-900">
                {item.name}
              </div>
              <div className="text-[9px] text-white/50 dark:text-white/50 text-slate-500 truncate">{item.tag}</div>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
