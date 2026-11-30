import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileUp,
  IndianRupee,
  Percent,
  Printer,
  Scale,
  UserCheck,
  Users,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import type { ActiveLoan, CashflowReportData, LanguageCode } from '../../types';
import { ApiServiceError, apiService } from '../../services/api';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import {
  classifyDisburseFailure,
  computeLoanReviewTotals,
  createHoldController,
} from '../reviewHoldController';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { ErrorCard } from '../components/ErrorCard';
import { RupeeAmount } from '../components/RupeeAmount';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';
import { buildLoanSummaryHtml, downloadPrintableHtml } from '../utils/printableHtml';

export interface ReviewOfferScreenProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onLoanApproved: (loan: ActiveLoan) => void;
  onNotEligible: () => void;
  onBack: () => void;
}

const REASON_UI_MAP: Record<
  string,
  {
    reasonKey: SimpleStringKey;
    fixKey: SimpleStringKey;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  TOO_FEW_MONTHS: {
    reasonKey: 'reason.TOO_FEW_MONTHS',
    fixKey: 'improve.TOO_FEW_MONTHS',
    Icon: Calendar,
  },
  TOO_FEW_CREDITS: {
    reasonKey: 'reason.TOO_FEW_CREDITS',
    fixKey: 'improve.TOO_FEW_CREDITS',
    Icon: Users,
  },
  LOW_INFLOW: {
    reasonKey: 'reason.LOW_INFLOW',
    fixKey: 'improve.LOW_INFLOW',
    Icon: IndianRupee,
  },
  NEGATIVE_CASHFLOW: {
    reasonKey: 'reason.NEGATIVE_CASHFLOW',
    fixKey: 'improve.NEGATIVE_CASHFLOW',
    Icon: Scale,
  },
  TOO_MANY_LOW_BALANCE_DAYS: {
    reasonKey: 'reason.TOO_MANY_LOW_BALANCE_DAYS',
    fixKey: 'improve.TOO_MANY_LOW_BALANCE_DAYS',
    Icon: Wallet,
  },
  CUSTOMER_CONCENTRATION: {
    reasonKey: 'reason.CUSTOMER_CONCENTRATION',
    fixKey: 'improve.CUSTOMER_CONCENTRATION',
    Icon: UserCheck,
  },
};

