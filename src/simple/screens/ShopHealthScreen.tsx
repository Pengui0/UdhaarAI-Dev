import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  IndianRupee,
  Info,
  Scale,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { formatSimpleRupees, t } from '../i18n';
import { computeHealthTrafficLight, getCheckCopyKeys } from '../healthSignal';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { MoneyBar } from '../components/MoneyBar';
import { TrafficLight } from '../components/TrafficLight';

export interface ShopHealthScreenProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onNext: () => void;
  onBack: () => void;
}

const CHECK_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  TOO_FEW_MONTHS: Calendar,
  TOO_FEW_CREDITS: Users,
  LOW_INFLOW: IndianRupee,
  NEGATIVE_CASHFLOW: Scale,
  TOO_MANY_LOW_BALANCE_DAYS: Wallet,
  CUSTOMER_CONCENTRATION: UserCheck,
};

export const ShopHealthScreen: React.FC<ShopHealthScreenProps> = ({
  lang,
  report,
  onNext,
  onBack,
}) => {
  const signal = computeHealthTrafficLight({
    decision: report.decision,
    avgMonthlyIncome: report.avgMonthlyIncome,
    avgMonthlyExpenses: report.avgMonthlyExpenses,
    volatilityScore: report.volatilityScore,
    volatilityLabel: report.volatilityLabel,
    lowBalanceDays: report.lowBalanceDays,
    topCustomerConcentration: report.topCustomerConcentration,
    monthsCovered: report.monthsCovered,
  });

  const word = t(lang, signal.wordKey);
  const sentence = t(lang, signal.sentenceKey);
  const maxMoney = Math.max(report.avgMonthlyIncome, report.avgMonthlyExpenses, 1);

  const moneyInLabel = t(lang, 'health.moneyIn');
  const moneyOutLabel = t(lang, 'health.moneyOut');

  const checks = report.checks ?? [];
  const failedChecks = checks.filter((chk) => !chk.passed);

  const speakCard = (label: string, value: string) => {
    simpleSpeech.unlock();
    void simpleSpeech.speak(
      t(lang, 'health.cardSpoken', { label, value }),
      lang
    );
  };

  return (
    <section className="flex flex-1 flex-col gap-4 py-1">
      {/* Plain demonstration notice shown once at the top of the health screen */}
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
        <span>{t(lang, 'demo.notice')}</span>
      </div>

      <h1 className="simple-headline">{t(lang, 'health.title')}</h1>

      <TrafficLight
        status={signal.status}
        word={word}
        sentence={sentence}
        spokenLabel={`${word}. ${sentence}`}
      />

      {/* Checks from eligibility engine as tappable picture rows */}
      {checks.length > 0 && (
        <div className="space-y-2 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-4 shadow-sm">
          <h2 className="text-[20px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'health.checksTitle')}
          </h2>
          <ul className="space-y-2">
            {checks.map((chk) => {
              const Icon = CHECK_ICON[chk.code] ?? CheckCircle2;
              const copy = getCheckCopyKeys(chk.code);
              const label = copy ? t(lang, copy.labelKey) : chk.code;
              const improveText = copy ? t(lang, copy.improveKey) : '';
              const spoken = chk.passed || !improveText ? label : `${label}. ${improveText}`;
              return (
                <li key={chk.code}>
                  <button
                    type="button"
                    onClick={() => {
                      simpleSpeech.unlock();
                      void simpleSpeech.speak(spoken, lang);
                    }}
                    aria-label={spoken}
                    data-spoken-label={spoken}
                    className={`simple-tap-target flex w-full cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left text-[18px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                      chk.passed
                        ? 'border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] text-[var(--simple-green-ink)]'
                        : 'border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] text-[var(--simple-amber-ink)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-current/30 bg-white/70"
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1 break-words">{label}</span>
                    {chk.passed ? (
                      <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" />
                    ) : (
                      <XCircle aria-hidden="true" className="h-6 w-6 shrink-0" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Money in and Money out bars */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() =>
            speakCard(moneyInLabel, formatSimpleRupees(report.avgMonthlyIncome))
          }
          aria-label={t(lang, 'health.cardSpoken', {
            label: moneyInLabel,
            value: formatSimpleRupees(report.avgMonthlyIncome),
          })}
          className="simple-tap-target block w-full cursor-pointer rounded-[var(--simple-radius-card)] text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        >
          <MoneyBar
            label={moneyInLabel}
            amount={report.avgMonthlyIncome}
            maxAmount={maxMoney}
            icon={<ArrowDownLeft className="h-6 w-6" />}
            tone="in"
          />
        </button>

        <button
          type="button"
          onClick={() =>
            speakCard(moneyOutLabel, formatSimpleRupees(report.avgMonthlyExpenses))
          }
          aria-label={t(lang, 'health.cardSpoken', {
            label: moneyOutLabel,
            value: formatSimpleRupees(report.avgMonthlyExpenses),
          })}
          className="simple-tap-target block w-full cursor-pointer rounded-[var(--simple-radius-card)] text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        >
          <MoneyBar
            label={moneyOutLabel}
            amount={report.avgMonthlyExpenses}
            maxAmount={maxMoney}
            icon={<ArrowUpRight className="h-6 w-6" />}
            tone="out"
          />
        </button>
      </div>

      {/* What to improve list for any failed check */}
      {failedChecks.length > 0 && (
        <div className="space-y-2 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] p-4 text-[var(--simple-amber-ink)] shadow-sm">
          <h2 className="text-[20px] font-extrabold">{t(lang, 'health.whatToImprove')}</h2>
          <ul className="space-y-1.5 text-[18px] font-bold">
            {failedChecks.map((chk) => {
              const copy = getCheckCopyKeys(chk.code);
              if (!copy) return null;
              return (
                <li key={chk.code} className="leading-snug">
                  • {t(lang, copy.improveKey)}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-3 pt-1">
        <BigButton
          icon={<ArrowRight className="h-6 w-6" />}
          label={t(lang, 'health.seeOffer')}
          spokenLabel={t(lang, 'health.seeOffer')}
          onClick={onNext}
          variant="primary"
        />
        <BigButton
          icon={<ArrowLeft className="h-6 w-6" />}
          label={t(lang, 'common.back')}
          spokenLabel={t(lang, 'common.back')}
          onClick={onBack}
          variant="secondary"
        />
      </div>
    </section>
  );
};
