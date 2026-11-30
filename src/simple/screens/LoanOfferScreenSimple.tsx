import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  Clock,
  Coins,
  FileText,
  FileUp,
  IndianRupee,
  Minus,
  Percent,
  Plus,
  Scale,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateLoanRepaymentTotals,
  estimateProjectedRepaymentMonths,
  projectedSkimsCoverRepayment,
} from '../../../loanMath';
import { apiService } from '../../services/api';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import {
  OFFER_STEP,
  buildUnderwriteRequestPayload,
  clampOfferAmount,
  computeSlowWeekComparison,
  formatEligibilityMetric,
  resolveLoanDecision,
} from '../offerController';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { RupeeAmount } from '../components/RupeeAmount';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';

const REASON_UI_MAP: Record<
  string,
  {
    reasonKey: SimpleStringKey;
    fixKey: SimpleStringKey;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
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

export interface SelectedOfferOverride {
  amount: number;
  tenureMonths: number;
  interestRateMonthly: number;
  skimRatePercent: number;
}

export interface LoanOfferScreenSimpleProps {
  lang: LanguageCode;
  report: CashflowReportData;
  initialOfferOverride?: SelectedOfferOverride | null;
  onOfferChanged?: (next: SelectedOfferOverride) => void;
  onAcceptOffer: () => void;
  onTryAnotherRecord: () => void;
  onBack: () => void;
}

export const LoanOfferScreenSimple: React.FC<LoanOfferScreenSimpleProps> = ({
  lang,
  report,
  initialOfferOverride = null,
  onOfferChanged,
  onAcceptOffer,
  onTryAnotherRecord,
  onBack,
}) => {
  const decision = resolveLoanDecision(report);
  const [verifiedDecision, setVerifiedDecision] = useState(decision);
  const [verifiedReasons, setVerifiedReasons] = useState(report.reasons || []);
  const [verifiedChecks, setVerifiedChecks] = useState(report.checks || []);
  const [verificationError, setVerificationError] = useState(false);
  const maxLimit = Math.max(0, Math.floor((report.eligibleAmount || 0) / OFFER_STEP) * OFFER_STEP);
  const minLimit = Math.min(25000, maxLimit);

  const [selectedAmount, setSelectedAmount] = useState<number>(() =>
    clampOfferAmount(initialOfferOverride?.amount ?? maxLimit, minLimit, maxLimit)
  );
  const [selectedTenure, setSelectedTenure] = useState<number>(
    () => initialOfferOverride?.tenureMonths ?? Math.max(1, report.tenureMonths || 9)
  );
  const [amountInputText, setAmountInputText] = useState<string>(() =>
    String(clampOfferAmount(initialOfferOverride?.amount ?? maxLimit, minLimit, maxLimit))
  );
  const [serverOffer, setServerOffer] = useState<{
    allowedTenures: number[];
    monthlyCost: number;
    totalCost: number;
    totalToRepay: number;
    interestRateMonthly: number;
    skimRatePercent: number;
    tenureMonths: number;
  } | null>(null);
  const [isUpdating, setIsUpdating] = useState(decision === 'ELIGIBLE');
  const [showFormula, setShowFormula] = useState(false);
  const [showSummarySheet, setShowSummarySheet] = useState(false);
  const offerRequestIdRef = useRef(0);

  const syncWithServer = useCallback(
    async (amt: number, tenure?: number) => {
      if (verifiedDecision !== 'ELIGIBLE' || maxLimit <= 0) return;
      const requestId = ++offerRequestIdRef.current;
      setIsUpdating(true);
      setVerificationError(false);
      try {
        const res = await apiService.recalculateOffer(
          buildUnderwriteRequestPayload(report, amt, tenure)
        );
        if (requestId !== offerRequestIdRef.current) return;
        setVerifiedDecision(res.decision);
        if (res.decision !== 'ELIGIBLE') {
          setVerifiedReasons(report.reasons || []);
          setVerifiedChecks(report.checks || []);
          setServerOffer(null);
          return;
        }
        if (res.offer) {
          setServerOffer({
            allowedTenures: res.offer.allowedTenures,
            monthlyCost: res.offer.monthlyCost,
            totalCost: res.offer.totalCost,
            totalToRepay: res.offer.totalToRepay,
            interestRateMonthly: res.offer.interestRateMonthly,
            skimRatePercent: res.offer.skimRatePercent,
            tenureMonths: res.offer.tenureMonths,
          });
          setSelectedAmount(res.offer.selectedAmount);
          setAmountInputText(String(res.offer.selectedAmount));
          setSelectedTenure(res.offer.tenureMonths);
          onOfferChanged?.({
            amount: res.offer.selectedAmount,
            tenureMonths: res.offer.tenureMonths,
            interestRateMonthly: res.offer.interestRateMonthly,
            skimRatePercent: res.offer.skimRatePercent,
          });
        }
      } catch (err) {
        if (requestId !== offerRequestIdRef.current) return;
        const details = err instanceof Error && 'details' in err
          ? (err as Error & { details?: { decision?: typeof decision; reasons?: string[]; checks?: typeof report.checks } }).details
          : undefined;
        if (details?.decision && details.decision !== 'ELIGIBLE') {
          setVerifiedDecision(details.decision);
          setVerifiedReasons(details.reasons || []);
          setVerifiedChecks(details.checks || []);
        } else {
          setVerificationError(true);
        }
      } finally {
        if (requestId === offerRequestIdRef.current) {
          setIsUpdating(false);
        }
      }
    },
    [verifiedDecision, maxLimit, onOfferChanged, report]
  );

  useEffect(
    () => () => {
      offerRequestIdRef.current += 1;
    },
    []
  );

  useEffect(() => {
    if (verifiedDecision === 'ELIGIBLE' && maxLimit > 0) {
      void syncWithServer(selectedAmount, initialOfferOverride?.tenureMonths);
    }
    // Only run on mount or report change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.reportId, maxLimit, verifiedDecision]);

  const fallbackMinTenure = useMemo(
    () =>
      estimateProjectedRepaymentMonths(
        selectedAmount,
        report.avgMonthlyIncome,
        report.interestRate || 1.15,
        report.skimRatePercent || 6,
        120
      ),
    [report.avgMonthlyIncome, report.interestRate, report.skimRatePercent, selectedAmount]
  );

  const fallbackAllowedTenures = useMemo(() => {
    const standard = [3, 6, 9, 12, 18, 24, 36, 48, 60];
    return Array.from(
      new Set([
        fallbackMinTenure,
        ...standard.filter((m) =>
          projectedSkimsCoverRepayment(
            selectedAmount,
            report.avgMonthlyIncome,
            report.skimRatePercent || 6,
            report.interestRate || 1.15,
            m
          )
        ),
      ])
    )
      .filter((m) => m >= fallbackMinTenure && m <= 120)
      .sort((a, b) => a - b)
      .slice(0, 5);
  }, [fallbackMinTenure, report.avgMonthlyIncome, report.interestRate, report.skimRatePercent, selectedAmount]);

  const effectiveInterestRate = serverOffer?.interestRateMonthly ?? (report.interestRate || 1.15);
  const effectiveSkimRate = serverOffer?.skimRatePercent ?? (report.skimRatePercent || 6);
  const effectiveTenure = serverOffer?.tenureMonths ?? Math.max(fallbackMinTenure, selectedTenure);
  const allowedTenures = serverOffer?.allowedTenures ?? fallbackAllowedTenures;

  const fallbackTotals = calculateLoanRepaymentTotals(
    selectedAmount,
    effectiveInterestRate,
    effectiveTenure
  );
  const monthlyCostRupees = serverOffer?.monthlyCost ?? fallbackTotals.monthlyInterest;
  const totalCostRupees = serverOffer?.totalCost ?? fallbackTotals.totalInterest;
  const totalToRepayRupees = serverOffer?.totalToRepay ?? fallbackTotals.totalRepayable;

  const skimOn100 = Math.round(effectiveSkimRate * 10) / 10;
  const keepOn100 = Math.max(0, Math.round((100 - skimOn100) * 10) / 10);
  const slowWeek = computeSlowWeekComparison(
    report.avgMonthlyIncome,
    effectiveSkimRate,
    totalToRepayRupees,
    effectiveTenure
  );

  const handleAmountStep = (nextRaw: number) => {
    const next = clampOfferAmount(nextRaw, minLimit, maxLimit, OFFER_STEP);
    setSelectedAmount(next);
    setAmountInputText(String(next));
    const minNeededForNext = estimateProjectedRepaymentMonths(
      next,
      report.avgMonthlyIncome,
      effectiveInterestRate,
      effectiveSkimRate,
      120
    );
    const nextTenure = Math.max(minNeededForNext, selectedTenure);
    setSelectedTenure(nextTenure);
    setServerOffer(null);
    onOfferChanged?.({
      amount: next,
      tenureMonths: nextTenure,
      interestRateMonthly: effectiveInterestRate,
      skimRatePercent: effectiveSkimRate,
    });
    void syncWithServer(next, nextTenure);
  };

  const handleTenurePick = (months: number) => {
    setSelectedTenure(months);
    setServerOffer(null);
    onOfferChanged?.({
      amount: selectedAmount,
      tenureMonths: months,
      interestRateMonthly: effectiveInterestRate,
      skimRatePercent: effectiveSkimRate,
    });
    void syncWithServer(selectedAmount, months);
  };

  // Not-eligible states: respectful card showing failed checks + improvements + Try another record
  if (verifiedDecision !== 'ELIGIBLE') {
    const isNeedsMoreData = verifiedDecision === 'NEEDS_MORE_DATA';
    const title = t(lang, 'offer.notYetTitle');
    const body = t(lang, isNeedsMoreData ? 'offer.needsMoreDataBody' : 'offer.notYetBody');
    const failedChecks = verifiedChecks.filter((c) => !c.passed);

    return (
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={title}
          subtitle={body}
          icon={<Clock className="h-6 w-6" strokeWidth={2} />}
        />

        <div className="simple-card space-y-3 border-[var(--simple-warn)]">
          <div className="flex items-center gap-2.5 text-[var(--simple-warn)]">
            <Clock aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            <h2 className="text-[20px] font-extrabold">{t(lang, 'offer.declineFailedTitle')}</h2>
          </div>
          <p className="text-[17px] font-semibold text-[var(--simple-ink)]">{body}</p>

          <ul className="space-y-2.5 pt-1">
            {(failedChecks.length > 0
              ? failedChecks.map((c) => ({
                  code: c.code,
                  actual: c.actual,
                  required: c.required,
                }))
              : verifiedReasons.map((code) => ({
                  code,
                  actual: undefined as number | undefined,
                  required: undefined as number | undefined,
                }))
            ).map((item) => {
              const mapping = REASON_UI_MAP[item.code];
              if (!mapping) return null;
              const Icon = mapping.Icon;
              const reasonText = t(lang, mapping.reasonKey);
              const fixText = t(lang, mapping.fixKey);
              const metricText =
                item.actual !== undefined && item.required !== undefined
                  ? `${t(lang, 'health.checkYourValue', {
                      value: formatEligibilityMetric(item.code, item.actual),
                    })} · ${t(lang, 'health.checkRequiredValue', {
                      value: formatEligibilityMetric(item.code, item.required),
                    })}`
                  : '';
              const spoken = `${reasonText} ${metricText} ${fixText}`;
              return (
                <li key={item.code}>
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
                      <Icon className="h-6 w-6" strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block text-[17px] font-bold leading-snug">{reasonText}</span>
                      {metricText && (
                        <span className="block text-[13px] font-bold text-[var(--simple-warn)]">
                          {metricText}
                        </span>
                      )}
                      <span className="block text-[14px] font-semibold leading-snug text-[var(--simple-ink-muted)]">
                        {fixText}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <BottomActionBar
          primary={{
            icon: <FileUp className="h-6 w-6" strokeWidth={2} />,
            label: t(lang, 'offer.uploadBetterRecord'),
            spokenLabel: t(lang, 'offer.uploadBetterRecord'),
            onClick: onTryAnotherRecord,
          }}
          secondary={{
            label: t(lang, 'common.back'),
            spokenLabel: t(lang, 'common.back'),
            onClick: onBack,
          }}
        />
      </section>
    );
  }

  return (
    <section className="flex flex-1 flex-col gap-4">
      {/* 1. Hero Card: You can borrow up to + Pre-approved line */}
      <ScreenHeroBand
        title={t(lang, 'offer.borrowUpTo')}
        subtitle={t(lang, 'offer.preApprovedLine')}
        icon={<Coins className="h-6 w-6" strokeWidth={2} />}
      />

      {/* Pre-Approved Limit Card */}
      <div className="simple-card space-y-4">
        {verificationError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--simple-warn)] bg-[var(--simple-amber-bg)] px-3 py-2 text-[14px] font-semibold text-[var(--simple-amber-ink)]">
            <span>{t(lang, 'error.generic')}</span>
            <button
              type="button"
              onClick={() => void syncWithServer(selectedAmount, selectedTenure)}
              className="rounded-lg px-2 py-1 font-extrabold underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              {t(lang, 'common.tryAgain')}
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[14px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.preApprovedLine')}
            </p>
            <div className="mt-1">
              <RupeeAmount amount={maxLimit} size="xl" showCoinIcon />
            </div>
          </div>
          <span className="rounded-full border border-[var(--simple-success)] bg-[var(--simple-green-bg)] px-3 py-1 text-[13px] font-extrabold text-[var(--simple-success)]">
            {t(lang, 'review.lenderLine')}
          </span>
        </div>

        {/* 2. Amount Selector: -5,000, +5,000, slider, text input */}
        <div className="space-y-3 border-t border-[var(--simple-border)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="simple-offer-amount-input"
              className="text-[16px] font-extrabold text-[var(--simple-ink)]"
            >
              {t(lang, 'offer.chooseAmount')}
            </label>
            {isUpdating && (
              <span className="text-[13px] font-bold text-[var(--simple-brand)]">
                {t(lang, 'offer.updatingTerms')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
            <button
              type="button"
              disabled={selectedAmount <= minLimit}
              onClick={() => handleAmountStep(selectedAmount - OFFER_STEP)}
              aria-label={t(lang, 'offer.stepMinus')}
              className="inline-flex h-14 min-w-[56px] cursor-pointer items-center justify-center rounded-xl border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-3 text-[16px] font-extrabold text-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-5 w-5" />
            </button>

            <input
              id="simple-offer-amount-input"
              type="text"
              inputMode="numeric"
              aria-label={t(lang, 'offer.amountInputLabel')}
              value={amountInputText}
              onChange={(e) => setAmountInputText(e.target.value.replace(/\D/g, ''))}
              onBlur={() => {
                const parsedNum = Number(amountInputText);
                handleAmountStep(parsedNum || selectedAmount);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const parsedNum = Number(amountInputText);
                  handleAmountStep(parsedNum || selectedAmount);
                }
              }}
              className="simple-tap-target simple-amount w-full rounded-xl border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-3 py-2 text-center text-[22px] font-extrabold text-[var(--simple-ink)]"
            />

            <button
              type="button"
              disabled={selectedAmount >= maxLimit}
              onClick={() => handleAmountStep(selectedAmount + OFFER_STEP)}
              aria-label={t(lang, 'offer.stepPlus')}
              className="inline-flex h-14 min-w-[56px] cursor-pointer items-center justify-center rounded-xl border border-[var(--simple-border-strong)] bg-[var(--simple-surface-alt)] px-3 text-[16px] font-extrabold text-[var(--simple-ink)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          <input
            type="range"
            aria-label={t(lang, 'offer.chooseAmount')}
            min={minLimit}
            max={maxLimit}
            step={OFFER_STEP}
            value={selectedAmount}
            onChange={(e) => handleAmountStep(Number(e.target.value))}
            className="h-3 w-full cursor-pointer accent-[var(--simple-brand)]"
          />

          <div className="flex justify-between text-[13px] font-bold text-[var(--simple-ink-muted)]">
            <span>{formatSimpleRupees(minLimit)}</span>
            <span>{formatSimpleRupees(maxLimit)}</span>
          </div>
        </div>

        {/* 3. Allowed Tenure Chips */}
        <div className="space-y-2 border-t border-[var(--simple-border)] pt-3">
          <p className="text-[16px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'offer.tenureLabel')}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {allowedTenures.map((months) => {
              const active = effectiveTenure === months;
              return (
                <button
                  key={months}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleTenurePick(months)}
                  className={`min-h-[48px] w-full cursor-pointer rounded-xl border px-3 py-2 text-[16px] font-extrabold ${
                    active
                      ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                      : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
                  }`}
                >
                  {months} mo
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Live Server-Computed Cost Breakdown Card */}
      <div className="simple-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'offer.breakdownTitle')}
          </h2>
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center px-1 text-[14px] font-bold text-[var(--simple-brand)] underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          >
            {t(lang, 'offer.seeFormula')}
          </button>
        </div>

        {showFormula && (
          <p className="rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3 py-2 text-[14px] font-semibold text-[var(--simple-ink)]">
            {t(lang, 'offer.formulaLine', {
              rate: effectiveInterestRate,
              months: effectiveTenure,
            })}
          </p>
        )}

        <dl className="space-y-2 text-[16px]">
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.breakdownAmount')}
            </dt>
            <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">
              {formatSimpleRupees(selectedAmount)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.breakdownMonthlyCost', { rate: effectiveInterestRate })}
            </dt>
            <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">
              {formatSimpleRupees(monthlyCostRupees)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.breakdownTotalCost')}
            </dt>
            <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">
              {formatSimpleRupees(totalCostRupees)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-[var(--simple-border)] pt-2">
            <dt className="font-extrabold text-[var(--simple-ink)]">
              {t(lang, 'offer.breakdownTotalRepay')}
            </dt>
            <dd className="simple-amount text-[18px] font-extrabold text-[var(--simple-ink)]">
              {formatSimpleRupees(totalToRepayRupees)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="font-semibold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.breakdownSkim')}
            </dt>
            <dd className="font-extrabold text-[var(--simple-brand)]">{skimOn100}%</dd>
          </div>
        </dl>
      </div>

      {/* 5. How Repayment Works Card + Slow Week Illustrative Comparison */}
      <div className="simple-card space-y-3">
        <h2 className="text-[18px] font-extrabold text-[var(--simple-ink)]">
          {t(lang, 'offer.howRepayTitle')}
        </h2>

        <div className="space-y-2 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-3.5">
          <div className="flex items-start gap-2.5">
            <Coins aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[var(--simple-brand)]" />
            <p className="text-[16px] font-bold leading-snug text-[var(--simple-ink)]">
              {t(lang, 'offer.saleExample', {
                skim: skimOn100,
                keep: keepOn100,
              })}
            </p>
          </div>
          <div
            aria-hidden="true"
            className="flex h-3 w-full overflow-hidden rounded-full border border-[var(--simple-border)] bg-white"
          >
            <div
              className="bg-[var(--simple-brand)]"
              style={{ width: `${Math.max(4, Math.min(100, skimOn100))}%` }}
            />
            <div
              className="bg-[var(--simple-accent)]"
              style={{ width: `${Math.max(0, 100 - Math.max(4, Math.min(100, skimOn100)))}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-amber-bg)] p-3.5">
          <p className="text-[16px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'offer.slowWeekTitle')}
          </p>
          <p className="text-[13px] font-bold text-[var(--simple-ink-muted)]">
            {t(lang, 'offer.slowWeekNote', {
              weekly: formatSimpleRupees(slowWeek.avgWeeklySales),
            })}
          </p>
          <p className="text-[14px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'offer.slowWeekHalf', {
              half: formatSimpleRupees(slowWeek.slowWeekSales),
            })}
          </p>
          <div className="grid grid-cols-1 gap-1.5 text-[15px] font-bold sm:grid-cols-2">
            <span className="rounded-xl bg-[var(--simple-surface)] px-3 py-2 text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.slowWeekFixed', {
                amount: formatSimpleRupees(slowWeek.fixedWeeklyEmi),
              })}
            </span>
            <span className="rounded-xl bg-[var(--simple-green-bg)] px-3 py-2 text-[var(--simple-success)]">
              {t(lang, 'offer.slowWeekYours', {
                amount: formatSimpleRupees(slowWeek.planSlowWeekPayment),
              })}
            </span>
          </div>
        </div>

        <BigButton
          icon={<FileText className="h-5 w-5" />}
          label={t(lang, 'offer.summaryButton')}
          spokenLabel={t(lang, 'offer.summaryButton')}
          variant="secondary"
          onClick={() => setShowSummarySheet(true)}
        />

        <SpeakButton
          label={t(lang, 'header.listenAgain')}
          spokenLabel={t(lang, 'offer.spokenSummary', {
            amount: formatSimpleRupees(selectedAmount),
            skim: skimOn100,
            keep: keepOn100,
          })}
          onClick={() => {
            simpleSpeech.unlock();
            void simpleSpeech.speak(
              t(lang, 'offer.spokenSummary', {
                amount: formatSimpleRupees(selectedAmount),
                skim: skimOn100,
                keep: keepOn100,
              }),
              lang
            );
          }}
          className="w-full"
        />
      </div>

      {/* 6. Loan Summary Bottom Sheet */}
      {showSummarySheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="simple-offer-summary-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--simple-ink)]/50 p-3 sm:items-center"
        >
          <div className="max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-3xl border border-[var(--simple-border)] bg-[var(--simple-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="simple-offer-summary-title" className="text-[20px] font-extrabold text-[var(--simple-ink)]">
                {t(lang, 'offer.summarySheetTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowSummarySheet(false)}
                aria-label={t(lang, 'common.close')}
                className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--simple-border)] text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="space-y-2 text-[15px]">
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-[var(--simple-ink-muted)]">{t(lang, 'offer.breakdownAmount')}</dt>
                <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">{formatSimpleRupees(selectedAmount)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-[var(--simple-ink-muted)]">{t(lang, 'offer.tenureLabel')}</dt>
                <dd className="font-extrabold text-[var(--simple-ink)]">{effectiveTenure} mo</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-[var(--simple-ink-muted)]">{t(lang, 'offer.breakdownTotalCost')}</dt>
                <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">{formatSimpleRupees(totalCostRupees)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-[var(--simple-ink-muted)]">{t(lang, 'offer.breakdownTotalRepay')}</dt>
                <dd className="simple-amount font-extrabold text-[var(--simple-ink)]">{formatSimpleRupees(totalToRepayRupees)}</dd>
              </div>
            </dl>

            <ul className="space-y-2 border-t border-[var(--simple-border)] pt-3 text-[15px] font-semibold text-[var(--simple-ink)]">
              <li className="flex items-start gap-2">
                <Percent aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--simple-brand)]" />
                <span>{t(lang, 'offer.detailHowRepaid', { skim: skimOn100 })}</span>
              </li>
              <li className="flex items-start gap-2">
                <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--simple-brand)]" />
                <span>{t(lang, 'offer.detailSlowWeek')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--simple-success)]" />
                <span>{t(lang, 'offer.detailEarly')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Building2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--simple-brand)]" />
                <span>{t(lang, 'offer.detailLender')}: {t(lang, 'review.lenderLine')}</span>
              </li>
            </ul>

            <BigButton
              icon={<X className="h-5 w-5" />}
              label={t(lang, 'common.close')}
              spokenLabel={t(lang, 'common.close')}
              variant="secondary"
              onClick={() => setShowSummarySheet(false)}
            />
          </div>
        </div>
      )}

      <BottomActionBar
        primary={{
          icon: <Check className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'offer.accept'),
          spokenLabel: t(lang, 'offer.accept'),
          onClick: onAcceptOffer,
          disabled: isUpdating || verificationError,
        }}
        secondary={{
          label: t(lang, 'offer.notNow'),
          spokenLabel: t(lang, 'offer.notNow'),
          onClick: onBack,
        }}
      />
    </section>
  );
};
