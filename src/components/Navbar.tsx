import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Globe,
  Sun,
  Moon,
  Check,
  ChevronDown,
  Terminal,
  User,
  LogOut,
} from 'lucide-react';
import { LanguageCode, AppScreen } from '../types';
import { SUPPORTED_LANGUAGES } from '../data/mockData';
import udhaaraiLogoIcon from '../assets/udhaarai-logo-icon.png';

interface NavbarProps {
  currentScreen: AppScreen;
  hasAnalysis: boolean;
  hasActiveLoan: boolean;
  onNavigate: (screen: AppScreen) => void;
  selectedLanguage: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenArchitecture: () => void;
  onSignOut: () => Promise<void>;
  onOpenEditProfile?: () => void;
  onSwitchToSimple?: () => void;
  merchant?: {
    name: string;
    shopName: string;
    email: string;
    category: string;
    city: string;
    state: string;
    vpa: string;
    avatar?: string;
  } | null;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentScreen,
  hasAnalysis,
  hasActiveLoan,
  onNavigate,
  selectedLanguage,
  onSelectLanguage,
  darkMode,
  onToggleDarkMode,
  onOpenArchitecture,
  onSignOut,
  onOpenEditProfile,
  onSwitchToSimple,
  merchant,
}) => {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const screens: { id: AppScreen; label: string; isAvailable: boolean }[] = [
    { id: 'upload', label: 'Upload', isAvailable: true },
    { id: 'cashflow', label: 'Cashflow', isAvailable: hasAnalysis },
    { id: 'loan-offer', label: 'Offer', isAvailable: hasAnalysis },
    { id: 'repayment', label: 'Auto-Skim', isAvailable: hasActiveLoan },
  ];

  const currentLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === selectedLanguage) || SUPPORTED_LANGUAGES[0];

  return (
    <header className={`sticky top-0 z-40 border-b backdrop-blur-xl ${darkMode ? 'border-slate-700/80 bg-slate-950/80' : 'border-slate-200 bg-white/85'}`}>
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => onNavigate('upload')}
            className="flex shrink-0 items-center gap-2 rounded-full focus:outline-none"
          >
            <img
              src={udhaaraiLogoIcon}
              alt="UdhaarAI"
              className="h-8 w-8 shrink-0 object-contain"
            />
            <span className={`text-[17px] font-black tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              UdhaarAI
            </span>
          </motion.button>

          <div className={`hidden items-center gap-1 rounded-full border p-1 md:flex ${darkMode ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-100/80'}`}>
            {screens.map((s) => {
              const isActive = currentScreen === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => onNavigate(s.id)}
                  disabled={!s.isAvailable}
                  title={!s.isAvailable ? s.id === 'repayment' ? 'Available after loan disbursal' : 'Upload and analyse a statement first' : undefined}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all disabled:cursor-not-allowed ${
                    isActive
                      ? darkMode
                        ? 'bg-white/15 text-white shadow-sm ring-1 ring-white/20 backdrop-blur-sm'
                        : 'bg-white/65 text-slate-900 shadow-sm ring-1 ring-slate-300/70 backdrop-blur-sm'
                      : darkMode
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                  } ${!s.isAvailable ? 'opacity-40 hover:text-inherit' : ''}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onSwitchToSimple && (
            <button
              type="button"
              onClick={onSwitchToSimple}
              className={`rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                darkMode
                  ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Simple view
            </button>
          )}
          <div className="relative">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold ${
                darkMode
                  ? 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{currentLangObj.nativeName}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </motion.button>

            <AnimatePresence>
              {langMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  className={`absolute right-0 mt-2 w-44 overflow-hidden rounded-2xl border shadow-2xl ${
                    darkMode ? 'border-white/10 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Language</div>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => {
                        onSelectLanguage(lang.code);
                        setLangMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-[12px] ${
                        selectedLanguage === lang.code
                          ? 'bg-blue-600 text-white'
                          : darkMode
                            ? 'hover:bg-white/5 text-slate-200'
                            : 'hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{lang.nativeName}</span>
                        <span className="text-[10px] opacity-70">({lang.name})</span>
                      </div>
                      {selectedLanguage === lang.code && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={onOpenArchitecture}
            className={`rounded-full border p-2 ${
              darkMode ? 'border-white/10 bg-white/5 text-white hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Inspect API Architecture"
          >
            <Terminal className="h-4 w-4" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={onToggleDarkMode}
            className={`rounded-full border p-2 ${
              darkMode ? 'border-white/10 bg-white/5 text-white hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title="Toggle theme"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </motion.button>

          {merchant && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className={`flex max-w-[200px] items-center gap-2 rounded-full border px-2 py-1.5 transition-all ${
                  darkMode ? 'border-white/10 bg-white/5 text-white hover:bg-white/10' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-[12px] font-bold text-white shadow-sm">
                  {merchant.avatar || merchant.name?.charAt(0)?.toUpperCase() || <User className="h-3.5 w-3.5" />}
                </div>
                <div className="min-w-0 hidden text-left sm:block">
                  <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">Profile</div>
                  <div className="truncate text-[11px] font-semibold">{merchant.name}</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className={`absolute right-0 mt-2 w-72 rounded-2xl border p-3 shadow-2xl ${
                        darkMode ? 'border-white/10 bg-slate-900' : 'border-slate-200 bg-white'
                      }`}
                  >
                    <div className="mb-3 flex items-center gap-3 border-b border-slate-200 pb-3 dark:border-white/10">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-lg font-bold text-white">
                        {merchant.avatar || merchant.name?.charAt(0)?.toUpperCase() || <User className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-bold ${darkMode ? 'text-white' : 'text-black'}`}>{merchant.name}</p>
                        <p className={`truncate text-[11px] ${darkMode ? 'text-slate-300' : 'text-black'}`}>{merchant.shopName}</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2"><span className={`font-semibold ${darkMode ? 'text-slate-300' : 'text-black'}`}>Email</span><span className={`max-w-[170px] truncate text-right font-medium ${darkMode ? 'text-white' : 'text-black'}`}>{merchant.email}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className={`font-semibold ${darkMode ? 'text-slate-300' : 'text-black'}`}>Category</span><span className={`font-medium ${darkMode ? 'text-white' : 'text-black'}`}>{merchant.category}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className={`font-semibold ${darkMode ? 'text-slate-300' : 'text-black'}`}>Location</span><span className={`font-medium ${darkMode ? 'text-white' : 'text-black'}`}>{merchant.city}, {merchant.state}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className={`font-semibold ${darkMode ? 'text-slate-300' : 'text-black'}`}>UPI</span><span className={`max-w-[170px] truncate text-right font-medium ${darkMode ? 'text-white' : 'text-black'}`}>{merchant.vpa}</span></div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenEditProfile?.();
                      }}
                      className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                        darkMode
                          ? 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <User className="h-3.5 w-3.5" />
                      Edit profile
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        setProfileMenuOpen(false);
                        await onSignOut();
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-100 dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Log out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