export const ReviewOfferScreen: React.FC<ReviewOfferScreenProps> = ({
  lang,
  report,
  onLoanApproved,
  onNotEligible,
  onBack,
}) => {
  const [understood, setUnderstood] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [recordedLoan, setRecordedLoan] = useState<ActiveLoan | null>(null);
  const [declineState, setDeclineState] = useState<{
    decision: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
    reasons: string[];
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canRetryDisbursement, setCanRetryDisbursement] = useState(true);

  const totals = useMemo(
    () =>
      computeLoanReviewTotals(
        report.eligibleAmount,
        report.tenureMonths,
        report.interestRate
      ),
    [report.eligibleAmount, report.interestRate, report.tenureMonths]
  );

  const skimOn100 = Math.round((Number(report.skimRatePercent) || 0) * 10) / 10;
  const amountFormatted = formatSimpleRupees(report.eligibleAmount);
  const monthlyFormatted = formatSimpleRupees(totals.monthlyCost);
  const totalFormatted = formatSimpleRupees(totals.totalToRepay);

  const summaryItems: Array<{
    id: string;
    Icon: React.ComponentType<{ className?: string }>;
    text: string;
  }> = [
    {
      id: 'amount',
      Icon: Coins,
      text: `${t(lang, 'offer.loanYouCanGet')}: ${amountFormatted}`,
    },
    {
      id: 'months',
      Icon: Calendar,
      text: t(lang, 'offer.monthsToPayBack', { months: report.tenureMonths }),
    },
    {
      id: 'skim',
      Icon: Coins,
      text: t(lang, 'review.skimLine', { skim: skimOn100 }),
    },
    {
      id: 'monthly',
      Icon: Percent,
      text: t(lang, 'offer.monthlyCostAmount', {
        amount: monthlyFormatted,
        rate: report.interestRate,
      }),
    },
    {
      id: 'total',
      Icon: IndianRupee,
      text: t(lang, 'review.totalRepay', { amount: totalFormatted }),
    },
    {
      id: 'lender',
      Icon: Building2,
      text: t(lang, 'review.lenderLine'),
    },
  ];

  const fullSpokenSummary = t(lang, 'review.spokenSummary', {
    amount: amountFormatted,
    months: report.tenureMonths,
    monthly: monthlyFormatted,
    total: totalFormatted,
  });

  const handleConfirmDisburse = useCallback(async () => {
    setErrorMessage(null);
    setCanRetryDisbursement(true);
    setDeclineState(null);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = t(lang, 'error.offlinePayment');
      setErrorMessage(offlineMsg);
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
        'Partner lender',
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
      setRecordedLoan(loan);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(t(lang, 'review.recordedTitle'), lang);
      }
    } catch (err: unknown) {
      const classified = classifyDisburseFailure(err);
      if (classified.kind === 'decline') {
        setDeclineState({
          decision: classified.decision,
          reasons: classified.reasons,
        });
        const spokenDecline = `${t(lang, 'offer.notYetTitle')}. ${t(
          lang,
          classified.decision === 'NEEDS_MORE_DATA'
            ? 'offer.needsMoreDataBody'
            : 'offer.notYetBody'
        )}`;
        if (simpleSpeech.audioUnlocked) {
          void simpleSpeech.speak(spokenDecline, lang);
        }
      } else {
        const confirmationMismatch =
          err instanceof ApiServiceError &&
          err.code === 'INVALID_LOAN_CONFIRMATION';
        const msg = t(
          lang,
          confirmationMismatch
            ? 'error.loanConfirmationMismatch'
            : 'error.loanStart'
        );
        setCanRetryDisbursement(!confirmationMismatch);
        setErrorMessage(msg);
        if (simpleSpeech.audioUnlocked) {
          void simpleSpeech.speak(msg, lang);
        }
      }
    } finally {
      setIsApplying(false);
    }
  }, [lang, report]);

  const confirmRef = useRef(handleConfirmDisburse);
  confirmRef.current = handleConfirmDisburse;

  const holdController = useMemo(
    () =>
      createHoldController({
        durationMs: 3000,
        tickMs: 50,
        onProgress: (progress, active) => {
          setHoldProgress(progress);
          setIsHolding(active);
        },
        onComplete: () => {
          void confirmRef.current();
        },
      }),
    []
  );

  useEffect(() => {
    return () => holdController.dispose();
  }, [holdController]);

  const handleCancelAll = () => {
    holdController.cancelHold();
    simpleSpeech.stop();
    onBack();
  };

  // Success state: demo repayment plan saved.
  if (recordedLoan) {
    const recordedTotals = computeLoanReviewTotals(
      recordedLoan.disbursedAmount,
      recordedLoan.tenureMonths,
      recordedLoan.interestRateMonthly
    );
    const handleDownloadLoanSummary = () => {
      const html = buildLoanSummaryHtml({
        refNumber: recordedLoan.id,
        disbursedDate: recordedLoan.disbursedDate,
        merchantName: recordedLoan.merchantName,
        shopName: recordedLoan.shopName,
        lenderName: recordedLoan.lenderName,
        disbursedAmount: recordedLoan.disbursedAmount,
        tenureMonths: recordedLoan.tenureMonths,
        monthlyCost: recordedTotals.monthlyCost,
        totalRepayable: recordedLoan.totalRepayable,
        skimPercentage: recordedLoan.skimPercentage,
        disclaimer: t(lang, 'review.recordedBody'),
        labels: {
          title: t(lang, 'review.recordedTitle'),
          refLabel: t(lang, 'review.refNumberLabel'),
          dateLabel: t(lang, 'review.dateLabel'),
          shopLabel: t(lang, 'shop.title'),
          lenderLabel: t(lang, 'review.lenderLine'),
          amountLabel: t(lang, 'offer.breakdownAmount'),
          monthsLabel: t(lang, 'offer.tenureLabel'),
          monthlyCostLabel: t(lang, 'offer.breakdownMonthlyCost', {
            rate: recordedLoan.interestRateMonthly,
          }),
          totalLabel: t(lang, 'review.demoTotalRepay'),
          shareLabel: t(lang, 'offer.breakdownSkim'),
          printBtn: t(lang, 'review.printSummary'),
        },
      });
      downloadPrintableHtml(`loan-summary-${recordedLoan.id}.html`, html);
    };

    return (
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={t(lang, 'review.recordedTitle')}
          subtitle={t(lang, 'review.recordedBody')}
          icon={<CheckCircle2 className="h-6 w-6" strokeWidth={2} />}
        />

        <div
          role="status"
          className="simple-card simple-print-sheet flex flex-col items-center gap-4 border-[var(--simple-success)] text-center"
        >
          <span
            aria-hidden="true"
            className="no-print flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--simple-green-bg)] text-[var(--simple-success)]"
          >
            <CheckCircle2 className="h-6 w-6" strokeWidth={2} />
          </span>
          <p
            role="note"
            className="w-full rounded-xl border border-[var(--simple-warn)] bg-[var(--simple-amber-bg)] px-3.5 py-3 text-left text-[14px] font-semibold leading-snug text-[var(--simple-amber-ink)]"
          >
            {t(lang, 'review.recordedBody')}
          </p>
          <div className="space-y-1">
            <p className="text-[14px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'review.loanAmountLabel')}
            </p>
            <RupeeAmount amount={recordedLoan.disbursedAmount} size="xl" />
          </div>
          <dl className="grid w-full grid-cols-2 gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-2.5 text-left text-[15px]">
            <div>
              <dt className="text-[13px] font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'review.refNumberLabel')}
              </dt>
              <dd className="simple-amount font-bold text-[var(--simple-ink)]" data-testid="loan-ref-number">
                {recordedLoan.id}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'review.dateLabel')}
              </dt>
              <dd className="font-bold text-[var(--simple-ink)]" data-testid="loan-start-date">
                {recordedLoan.disbursedDate}
              </dd>
            </div>
          </dl>

          <dl className="w-full divide-y divide-[var(--simple-border)] border-t border-[var(--simple-border)] pt-2 text-left text-[15px]">
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'offer.tenureLabel')}
              </dt>
              <dd className="simple-amount font-bold text-[var(--simple-ink)]">
                {recordedLoan.tenureMonths} mo
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'review.demoTotalRepay')}
              </dt>
              <dd className="simple-amount font-bold text-[var(--simple-ink)]">
                {formatSimpleRupees(recordedLoan.totalRepayable)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[var(--simple-ink-muted)]">
                {t(lang, 'offer.breakdownSkim')}
              </dt>
              <dd className="simple-amount font-bold text-[var(--simple-ink)]">
                {Math.round(recordedLoan.skimPercentage * 10) / 10}%
              </dd>
            </div>
          </dl>

          <div className="no-print grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadLoanSummary}
              data-spoken-label={t(lang, 'review.downloadSummary')}
              className="simple-tap-target simple-btn-press inline-flex min-h-[56px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--simple-brand)] bg-[var(--simple-surface)] px-4 py-3 text-[16px] font-bold text-[var(--simple-brand-dark)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              <Download aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'review.downloadSummary')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && typeof window.print === 'function') {
                  window.print();
                }
              }}
              data-spoken-label={t(lang, 'review.printSummary')}
              className="simple-tap-target simple-btn-press inline-flex min-h-[56px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-4 py-3 text-[16px] font-bold text-[var(--simple-ink)] hover:border-[var(--simple-brand)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              <Printer aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'review.printSummary')}</span>
            </button>
          </div>

          <div className="no-print w-full">
            <SpeakButton
              label={t(lang, 'review.readAgain')}
              spokenLabel={`${t(lang, 'review.recordedTitle')}. ${t(
                lang,
                'review.refNumberLabel'
              )} ${recordedLoan.id}. ${t(lang, 'review.recordedBody')}`}
              onClick={() => {
                simpleSpeech.unlock();
                void simpleSpeech.speak(
                  `${t(lang, 'review.recordedTitle')}. ${t(lang, 'review.recordedBody')}`,
                  lang
                );
              }}
              className="w-full"
            />
          </div>
        </div>

        <BottomActionBar
          primary={{
            icon: <ArrowRight className="h-6 w-6" strokeWidth={2} />,
            label: t(lang, 'review.continueRepay'),
            spokenLabel: t(lang, 'review.continueRepay'),
            onClick: () => onLoanApproved(recordedLoan),
          }}
          secondary={{
            label: t(lang, 'review.cancel'),
            spokenLabel: t(lang, 'review.cancel'),
            onClick: handleCancelAll,
          }}
        />
      </section>
    );
  }

  // 409 NOT_ELIGIBLE friendly decline state
  if (declineState) {
    const body = t(
      lang,
      declineState.decision === 'NEEDS_MORE_DATA'
        ? 'offer.needsMoreDataBody'
        : 'offer.notYetBody'
    );

    return (
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={t(lang, 'offer.notYetTitle')}
          subtitle={body}
          icon={<Clock className="h-6 w-6" strokeWidth={2} />}
        />

        <div className="simple-card space-y-3 border-[var(--simple-warn)]">
          <p className="text-[17px] font-bold text-[var(--simple-ink)]">{body}</p>

          {declineState.reasons.length > 0 && (
            <ul className="space-y-2.5 pt-1">
              {declineState.reasons.map((code) => {
                const mapping = REASON_UI_MAP[code];
                if (!mapping) return null;
                const Icon = mapping.Icon;
                const reasonText = t(lang, mapping.reasonKey);
                const fixText = t(lang, mapping.fixKey);
                const spoken = `${reasonText} ${fixText}`;
                return (
                  <li key={code}>
                    <button
                      type="button"
                      onClick={() => {
                        simpleSpeech.unlock();
                        void simpleSpeech.speak(spoken, lang);
                      }}
                      data-spoken-label={spoken}
                      className="simple-tap-target simple-btn-press flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-3 text-left text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--simple-surface)] text-[var(--simple-brand-dark)]"
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block text-[17px] font-bold leading-snug">
                          {reasonText}
                        </span>
                        <span className="block text-[14px] font-semibold leading-snug text-[var(--simple-ink-muted)]">
                          {fixText}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <BottomActionBar
          primary={{
            icon: <FileUp className="h-6 w-6" strokeWidth={2} />,
            label: t(lang, 'offer.uploadBetterRecord'),
            spokenLabel: t(lang, 'offer.uploadBetterRecord'),
            onClick: onNotEligible,
          }}
          secondary={{
            label: t(lang, 'review.cancel'),
            spokenLabel: t(lang, 'review.cancel'),
            onClick: handleCancelAll,
          }}
        />
      </section>
    );
  }

  const acceptDisabled = !understood || isApplying;
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - holdProgress);

  return (
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'review.title')}
        subtitle={t(lang, 'review.subtitle')}
        icon={<Coins className="h-6 w-6" strokeWidth={2} />}
      />

      {errorMessage && (
        <div>
          <ErrorCard
            message={errorMessage}
            retryLabel={
              canRetryDisbursement ? t(lang, 'common.tryAgain') : undefined
            }
            retrySpokenLabel={
              canRetryDisbursement ? t(lang, 'common.tryAgain') : undefined
            }
            backLabel={t(lang, 'review.cancel')}
            backSpokenLabel={t(lang, 'review.cancel')}
            onRetry={
              canRetryDisbursement
                ? () => void handleConfirmDisburse()
                : undefined
            }
            onBack={handleCancelAll}
          />
        </div>
      )}

      {/* Single summary card where every item has Listen */}
      <div className="simple-card space-y-3">
        <div className="pb-1">
          <RupeeAmount amount={report.eligibleAmount} size="xl" showCoinIcon />
        </div>

        <ul className="space-y-2 border-t border-[var(--simple-border)] pt-3">
          {summaryItems.map((item) => {
            const Icon = item.Icon;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    simpleSpeech.unlock();
                    void simpleSpeech.speak(item.text, lang);
                  }}
                  aria-label={t(lang, 'review.listenItem', { text: item.text })}
                  data-spoken-label={item.text}
                  className="simple-tap-target simple-btn-press flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-2.5 text-left text-[17px] font-bold text-[var(--simple-ink)] hover:border-[var(--simple-brand)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" />
                    <span className="min-w-0 break-words">{item.text}</span>
                  </span>
                  <Volume2
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-[var(--simple-ink-muted)]"
                    strokeWidth={2}
                  />
                </button>
              </li>
            );
          })}
        </ul>

        <SpeakButton
          label={t(lang, 'review.readAgain')}
          spokenLabel={fullSpokenSummary}
          onClick={() => {
            simpleSpeech.unlock();
            void simpleSpeech.speak(fullSpokenSummary, lang);
          }}
          className="w-full"
        />
      </div>

      {/* Big tick box before hold-to-accept unlocks */}
      <label className="simple-card simple-tap-target flex cursor-pointer items-center gap-3.5 text-[17px] font-bold text-[var(--simple-ink)]">
        <input
          type="checkbox"
          checked={understood}
          disabled={isApplying}
          onChange={(e) => {
            const next = e.target.checked;
            setUnderstood(next);
            if (!next) {
              holdController.cancelHold();
            }
          }}
          className="h-6 w-6 shrink-0 cursor-pointer accent-[var(--simple-brand)]"
        />
        <span className="leading-snug">{t(lang, 'review.understandCheck')}</span>
      </label>

      <BottomActionBar
        customPrimary={
          <button
            type="button"
            disabled={acceptDisabled}
            aria-busy={isApplying}
            data-spoken-label={t(lang, 'review.holdToAccept')}
            onClick={(e) => e.preventDefault()}
            onPointerDown={() => holdController.startHold(!acceptDisabled)}
            onPointerUp={() => holdController.cancelHold()}
            onPointerLeave={() => holdController.cancelHold()}
            onPointerCancel={() => holdController.cancelHold()}
            onBlur={() => holdController.cancelHold()}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                holdController.startHold(!acceptDisabled);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                holdController.cancelHold();
              }
            }}
            className="simple-tap-target simple-btn-press relative flex h-[56px] w-full cursor-pointer select-none items-center justify-center gap-3 overflow-hidden rounded-[var(--simple-radius-btn)] border border-[var(--simple-brand)] bg-[var(--simple-brand)] px-5 text-[17px] font-bold text-white shadow-sm focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true" className="relative flex h-9 w-9 shrink-0 items-center justify-center">
              <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeWidth="3.5"
                />
                <circle
                  cx="18"
                  cy="18"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                />
              </svg>
              <Check className="absolute h-5 w-5" strokeWidth={2} />
            </span>
            <span className="leading-snug">
              {isApplying
                ? t(lang, 'common.pleaseWait')
                : isHolding
                  ? t(lang, 'review.holding')
                  : t(lang, 'review.holdToAccept')}
            </span>
          </button>
        }
        secondary={{
          label: t(lang, 'review.cancel'),
          spokenLabel: t(lang, 'review.cancel'),
          onClick: handleCancelAll,
        }}
      />
    </section>
  );
};
