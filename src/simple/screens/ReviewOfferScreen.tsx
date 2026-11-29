import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  FileUp,
  IndianRupee,
  Info,
  Percent,
  Scale,
  UserCheck,
  Users,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import type { ActiveLoan, CashflowReportData, LanguageCode } from '../../types';
import { apiService } from '../../services/api';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import {
  classifyDisburseFailure,
  computeLoanReviewTotals,
  createHoldController,
} from '../reviewHoldController';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { ErrorCard } from '../components/ErrorCard';
import { RupeeAmount } from '../components/RupeeAmount';
import { SpeakButton } from '../components/SpeakButton';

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
        const msg = t(lang, 'error.loanStart');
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

  // Success state: 'Practice loan recorded'
  if (recordedLoan) {
    return (
      <section className="flex flex-1 flex-col justify-between gap-4 py-1">
        <div className="space-y-4">
          <div
            role="note"
            className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
          >
            <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
            <span>{t(lang, 'offer.practiceNotice')}</span>
          </div>

          <div
            role="status"
            className="flex flex-col items-center gap-4 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] p-6 text-center text-[var(--simple-green-ink)] shadow-sm"
          >
            <CheckCircle2 aria-hidden="true" className="h-16 w-16" />
            <h1 className="text-[28px] font-extrabold leading-tight">
              {t(lang, 'review.recordedTitle')}
            </h1>
            <RupeeAmount amount={recordedLoan.principalAmount} size="xl" />
            <p className="text-[18px] font-bold">{t(lang, 'review.recordedBody')}</p>
            <SpeakButton
              label={t(lang, 'review.readAgain')}
              spokenLabel={`${t(lang, 'review.recordedTitle')}. ${t(
                lang,
                'review.recordedBody'
              )}`}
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

        <div className="flex flex-col gap-3">
          <BigButton
            icon={<ArrowRight className="h-6 w-6" />}
            label={t(lang, 'review.continueRepay')}
            spokenLabel={t(lang, 'review.continueRepay')}
            variant="primary"
            onClick={() => onLoanApproved(recordedLoan)}
          />
          <BigButton
            icon={<X className="h-6 w-6" />}
            label={t(lang, 'review.cancel')}
            spokenLabel={t(lang, 'review.cancel')}
            variant="secondary"
            onClick={handleCancelAll}
          />
        </div>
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
      <section className="flex flex-1 flex-col justify-between gap-4 py-1">
        <div className="space-y-4">
          <div
            role="note"
            className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
          >
            <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
            <span>{t(lang, 'offer.practiceNotice')}</span>
          </div>

          <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] p-5 text-[var(--simple-amber-ink)] shadow-sm">
            <div className="flex items-center gap-3">
              <Clock aria-hidden="true" className="h-8 w-8 shrink-0" />
              <h1 className="text-[28px] font-extrabold leading-tight">
                {t(lang, 'offer.notYetTitle')}
              </h1>
            </div>
            <p className="text-[18px] font-bold">{body}</p>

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
                        className="simple-tap-target flex w-full cursor-pointer items-start gap-3 rounded-2xl border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-3.5 py-3 text-left text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]"
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="block text-[18px] font-extrabold leading-snug">
                            {reasonText}
                          </span>
                          <span className="block text-[18px] font-medium leading-snug text-[var(--simple-ink-muted)]">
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
        </div>

        <div className="flex flex-col gap-3">
          <BigButton
            icon={<FileUp className="h-6 w-6" />}
            label={t(lang, 'offer.uploadBetterRecord')}
            spokenLabel={t(lang, 'offer.uploadBetterRecord')}
            variant="primary"
            onClick={onNotEligible}
          />
          <BigButton
            icon={<X className="h-6 w-6" />}
            label={t(lang, 'review.cancel')}
            spokenLabel={t(lang, 'review.cancel')}
            variant="secondary"
            onClick={handleCancelAll}
          />
        </div>
      </section>
    );
  }

  const acceptDisabled = !understood || isApplying;
  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - holdProgress);

  return (
    <section className="flex flex-1 flex-col justify-between gap-4 py-1">
      <div className="space-y-4">
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
        >
          <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
          <span>{t(lang, 'offer.practiceNotice')}</span>
        </div>

        <div className="space-y-1">
          <h1 className="simple-headline">{t(lang, 'review.title')}</h1>
          <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'review.subtitle')}
          </p>
        </div>

        {errorMessage && (
          <ErrorCard
            message={errorMessage}
            retryLabel={t(lang, 'common.tryAgain')}
            retrySpokenLabel={t(lang, 'common.tryAgain')}
            backLabel={t(lang, 'review.cancel')}
            backSpokenLabel={t(lang, 'review.cancel')}
            onRetry={() => void handleConfirmDisburse()}
            onBack={handleCancelAll}
          />
        )}

        {/* Single summary card where every item has Listen */}
        <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-4 shadow-sm">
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
                    className="simple-tap-target flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-2.5 text-left text-[18px] font-bold text-[var(--simple-ink)] hover:border-[var(--simple-border-strong)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--simple-primary)]" />
                      <span className="min-w-0 break-words">{item.text}</span>
                    </span>
                    <Volume2
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0 text-[var(--simple-ink-muted)]"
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
        <label className="simple-tap-target flex cursor-pointer items-center gap-3.5 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-4 text-[18px] font-extrabold text-[var(--simple-ink)] shadow-sm">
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
            className="h-7 w-7 shrink-0 cursor-pointer accent-[var(--simple-primary)]"
          />
          <span className="leading-snug">{t(lang, 'review.understandCheck')}</span>
        </label>
      </div>

      <div className="flex flex-col gap-3">
        {/* 3-second press-and-hold accept button with progress ring; tap alone does not accept */}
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
          className="simple-tap-target relative flex w-full cursor-pointer select-none items-center justify-center gap-3 overflow-hidden rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-primary)] bg-[var(--simple-primary)] px-5 py-3.5 text-[18px] font-bold text-[var(--simple-primary-ink)] shadow-sm transition-colors focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden="true" className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 36 36">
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
            <Check className="absolute h-5 w-5" />
          </span>
          <span className="leading-snug">
            {isApplying
              ? t(lang, 'common.pleaseWait')
              : isHolding
              ? t(lang, 'review.holding')
              : t(lang, 'review.holdToAccept')}
          </span>
        </button>

        <BigButton
          icon={<X className="h-6 w-6" />}
          label={t(lang, 'review.cancel')}
          spokenLabel={t(lang, 'review.cancel')}
          variant="secondary"
          onClick={handleCancelAll}
        />
      </div>
    </section>
  );
};
