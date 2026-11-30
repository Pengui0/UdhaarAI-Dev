import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  Download,
  IndianRupee,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { ActiveLoan, LanguageCode, UPITransaction } from '../../types';
import { ApiServiceError, apiService } from '../../services/api';
import { formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { BottomActionBar } from '../components/BottomActionBar';
import { ErrorCard } from '../components/ErrorCard';
import { RupeeAmount } from '../components/RupeeAmount';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { SpeakButton } from '../components/SpeakButton';
import {
  buildRepaymentStatementHtml,
  downloadPrintableHtml,
} from '../utils/printableHtml';

export interface RepaymentScreenSimpleProps {
  lang: LanguageCode;
  activeLoan: ActiveLoan;
  reportTransactions?: UPITransaction[];
  onUpdateLoan: (loan: ActiveLoan) => void;
  onRecoverLoan: () => void;
  onBack: () => void;
}

interface PreviewRow {
  id: string;
  date: string;
  counterparty: string;
  saleAmount: number;
  shareTaken: number;
  balanceAfter: number;
}

interface PreviewProjection {
  averageDailyCredits: number;
  expectedMonthlyShare: number;
  expectedMonths: number | null;
  bestCaseMonths: number | null;
  slowCaseMonths: number | null;
}

const EXTRA_PRESETS = [500, 1000, 2500] as const;

export const RepaymentScreenSimple: React.FC<RepaymentScreenSimpleProps> = ({
  lang,
  activeLoan,
  reportTransactions,
  onUpdateLoan,
  onRecoverLoan,
  onBack,
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [expiredDemo, setExpiredDemo] = useState(false);

  const [last30Rows, setLast30Rows] = useState<PreviewRow[]>([]);
  const [projection, setProjection] = useState<PreviewProjection | null>(null);
  const [nextReviewDate, setNextReviewDate] = useState<string>('');

  const [showExtraSheet, setShowExtraSheet] = useState(false);
  const [customExtraInput, setCustomExtraInput] = useState('1000');
  const [showCloseSheet, setShowCloseSheet] = useState(false);

  const totalRepayable = Number(activeLoan.totalRepayable) || 1;
  const amountRepaid = Number(activeLoan.amountRepaid) || 0;
  const outstandingBalance = Math.max(0, Number(activeLoan.outstandingBalance) || 0);
  const progressPct = Math.min(100, Math.max(0, (amountRepaid / totalRepayable) * 100));
  const isSettled = activeLoan.status === 'SETTLED' || outstandingBalance <= 0;
  const skimPctRounded = Math.round((Number(activeLoan.skimPercentage) || 0) * 10) / 10;

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  const loadPreview = useCallback(async () => {
    setIsLoadingPreview(true);
    try {
      const preview = await apiService.previewRepaymentLedger({
        loanId: activeLoan.id,
        dbLoanId: activeLoan.dbLoanId,
        totalRepayable: activeLoan.totalRepayable,
        outstandingBalance: activeLoan.outstandingBalance,
        skimPercentage: activeLoan.skimPercentage,
        transactions: reportTransactions?.map((tx) => ({
          id: tx.id,
          date: String(tx.timestamp || '').slice(0, 10),
          direction: tx.direction === 'INFLOW' ? ('CREDIT' as const) : ('DEBIT' as const),
          amount: tx.amount,
          counterparty: tx.counterparty,
          memo: tx.memo,
        })).filter((tx) => /^\d{4}-\d{2}-\d{2}$/.test(tx.date)),
      });
      setLast30Rows(preview.rows);
      setProjection(preview.projection);
      setNextReviewDate(preview.nextReviewDate);
    } catch {
      // Non-fatal fallback: keep empty ledger table until retry
    } finally {
      setIsLoadingPreview(false);
    }
  }, [
    activeLoan.dbLoanId,
    activeLoan.id,
    activeLoan.outstandingBalance,
    activeLoan.skimPercentage,
    activeLoan.totalRepayable,
    reportTransactions,
  ]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const applyExtraPayment = async (rawAmount: number) => {
    if (isBusy || isSettled) return;
    const cleanAmount = Math.round(Number(rawAmount) * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      setErrorMessage(t(lang, 'error.paymentFailed'));
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setExpiredDemo(false);
    setIsBusy(true);

    try {
      const res = await apiService.makeExtraRepayment(
        activeLoan.id,
        cleanAmount,
        activeLoan.dbLoanId
      );
      const updated: ActiveLoan = {
        ...activeLoan,
        amountRepaid: Number(res.loan.amountRepaid),
        outstandingBalance: Math.max(0, Number(res.loan.outstandingBalance)),
        status: res.loan.status,
        skimHistory: [res.skimEvent, ...activeLoan.skimHistory],
      };
      onUpdateLoan(updated);
      setShowExtraSheet(false);

      const paidFmt = formatSimpleRupees(res.skimEvent.skimAmount);
      const msg = t(lang, 'repay.extraSuccess', { amount: paidFmt });
      setStatusMessage(msg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } catch (err: unknown) {
      if (err instanceof ApiServiceError && err.code === 'DEMO_LOAN_EXPIRED') {
        setExpiredDemo(true);
      }
      const msg = t(lang, 'error.paymentFailed');
      setErrorMessage(msg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmCloseEarly = async () => {
    if (isBusy || isSettled) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setExpiredDemo(false);
    setIsBusy(true);

    try {
      const res = await apiService.closeLoanEarly(activeLoan.id, activeLoan.dbLoanId);
      const updated: ActiveLoan = {
        ...activeLoan,
        amountRepaid: Number(res.loan.amountRepaid),
        outstandingBalance: 0,
        status: 'SETTLED',
        skimHistory: [res.skimEvent, ...activeLoan.skimHistory],
      };
      onUpdateLoan(updated);
      setShowCloseSheet(false);

      const settledMsg = t(lang, 'repay.settled');
      setStatusMessage(settledMsg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(settledMsg, lang);
      }
    } catch (err: unknown) {
      if (err instanceof ApiServiceError && err.code === 'DEMO_LOAN_EXPIRED') {
        setExpiredDemo(true);
      }
      const msg = t(lang, 'error.paymentFailed');
      setErrorMessage(msg);
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadStatement = () => {
    const html = buildRepaymentStatementHtml({
      refNumber: activeLoan.id,
      disbursedDate: activeLoan.disbursedDate,
      nextReviewDate: nextReviewDate || '-',
      merchantName: activeLoan.merchantName,
      totalRepayable: activeLoan.totalRepayable,
      amountRepaid,
      outstandingBalance,
      skimPercentage: skimPctRounded,
      actions: activeLoan.skimHistory.map((ev) => ({
        date: ev.timestamp,
        label: ev.customerName,
        amount: ev.paymentAmount,
        applied: ev.skimAmount,
        balanceAfter: ev.loanBalanceAfter,
      })),
      recentSalesRows: last30Rows,
      labels: {
        title: t(lang, 'repay.printTitle'),
        refLabel: t(lang, 'review.refNumberLabel'),
        stillToPayLabel: t(lang, 'repay.stillToPay'),
        paidLabel: t(lang, 'repay.paidLabel', { amount: '' }).replace(/:\s*$/, ''),
        totalLabel: t(lang, 'offer.breakdownTotalRepay'),
        nextReviewLabel: t(lang, 'repay.nextReviewDate', { date: '' }).replace(/:\s*$/, ''),
        shareLabel: t(lang, 'offer.breakdownSkim'),
        recordedTitle: t(lang, 'repay.recordedPaymentsTitle'),
        last30Title: t(lang, 'repay.last30Title'),
        dateCol: t(lang, 'repay.colDate'),
        noteCol: t(lang, 'shop.title'),
        saleCol: t(lang, 'repay.colSale'),
        shareCol: t(lang, 'repay.colShare'),
        balanceCol: t(lang, 'repay.colBalance'),
        printBtn: t(lang, 'review.printSummary'),
      },
    });
    downloadPrintableHtml(`repayment-statement-${activeLoan.id}.html`, html);
  };

  const heroSubtitle = nextReviewDate
    ? t(lang, 'repay.nextReviewDate', { date: nextReviewDate })
    : t(lang, 'repay.paidBackFromSale', { skim: skimPctRounded });

  return (
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={t(lang, 'repay.title')}
        subtitle={heroSubtitle}
        icon={<Wallet className="h-6 w-6" strokeWidth={2} />}
      />

      {/* 1. Top hero card: Still to pay, paid so far, progress ring, next review date */}
      <div className="simple-card simple-print-sheet relative z-10 -mt-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'repay.stillToPay')}
            </div>
            <RupeeAmount amount={outstandingBalance} size="xl" />
          </div>

          <div
            aria-label={`${Math.round(progressPct)}%`}
            className="relative flex h-16 w-16 shrink-0 items-center justify-center"
          >
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="var(--simple-border)"
                strokeWidth="6"
              />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="var(--simple-brand)"
                strokeWidth="6"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
              />
            </svg>
            <span className="simple-amount absolute text-[13px] font-extrabold text-[var(--simple-ink)]">
              {Math.round(progressPct)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--simple-border)] pt-3 text-[15px] font-bold">
          <span className="text-[var(--simple-success)]">
            {t(lang, 'repay.paidLabel', {
              amount: formatSimpleRupees(amountRepaid),
            })}
          </span>
          {nextReviewDate && (
            <span className="inline-flex items-center gap-1.5 text-[14px] text-[var(--simple-ink-muted)]">
              <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{t(lang, 'repay.nextReviewDate', { date: nextReviewDate })}</span>
            </span>
          )}
        </div>
      </div>

      {/* Settled / Status banner */}
      {(isSettled || statusMessage) && (
        <div
          role="status"
          aria-live="polite"
          className="simple-card flex items-start gap-3 border-[var(--simple-success)] bg-[var(--simple-green-bg)]"
        >
          <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[var(--simple-success)]" />
          <p className="text-[17px] font-bold leading-snug text-[var(--simple-green-ink)]">
            {isSettled ? t(lang, 'repay.settled') : statusMessage}
          </p>
        </div>
      )}

      {errorMessage && (
        <ErrorCard
          message={errorMessage}
          retryLabel={expiredDemo ? t(lang, 'offer.title') : t(lang, 'common.tryAgain')}
          retrySpokenLabel={expiredDemo ? t(lang, 'offer.title') : t(lang, 'common.tryAgain')}
          backLabel={t(lang, 'common.back')}
          backSpokenLabel={t(lang, 'common.back')}
          onRetry={() => {
            if (expiredDemo) {
              onRecoverLoan();
            } else {
              setErrorMessage(null);
            }
          }}
          onBack={onBack}
        />
      )}

      {/* 2. How you pay (plain 2-line explanation + current share %) */}
      <div className="simple-card space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'repay.howYouPayTitle')}
          </h2>
          <span className="simple-amount rounded-full border border-[var(--simple-brand)] bg-[var(--simple-surface-alt)] px-3 py-1 text-[15px] font-extrabold text-[var(--simple-brand-dark)]">
            {skimPctRounded}%
          </span>
        </div>
        <p className="text-[16px] font-semibold leading-snug text-[var(--simple-ink-muted)]">
          {t(lang, 'repay.howYouPayLine1')}
        </p>
        <p className="text-[16px] font-bold text-[var(--simple-ink)]">
          {t(lang, 'repay.howYouPayLine2', { skim: skimPctRounded })}
        </p>
      </div>

      {/* 3. Projection card: expected months, best case, slow case */}
      <div className="simple-card space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp aria-hidden="true" className="h-5 w-5 text-[var(--simple-brand)]" />
          <h2 className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'repay.projectionTitle')}
          </h2>
        </div>

        {isLoadingPreview ? (
          <p className="text-[15px] font-semibold text-[var(--simple-ink-muted)]">
            {t(lang, 'repay.loadingLedger')}
          </p>
        ) : projection && projection.expectedMonths !== null ? (
          <div className="space-y-2.5">
            <div className="rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-4 py-3 text-[17px] font-bold text-[var(--simple-ink)]">
              {t(lang, 'repay.expectedMonths', { months: projection.expectedMonths })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] px-3 py-2.5 text-[15px] font-bold text-[var(--simple-green-ink)]">
                {t(lang, 'repay.bestCase', { months: projection.bestCaseMonths ?? projection.expectedMonths })}
              </div>
              <div className="rounded-xl border border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-3 py-2.5 text-[15px] font-bold text-[var(--simple-amber-ink)]">
                {t(lang, 'repay.slowCase', { months: projection.slowCaseMonths ?? projection.expectedMonths })}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[15px] font-semibold text-[var(--simple-ink-muted)]">
            {t(lang, 'repay.noProjectionData')}
          </p>
        )}
      </div>

      {/* 4. Action buttons: Pay extra, Close loan early, Download statement */}
      <div className="no-print simple-card space-y-2.5">
        {!isSettled && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <BigButton
              icon={<IndianRupee className="h-6 w-6" strokeWidth={2} />}
              label={t(lang, 'repay.payExtra')}
              spokenLabel={t(lang, 'repay.payExtra')}
              variant="primary"
              disabled={isBusy}
              onClick={() => {
                setErrorMessage(null);
                setShowExtraSheet(true);
              }}
            />
            <BigButton
              icon={<ShieldCheck className="h-6 w-6" strokeWidth={2} />}
              label={t(lang, 'repay.closeEarly')}
              spokenLabel={t(lang, 'repay.closeEarly')}
              variant="secondary"
              disabled={isBusy}
              onClick={() => {
                setErrorMessage(null);
                setShowCloseSheet(true);
              }}
            />
          </div>
        )}
        <BigButton
          icon={<Download className="h-6 w-6" strokeWidth={2} />}
          label={t(lang, 'repay.downloadStatement')}
          spokenLabel={t(lang, 'repay.downloadStatement')}
          variant="secondary"
          onClick={handleDownloadStatement}
        />
      </div>

      {/* 5. Recorded direct payments / closure entries */}
      {activeLoan.skimHistory.length > 0 && (
        <div className="simple-card simple-print-sheet space-y-3">
          <h2 className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'repay.recordedPaymentsTitle')}
          </h2>
          <ul className="divide-y divide-[var(--simple-border)]">
            {activeLoan.skimHistory.map((ev) => (
              <li
                key={ev.id}
                className="flex items-center justify-between gap-3 py-2.5 text-[15px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[var(--simple-ink)]">{ev.customerName}</div>
                  <div className="text-[13px] font-semibold text-[var(--simple-ink-muted)]">
                    {ev.timestamp}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="simple-amount font-extrabold text-[var(--simple-success)]">
                    -{formatSimpleRupees(ev.skimAmount)}
                  </div>
                  <div className="simple-amount text-[13px] font-semibold text-[var(--simple-ink-muted)]">
                    {formatSimpleRupees(ev.loanBalanceAfter)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6. Server-computed last-30-days repayment ledger */}
      <div className="simple-card simple-print-sheet space-y-3">
        <div className="flex items-center gap-2">
          <Coins aria-hidden="true" className="h-5 w-5 text-[var(--simple-brand)]" />
          <h2 className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'repay.last30Title')}
          </h2>
        </div>

        {last30Rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--simple-border)] px-3 py-4 text-center text-[15px] font-semibold text-[var(--simple-ink-muted)]">
            {t(lang, 'repay.noSalesWindow')}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--simple-border)]">
            <table className="w-full border-collapse text-left text-[13px] sm:text-[14px]">
              <thead className="bg-[var(--simple-surface-alt)] text-[var(--simple-ink-muted)]">
                <tr>
                  <th className="px-2.5 py-2 font-bold">{t(lang, 'repay.colDate')}</th>
                  <th className="px-2.5 py-2 text-right font-bold">{t(lang, 'repay.colSale')}</th>
                  <th className="px-2.5 py-2 text-right font-bold">{t(lang, 'repay.colShare')}</th>
                  <th className="px-2.5 py-2 text-right font-bold">{t(lang, 'repay.colBalance')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--simple-border)]">
                {last30Rows.slice(0, 20).map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-2.5 py-2 font-semibold text-[var(--simple-ink)]">
                      {row.date}
                    </td>
                    <td className="simple-amount whitespace-nowrap px-2.5 py-2 text-right text-[var(--simple-ink)]">
                      {formatSimpleRupees(row.saleAmount)}
                    </td>
                    <td className="simple-amount whitespace-nowrap px-2.5 py-2 text-right text-[var(--simple-brand-dark)]">
                      {formatSimpleRupees(row.shareTaken)}
                    </td>
                    <td className="simple-amount whitespace-nowrap px-2.5 py-2 text-right text-[var(--simple-ink)]">
                      {formatSimpleRupees(row.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pay extra sheet */}
      {showExtraSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'repay.extraSheetTitle')}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1B3A]/50 p-3 sm:items-center"
        >
          <div className="simple-card w-full max-w-md space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-extrabold text-[var(--simple-ink)]">
                {t(lang, 'repay.extraSheetTitle')}
              </h2>
              <button
                type="button"
                aria-label={t(lang, 'common.close')}
                onClick={() => setShowExtraSheet(false)}
                className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]"
              >
                <X aria-hidden="true" className="h-6 w-6" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {EXTRA_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setCustomExtraInput(String(amt))}
                  className={`simple-amount min-h-[48px] cursor-pointer rounded-xl border px-3 py-2 text-[16px] font-bold ${
                    Number(customExtraInput) === amt
                      ? 'border-[var(--simple-brand)] bg-[var(--simple-brand)] text-white'
                      : 'border-[var(--simple-border)] bg-[var(--simple-surface-alt)] text-[var(--simple-ink)]'
                  }`}
                >
                  {formatSimpleRupees(amt)}
                </button>
              ))}
            </div>

            <label className="block space-y-1.5">
              <span className="text-[15px] font-bold text-[var(--simple-ink)]">
                {t(lang, 'repay.extraCustomLabel')}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={outstandingBalance}
                value={customExtraInput}
                onChange={(e) => setCustomExtraInput(e.target.value)}
                className="simple-amount min-h-[56px] w-full rounded-2xl border border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-4 text-[20px] font-bold text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-brand)]"
              />
            </label>

            <SpeakButton
              label={t(lang, 'review.readAgain')}
              spokenLabel={t(lang, 'repay.extraSheetTitle')}
              onClick={() => {
                simpleSpeech.unlock();
                void simpleSpeech.speak(t(lang, 'repay.extraSheetTitle'), lang);
              }}
              className="w-full"
            />

            <BigButton
              icon={<CheckCircle2 className="h-6 w-6" strokeWidth={2} />}
              label={t(lang, 'repay.extraApplyBtn')}
              spokenLabel={t(lang, 'repay.extraApplyBtn')}
              loading={isBusy}
              loadingLabel={t(lang, 'common.pleaseWait')}
              disabled={isBusy}
              onClick={() => void applyExtraPayment(Number(customExtraInput))}
            />
          </div>
        </div>
      )}

      {/* Close loan early confirmation sheet */}
      {showCloseSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'repay.closeSheetTitle')}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1B3A]/50 p-3 sm:items-center"
        >
          <div className="simple-card w-full max-w-md space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[20px] font-extrabold text-[var(--simple-ink)]">
                {t(lang, 'repay.closeSheetTitle')}
              </h2>
              <button
                type="button"
                aria-label={t(lang, 'common.close')}
                onClick={() => setShowCloseSheet(false)}
                className="inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]"
              >
                <X aria-hidden="true" className="h-6 w-6" />
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-4 text-center">
              <div className="text-[14px] font-bold text-[var(--simple-ink-muted)]">
                {t(lang, 'repay.closeExactLabel')}
              </div>
              <div className="mt-1">
                <RupeeAmount amount={outstandingBalance} size="xl" />
              </div>
              <p className="mt-2 text-[15px] font-semibold text-[var(--simple-success)]">
                {t(lang, 'repay.closeNoFees')}
              </p>
            </div>

            <BigButton
              icon={<ShieldCheck className="h-6 w-6" strokeWidth={2} />}
              label={t(lang, 'repay.closeConfirmBtn')}
              spokenLabel={t(lang, 'repay.closeConfirmBtn')}
              loading={isBusy}
              loadingLabel={t(lang, 'common.pleaseWait')}
              disabled={isBusy}
              onClick={() => void handleConfirmCloseEarly()}
            />
          </div>
        </div>
      )}

      <BottomActionBar
        secondary={{
          label: t(lang, 'common.back'),
          spokenLabel: t(lang, 'common.back'),
          onClick: () => {
            simpleSpeech.stop();
            onBack();
          },
        }}
      />
    </section>
  );
};
