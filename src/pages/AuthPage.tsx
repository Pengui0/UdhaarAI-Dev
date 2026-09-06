import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, Store, Mail, Lock, User, MapPin, Tag, QrCode } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { BackgroundMesh } from '../components/BackgroundMesh';

const inputClass =
  'w-full pl-11 pr-4 py-3 rounded-2xl border text-[14px] bg-white placeholder:text-slate-400 text-slate-900 outline-none transition-all focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]';
const inputBorder = { borderColor: 'var(--color-border)' };

function FieldIcon({ icon: Icon }: { icon: any }) {
  return <Icon className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />;
}

export function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const { signIn, signUp } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [vpa, setVpa] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    const res = isSignUp
      ? await signUp({ email, password, name, shopName, category, city, state, vpa })
      : await signIn(email, password);
    setLoading(false);
    if (!res.success) setAuthError(res.error || 'Something went wrong. Please try again.');
  };

  return (
    <div className="min-h-screen w-full relative flex items-center justify-center p-4 sm:p-6 overflow-hidden font-sans">
      <BackgroundMesh darkMode={false} />

      <div className="relative z-10 w-full max-w-md my-8">
        {/* Brand mark */}
        <div className="flex flex-col items-center justify-center mb-6 text-center">
          <div className="flex items-center gap-2.5 p-1.5 pl-2 pr-4 rounded-full bg-white border shadow-sm mb-4" style={inputBorder}>
            <div className="w-8 h-8 rounded-xl bg-[#2563EB] flex items-center justify-center text-white font-bold text-sm">
              U
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900">
              Udhaar<span className="text-[#2563EB]">AI</span>
            </span>
          </div>
          <h1 className="text-[22px] sm:text-[24px] font-bold text-slate-900 tracking-tight">
            {isSignUp ? 'Create your merchant account' : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-[13px] text-slate-500 max-w-xs">
            {isSignUp
              ? 'Set up your shop profile to get instant, explainable micro-credit.'
              : 'Sign in to view your cashflow report and credit offer.'}
          </p>
        </div>

        {/* Pill toggle */}
        <div className="flex items-center justify-center mb-5">
          <div className="p-1 rounded-2xl bg-[#EEF2FA] flex items-center gap-1">
            <button
              type="button"
              onClick={() => { setIsSignUp(false); setAuthError(null); }}
              className={`px-6 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                !isSignUp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsSignUp(true); setAuthError(null); }}
              className={`px-6 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                isSignUp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Card */}
        <form onSubmit={handleSubmit} className="glass-card p-6 sm:p-7 space-y-3.5">
          <AnimatePresence mode="wait" initial={false}>
            {isSignUp && (
              <motion.div
                key="signup-fields"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-3.5 overflow-hidden"
              >
                <div className="relative">
                  <FieldIcon icon={User} />
                  <input className={inputClass} style={inputBorder} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="relative">
                  <FieldIcon icon={Store} />
                  <input className={inputClass} style={inputBorder} placeholder="Shop name" value={shopName} onChange={(e) => setShopName(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <FieldIcon icon={Tag} />
                    <input className={inputClass} style={inputBorder} placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} required />
                  </div>
                  <div className="relative">
                    <FieldIcon icon={MapPin} />
                    <input className={inputClass} style={inputBorder} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <FieldIcon icon={MapPin} />
                    <input className={inputClass} style={inputBorder} placeholder="State" value={state} onChange={(e) => setState(e.target.value)} required />
                  </div>
                  <div className="relative">
                    <FieldIcon icon={QrCode} />
                    <input className={inputClass} style={inputBorder} placeholder="UPI VPA" value={vpa} onChange={(e) => setVpa(e.target.value)} required />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="relative">
            <FieldIcon icon={Mail} />
            <input className={inputClass} style={inputBorder} type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="relative">
            <FieldIcon icon={Lock} />
            <input className={inputClass} style={inputBorder} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          </div>

          {authError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-100 text-[12px] text-red-600 font-medium">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full text-white font-bold text-[14px] tracking-wide primary-cta-glow cursor-pointer transition-transform hover:scale-[1.01] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Secured by Supabase Auth · Your data stays private to your account</span>
          </div>
        </form>
      </div>
    </div>
  );
}