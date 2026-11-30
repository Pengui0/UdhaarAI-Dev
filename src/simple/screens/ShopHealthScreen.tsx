import React from 'react';
import {
  Activity,
  ArrowDownLeft,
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
import { BottomActionBar } from '../components/BottomActionBar';
import { MoneyBar } from '../components/MoneyBar';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { TrafficLight } from '../components/TrafficLight';

export interface ShopHealthScreenProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onNext: () => void;
  onBack: () => void;
}

const CHECK_ICON: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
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
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'health.title')}
        subtitle={sentence}
        icon={<Activity className="h-6 w-6" strokeWidth={2} />}
      />

      <div className="relative z-10 -mt-6">
        <TrafficLight
          status={signal.status}
          word={word}
          sentence={sentence}
          spokenLabel={`${word}. ${sentence}`}
        />
      </div>

      {/* Plain demonstration notice */}
      <div
        role="note"
        className="simple-card flex items-center gap-3 border-[var(--simple-warn)] bg-[var(--simple-surface)] text-[17px] font-bold text-[var(--simple-warn)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
        <span>{t(lang, 'demo.notice')}</span>
      </div>

      {/* Checks from eligibility engine as tappable picture rows */}
      {checks.length > 0 && (
        <div className="simple-card space-y-3">
          <h2 className="text-[19px] font-extrabold text-[var(--simple-ink)]">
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
                    className={`simple-tap-target simple-btn-press flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-[17px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] ${
                      chk.passed
                        ? 'border-[var(--simple-success)]/35 bg-[var(--simple-green-bg)] text-[var(--simple-success)]'
                        : 'border-[var(--simple-warn)]/40 bg-[var(--simple-amber-bg)] text-[var(--simple-warn)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--simple-surface)]"
                    >
                      <Icon className="h-6 w-6" strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[var(--simple-ink)]">{label}</span>
                    {chk.passed ? (
                      <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
                    ) : (
                      <XCircle aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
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
          className="simple-tap-target simple-btn-press block w-full cursor-pointer rounded-[var(--simple-radius-card)] text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        >
          <MoneyBar
            label={moneyInLabel}
            amount={report.avgMonthlyIncome}
            maxAmount={maxMoney}
            icon={<ArrowDownLeft className="h-6 w-6" strokeWidth={2} />}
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
          className="simple-tap-target simple-btn-press block w-full cursor-pointer rounded-[var(--simple-radius-card)] text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
        >
          <MoneyBar
            label={moneyOutLabel}
            amount={report.avgMonthlyExpenses}
            maxAmount={maxMoney}
            icon={<ArrowUpRight className="h-6 w-6" strokeWidth={2} />}
            tone="out"
          />
        </button>
      </div>

      {/* What to improve list for any failed check */}
      {failedChecks.length > 0 && (
        <div className="simple-card space-y-2 border-[var(--simple-warn)] bg-[var(--simple-surface)]">
          <h2 className="text-[19px] font-extrabold text-[var(--simple-warn)]">
            {t(lang, 'health.whatToImprove')}
          </h2>
          <ul className="space-y-1.5 text-[17px] font-semibold text-[var(--simple-ink)]">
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

      <BottomActionBar
        primary={{
          icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'health.seeOffer'),
          spokenLabel: t(lang, 'health.seeOffer'),
          onClick: onNext,
        }}
        secondary={{
          label: t(lang, 'common.back'),
          spokenLabel: t(lang, 'common.back'),
          onClick: onBack,
        }}
      />
    </section>
  );
};
