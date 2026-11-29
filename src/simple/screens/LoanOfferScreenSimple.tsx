import React, { useEffect, useState } from 'react';
import { Calendar, Check, Coins, Info, Percent, X } from 'lucide-react';
import type { ActiveLoan, CashflowReportData, LanguageCode } from '../../types';
import { apiService } from '../../services/api';
import { formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { ErrorCard } from '../components/ErrorCard';
import { RupeeAmount } from '../components/RupeeAmount';

export interface LoanOfferScreenSimpleProps {
  lang: LanguageCode;
  report: CashflowReportData;
  confirmOpen: boolean;
  onSetConfirmOpen: (open: boolean) => void;
  onLoanApproved: (loan: ActiveLoan) => void;
  onBack: () => void;
}

export const LoanOfferScreenSimple: React.FC<LoanOfferScreenSimpleProps> = ({
  lang,
  report,
  confirmOpen,
  onSetConfirmOpen,
  onLoanApproved,
  onBack,
}) => {
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const skimRate = Number(report.skimRatePercent) || 0;
  const skimOn100 = Math.round(skimRate * 10) / 10;
  const keepOn100 = Math.max(0, Math.round((100 - skimOn100) * 10) / 10);
  const formattedOffer = formatSimpleRupees(report.eligibleAmount);

  // Speak confirmation question aloud when confirmation opens
  useEffect(() => {
    if (!confirmOpen || !simpleSpeech.audioUnlocked) return;
    void simpleSpeech.speak(
      t(lang, 'offer.confirmSpoken', { amount: formattedOffer }),
      lang
    );
  }, [confirmOpen, formattedOffer, lang]);

  const handleConfirmDisburse = async () => {
    setErrorMsg(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = t(lang, 'error.offlinePayment');
      setErrorMsg(offlineMsg);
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
        }
      );
      onSetConfirmOpen(false);
      onLoanApproved(loan);
    } catch {
      const msg = t(lang, 'error.loanStart');
      setErrorMsg(msg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <section className="flex flex-1 flex-col gap-4 py-1">
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
        <span>{t(lang, 'demo.notice')}</span>
      </div>

      <h1 className="simple-headline">{t(lang, 'offer.title')}</h1>

      {errorMsg && (
        <ErrorCard
          message={errorMsg}
          retryLabel={t(lang, 'common.tryAgain')}
          retrySpokenLabel={t(lang, 'common.tryAgain')}
          backLabel={t(lang, 'common.back')}
          backSpokenLabel={t(lang, 'common.back')}
          onRetry={() => void handleConfirmDisburse()}
          onBack={onBack}
        />
      )}

      {/* Main Offer Card */}
      <div className="space-y-4 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-5 shadow-sm">
        <div>
          <p className="text-[18px] font-bold text-[var(--simple-ink-muted)]">
            {t(lang, 'offer.loanYouCanGet')}
          </p>
          <div className="mt-1">
            <RupeeAmount amount={report.eligibleAmount} size="xl" showCoinIcon />
          </div>
        </div>

        {/* Worked Rs 100 skim example + visual bar */}
        <div className="space-y-2.5 rounded-2xl border-2 border-[var(--simple-primary)] bg-[var(--simple-surface-alt)] p-4">
          <div className="flex items-start gap-2.5">
            <Coins
              aria-hidden="true"
              className="mt-1 h-6 w-6 shrink-0 text-[var(--simple-primary)]"
            />
            <p className="text-[18px] font-extrabold leading-snug text-[var(--simple-ink)]">
              {t(lang, 'offer.saleExample', {
                skim: skimOn100,
                keep: keepOn100,
              })}
            </p>
          </div>
          <div
            aria-hidden="true"
            className="flex h-4 w-full overflow-hidden rounded-full border border-[var(--simple-border)] bg-white"
          >
            <div
              className="bg-[var(--simple-primary)]"
              style={{ width: `${Math.max(4, Math.min(100, skimOn100))}%` }}
            />
            <div
              className="bg-[var(--simple-green-border)]"
              style={{ width: `${Math.max(0, 100 - Math.max(4, Math.min(100, skimOn100)))}%` }}
            />
          </div>
        </div>

        <div className="space-y-2 text-[18px] font-bold text-[var(--simple-ink)]">
          <div className="flex items-center gap-2.5">
            <Calendar aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>{t(lang, 'offer.monthsToPayBack', { months: report.tenureMonths })}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Percent aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>{t(lang, 'offer.costPerMonth', { rate: report.interestRate })}</span>
          </div>
        </div>
      </div>

      {/* Two huge buttons (or spoken + visible confirmation before disbursing) */}
      {confirmOpen ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={t(lang, 'offer.confirmTitle')}
          className="space-y-4 rounded-[var(--simple-radius-card)] border-4 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-5 shadow-md"
        >
          <h2 className="text-[24px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'offer.confirmTitle')}
          </h2>
          <p className="text-[18px] font-bold text-[var(--simple-ink-muted)]">
            {t(lang, 'offer.confirmBody', { amount: formattedOffer })}
          </p>

          <div className="flex flex-col gap-3">
            <BigButton
              icon={<Check className="h-6 w-6" />}
              label={t(lang, 'offer.confirmYes')}
              spokenLabel={t(lang, 'offer.confirmYes')}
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
              onClick={() => onSetConfirmOpen(false)}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pt-1">
          <BigButton
            icon={<Check className="h-6 w-6" />}
            label={t(lang, 'offer.accept')}
            spokenLabel={t(lang, 'offer.accept')}
            variant="primary"
            onClick={() => onSetConfirmOpen(true)}
          />
          <BigButton
            icon={<X className="h-6 w-6" />}
            label={t(lang, 'offer.notNow')}
            spokenLabel={t(lang, 'offer.notNow')}
            variant="secondary"
            onClick={onBack}
          />
        </div>
      )}
    </section>
  );
};
