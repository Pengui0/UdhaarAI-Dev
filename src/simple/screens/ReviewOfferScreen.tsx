import React, { useState } from 'react';
import { Building2, Calendar, Check, Coins, Info, Percent, X } from 'lucide-react';
import type { ActiveLoan, CashflowReportData, LanguageCode } from '../../types';
import { ApiServiceError, apiService } from '../../services/api';
import { formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { ErrorCard } from '../components/ErrorCard';
import { RupeeAmount } from '../components/RupeeAmount';

export interface ReviewOfferScreenProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onLoanApproved: (loan: ActiveLoan) => void;
  onNotEligible: () => void;
  onBack: () => void;
}

export const ReviewOfferScreen: React.FC<ReviewOfferScreenProps> = ({
  lang,
  report,
  onLoanApproved,
  onNotEligible,
  onBack,
}) => {
  const [isApplying, setIsApplying] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    notEligible: boolean;
  } | null>(null);

  const skimRate = Number(report.skimRatePercent) || 0;
  const skimOn100 = Math.round(skimRate * 10) / 10;
  const keepOn100 = Math.max(0, Math.round((100 - skimOn100) * 10) / 10);

  const handleConfirmDisburse = async () => {
    setErrorState(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = t(lang, 'error.offlinePayment');
      setErrorState({ message: offlineMsg, notEligible: false });
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(offlineMsg, lang);
      }
      return;
    }

    setIsApplying(true);
    if (simpleSpeech.audioUnlocked) {
      void simpleSpeech.speak(t(lang, 'common.pleaseWait'), lang);
    }

    try {
      const loan = await apiService.disburseLoan(
        report.persona.name,
        report.persona.shopName,
        'Partner lender (simulated)',
        report.eligibleAmount,
        report.tenureMonths,
        report.interestRate,
        report.skimRatePercent,
        {
          avgMonthlyIncome: report.avgMonthlyIncome,
          avgMonthlyExpenses: report.avgMonthlyExpenses,
          volatilityScore: report.volatilityScore,
          lowBalanceDays: report.lowBalanceDays,
          topCustomerConcentration: report.topCustomerConcentration,
          monthsCovered: report.monthsCovered,
          creditCount: report.creditCount,
        }
      );
      onLoanApproved(loan);
    } catch (err: unknown) {
      const apiErr = err instanceof ApiServiceError ? err : null;
      const isNotEligible = apiErr?.code === 'NOT_ELIGIBLE';
      const msg = isNotEligible
        ? t(lang, 'error.notEligible')
        : t(lang, 'error.loanStart');
      setErrorState({ message: msg, notEligible: isNotEligible });
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-4">
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
        >
          <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
          <span>{t(lang, 'demo.notice')}</span>
        </div>

        <div className="space-y-1">
          <h1 className="simple-headline">{t(lang, 'review.title')}</h1>
          <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'review.subtitle')}
          </p>
        </div>

        {errorState && (
          <ErrorCard
            message={errorState.message}
            retryLabel={
              errorState.notEligible
                ? t(lang, 'common.back')
                : t(lang, 'common.tryAgain')
            }
            retrySpokenLabel={
              errorState.notEligible
                ? t(lang, 'common.back')
                : t(lang, 'common.tryAgain')
            }
            backLabel={t(lang, 'common.back')}
            backSpokenLabel={t(lang, 'common.back')}
            onRetry={() => {
              if (errorState.notEligible) onNotEligible();
              else void handleConfirmDisburse();
            }}
            onBack={onBack}
          />
        )}

        <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-5 shadow-sm">
          <div>
            <p className="text-[18px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.loanYouCanGet')}
            </p>
            <RupeeAmount amount={report.eligibleAmount} size="xl" showCoinIcon />
          </div>

          <div className="space-y-2 border-t border-[var(--simple-border)] pt-3 text-[18px] font-bold text-[var(--simple-ink)]">
            <div className="flex items-start gap-2.5">
              <Coins aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-[var(--simple-primary)]" />
              <span>
                {t(lang, 'offer.saleExample', {
                  skim: skimOn100,
                  keep: keepOn100,
                })}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'offer.monthsToPayBack', { months: report.tenureMonths })}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Percent aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'offer.costPerMonth', { rate: report.interestRate })}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Building2 aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'review.lenderLine')}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <BigButton
          icon={<Check className="h-6 w-6" />}
          label={t(lang, 'review.confirmStart')}
          spokenLabel={t(lang, 'review.confirmStart')}
          loading={isApplying}
          loadingLabel={t(lang, 'common.pleaseWait')}
          variant="primary"
          onClick={() => void handleConfirmDisburse()}
        />
        <BigButton
          icon={<X className="h-6 w-6" />}
          label={t(lang, 'offer.notNow')}
          spokenLabel={t(lang, 'offer.notNow')}
          disabled={isApplying}
          variant="secondary"
          onClick={onBack}
        />
      </div>
    </section>
  );
};
