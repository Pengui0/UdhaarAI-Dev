import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Database,
  Layers,
  Webhook,
  X,
  Copy,
  Check,
  Terminal,
  ShieldCheck,
} from 'lucide-react';
import { BACKEND_ARCHITECTURE_SPEC } from '../data/mockData';

interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
}

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({
  isOpen,
  onClose,
  darkMode,
}) => {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'endpoints' | 'schema' | 'flow'>('pipeline');
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (text: string, sectionId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionId);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/50"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          className={`relative z-10 w-full max-w-3xl max-h-[85vh] rounded-[26px] overflow-hidden flex flex-col shadow-2xl transition-all ${
            darkMode ? 'glass-card' : 'glass-card-light'
          }`}
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-white/10 dark:border-white/10 border-black/5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[#4C8BFF]/20 text-[#4C8BFF] flex items-center justify-center font-bold text-xs">
                SYS
              </div>
              <div>
                <h2 className="text-[15px] sm:text-[16px] font-bold text-white dark:text-white text-slate-900 flex items-center gap-2">
                  <span>Backend System Architecture</span>
                </h2>
                <p className="text-[11px] text-white/60 dark:text-white/60 text-slate-500">
                  Micro-credit cashflow underwriting pipeline
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 border border-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2 border-b border-white/10 dark:border-white/10 border-black/5 text-xs overflow-x-auto">
            {[
              { id: 'pipeline', label: '1. AWS Architecture', icon: Layers },
              { id: 'endpoints', label: '2. Backend Services', icon: Terminal },
              { id: 'schema', label: '3. Persistence Stores', icon: Database },
              { id: 'flow', label: '4. Auto-Skim Flow', icon: Webhook },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap border cursor-pointer ${
                    isActive
                      ? 'bg-[#4C8BFF] text-white border-[#4C8BFF] shadow-[0_2px_10px_rgba(76,139,255,0.3)]'
                      : darkMode
                      ? 'glass-chip hover:bg-white/10 text-white/70'
                      : 'glass-chip-light hover:bg-white/90 text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Content Body */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 text-[12px] sm:text-[13px]">
            {activeTab === 'pipeline' && (
              <div className="space-y-3">
                <div className={`p-4 rounded-[22px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                  <h3 className="font-bold text-[14px] text-white dark:text-white text-slate-900 mb-1">
                    Live AWS &amp; Runtime Architecture
                  </h3>
                  <p className="text-[12px] text-white/70 dark:text-white/70 text-slate-600 leading-relaxed">
                    Browser → Amazon CloudFront (HTTPS) → Amazon EC2 (nginx + Node.js/Express) → Amazon Bedrock / Google Gemini + Amazon Polly + CloudWatch Logs, backed by In-Memory, Supabase, or Amazon DynamoDB persistence.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                    <div className="font-bold text-[#4C8BFF] mb-0.5">1. Edge &amp; Compute</div>
                    <p className="text-[11px] text-white/70 dark:text-white/70 text-slate-600">
                      CloudFront terminates HTTPS and forwards /api/* (CachingDisabled) to nginx &amp; Node 20 on EC2.
                    </p>
                  </div>

                  <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                    <div className="font-bold text-[#23D18B] mb-0.5">2. Bedrock / Gemini / Rules</div>
                    <p className="text-[11px] text-white/70 dark:text-white/70 text-slate-600">
                      PII-redacted memo parsing and vernacular explanation with Zod validation and deterministic fallback.
                    </p>
                  </div>

                  <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                    <div className="font-bold text-[#F2A72E] mb-0.5">3. Amazon Polly + Browser TTS</div>
                    <p className="text-[11px] text-white/70 dark:text-white/70 text-slate-600">
                      Neural Kajal (en-IN / hi-IN) cached in memory; Tamil, Bengali &amp; Marathi fall back to browser speech.
                    </p>
                  </div>

                  <div className={`p-3 rounded-[20px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                    <div className="font-bold text-white dark:text-white text-slate-900 mb-0.5">4. CloudWatch &amp; Storage</div>
                    <p className="text-[11px] text-white/70 dark:text-white/70 text-slate-600">
                      pino JSON logs ship from journald to CloudWatch; persistence switches between In-Memory, Supabase, or DynamoDB.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'endpoints' && (
              <div className="space-y-2.5">
                {BACKEND_ARCHITECTURE_SPEC.services.map((svc) => (
                  <div
                    key={svc.id}
                    className={`p-3.5 rounded-[22px] space-y-1.5 ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="font-bold text-[13px] text-white dark:text-white text-slate-900">
                        {svc.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-full bg-[#4C8BFF]/20 text-[#4C8BFF] font-semibold border border-[#4C8BFF]/30">
                          {svc.endpoint}
                        </span>
                        <span className="text-white/50 dark:text-white/50 text-slate-400">({svc.tech})</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-white/60 dark:text-white/60 text-slate-500">{svc.description}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'schema' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-white/70 dark:text-white/70 text-slate-600">
                    PostgreSQL 16 Relational Schema DDL
                  </span>
                  <button
                    onClick={() => handleCopy(BACKEND_ARCHITECTURE_SPEC.dbSchemaPostgres, 'sql')}
                    className="px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white/90 border border-white/20 cursor-pointer"
                  >
                    {copiedSection === 'sql' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#23D18B]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy SQL</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="p-3.5 rounded-[22px] bg-black/40 border border-white/15 overflow-x-auto">
                  <pre className="text-[10px] font-mono whitespace-pre leading-relaxed text-slate-300">
                    {BACKEND_ARCHITECTURE_SPEC.dbSchemaPostgres}
                  </pre>
                </div>
              </div>
            )}

            {activeTab === 'flow' && (
              <div className="space-y-3">
                <div className={`p-4 rounded-[22px] ${darkMode ? 'glass-chip' : 'glass-chip-light'}`}>
                  <h3 className="font-bold text-[13px] text-white dark:text-white text-slate-900 mb-1">
                    Auto-Skim Webhook Specification (POST /repayment/skim)
                  </h3>
                  <div className="p-3 rounded-[18px] bg-black/40 border border-white/15 text-[10px] font-mono text-slate-300">
{`1. Look up active loan in configured DATA_STORE (memory | supabase | dynamodb)
2. Calculate skim_amount = incoming_amount * (skim_percent / 100)
3. Reduce loan.outstanding_balance and persist skim_event
4. Return split breakdown & updated loan balance to dashboard`}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-white/10 dark:border-white/10 border-black/5 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-white/70 dark:text-white/70 text-slate-600">
              <ShieldCheck className="w-4 h-4 text-[#23D18B]" />
              <span>Full-Stack Architecture Spec</span>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-full font-semibold text-[12px] bg-white text-black hover:bg-slate-200 cursor-pointer"
            >
              Close Inspector
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
