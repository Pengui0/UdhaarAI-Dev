import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Loader2, Check } from 'lucide-react';
import { AuthMerchant } from '../types';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  merchant: AuthMerchant;
  onSave: (updates: Partial<Omit<AuthMerchant, 'id' | 'email'>>) => Promise<{ success: boolean; error?: string }>;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  darkMode,
  merchant,
  onSave,
}) => {
  const [form, setForm] = useState({
    name: merchant.name,
    shopName: merchant.shopName,
    category: merchant.category,
    city: merchant.city,
    state: merchant.state,
    vpa: merchant.vpa,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  const field = (key: keyof typeof form, label: string) => (
    <div>
      <label className={`mb-1 block text-[10px] font-bold uppercase tracking-[0.2em] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
        {label}
      </label>
      <input
        type="text"
        value={form[key]}
        onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
        className={`w-full rounded-xl border px-3 py-2 text-sm outline-none transition-colors focus:ring-2 focus:ring-[#2563EB]/30 ${
          darkMode
            ? 'border-white/10 bg-slate-800 text-white placeholder:text-slate-500'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      />
    </div>
  );

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const result = await onSave(form);
    setSaving(false);
    if (!result.success) {
      setError(result.error || 'Could not save changes. Please try again.');
      return;
    }
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 900);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/50"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.2 }}
          className={`relative z-10 w-full max-w-md rounded-3xl border p-6 shadow-2xl ${
            darkMode ? 'border-white/10 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-bold">Edit profile</h2>
            <button
              type="button"
              onClick={onClose}
              className={`rounded-full p-1.5 transition-colors ${darkMode ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-4">
            {field('name', 'Your name')}
            {field('shopName', 'Shop name')}
            {field('category', 'Category')}
            {field('city', 'City')}
            {field('state', 'State')}
            {field('vpa', 'UPI VPA')}
          </div>

          {error && (
            <p className="mt-4 text-sm font-medium text-red-500">{error}</p>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Saving…
              </>
            ) : saved ? (
              <>
                <Check className="h-4 w-4" /> Saved
              </>
            ) : (
              'Save changes'
            )}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};