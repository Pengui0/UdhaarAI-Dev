import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Info,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { formatSimpleRupees, t } from '../i18n';
import { computeHealthTrafficLight } from '../healthSignal';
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

export const ShopHealthScreen: React.FC<ShopHealthScreenProps> = ({
  lang,
  report,
  onNext,
  onBack,
}) => {
  const signal = computeHealthTrafficLight({
    avgMonthlyIncome: report.avgMonthlyIncome,
    avgMonthlyExpenses: report.avgMonthlyExpenses,
    volatilityScore: report.volatilityScore,
    volatilityLabel: report.volatilityLabel,
    lowBalanceDays: report.lowBalanceDays,
    topCustomerConcentration: report.topCustomerConcentration,
  });

  const word = t(lang, signal.wordKey);
  const sentence = t(lang, signal.sentenceKey);
  const maxMoney = Math.max(report.avgMonthlyIncome, report.avgMonthlyExpenses, 1);
  const monthlyNet = Math.round(report.avgMonthlyIncome - report.avgMonthlyExpenses);

  const moneyInLabel = t(lang, 'health.moneyIn');
  const moneyOutLabel = t(lang, 'health.moneyOut');
  const safeDaysLabel = t(lang, 'health.safeDays');
  const daysValue = t(lang, 'health.daysValue', { days: signal.safeDays });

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
          className="simple-tap-target block w-full text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer rounded-[var(--simple-radius-card)]"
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
          className="simple-tap-target block w-full text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer rounded-[var(--simple-radius-card)]"
        >
          <MoneyBar
            label={moneyOutLabel}
            amount={report.avgMonthlyExpenses}
            maxAmount={maxMoney}
            icon={<ArrowUpRight className="h-6 w-6" />}
            tone="out"
          />
        </button>

        <button
          type="button"
          onClick={() => speakCard(safeDaysLabel, daysValue)}
          aria-label={t(lang, 'health.cardSpoken', {
            label: safeDaysLabel,
            value: daysValue,
          })}
          className="simple-tap-target block w-full text-left focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer rounded-[var(--simple-radius-card)]"
        >
          <MoneyBar
            label={safeDaysLabel}
            amount={signal.safeDays}
            maxAmount={30}
            valueLabel={daysValue}
            icon={<CalendarCheck className="h-6 w-6" />}
            tone="neutral"
            helperText={t(
              lang,
              monthlyNet >= 0 ? 'health.leftThisMonth' : 'health.shortThisMonth',
              { amount: formatSimpleRupees(monthlyNet) }
            )}
          />
        </button>
      </div>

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
