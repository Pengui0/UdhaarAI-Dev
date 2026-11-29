import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Info,
  Volume2,
  Wallet,
} from 'lucide-react';
import type { ActiveLoan, LanguageCode, SkimEvent } from '../../types';
import { ApiServiceError, apiService } from '../../services/api';
import { SoundboxAudioService } from '../../services/soundboxAudio';
import { formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { ErrorCard } from '../components/ErrorCard';
import { MoneyBar } from '../components/MoneyBar';
import { RupeeAmount } from '../components/RupeeAmount';

const PRESET_PAYMENTS = [150, 500, 1200] as const;

export interface RepaymentScreenSimpleProps {
  lang: LanguageCode;
  activeLoan: ActiveLoan;
  onUpdateLoan: (loan: ActiveLoan) => void;
  onRecoverLoan: () => void;
  onBack: () => void;
}

export const RepaymentScreenSimple: React.FC<RepaymentScreenSimpleProps> = ({
  lang,
  activeLoan,
  onUpdateLoan,
  onRecoverLoan,
  onBack,
}) => {
  const [isPaying, setIsPaying] = useState(false);
  const [lastResult, setLastResult] = useState<SkimEvent | null>(null);
  const [errorState, setErrorState] = useState<{
    message: string;
    needsNewLoan: boolean;
  } | null>(null);
  const lastPresetRef = useRef<number>(500);
  const activeLoanRef = useRef(activeLoan);
  activeLoanRef.current = activeLoan;

  const totalRepayable = Math.max(1, Number(activeLoan.totalRepayable) || 1);
  const amountRepaid = Math.max(0, Number(activeLoan.amountRepaid) || 0);
  const outstandingBalance = Math.max(0, Number(activeLoan.outstandingBalance) || 0);
  const paidPercent = Math.min(100, Math.max(0, Math.round((amountRepaid / totalRepayable) * 100)));
  const isSettled = activeLoan.status === 'SETTLED' || outstandingBalance <= 0;

  const formatSaleSentence = (event: SkimEvent) =>
    t(lang, 'repay.saleResult', {
      sale: formatSimpleRupees(event.paymentAmount),
      skim: formatSimpleRupees(event.skimAmount),
      keep: formatSimpleRupees(event.netSettlement),
    });

  const handlePresetPayment = async (amount: number) => {
    if (isPaying) return;
    lastPresetRef.current = amount;
    setErrorState(null);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const msg = t(lang, 'error.offlinePayment');
      setErrorState({ message: msg, needsNewLoan: false });
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
      return;
    }

    const current = activeLoanRef.current;
    setIsPaying(true);

    try {
      const result = await apiService.processSkimPayment(
        current.id,
        'Customer QR',
        'customer@upi',
        amount,
        current.skimPercentage,
        false,
        lang,
        current.dbLoanId,
        'AUTO_SKIM'
      );

      const { skimEvent } = result;
      const updatedLoan: ActiveLoan = {
        ...current,
        amountRepaid: Number(result.loan.amountRepaid),
        outstandingBalance: Number(result.loan.outstandingBalance),
        status: result.loan.status,
        skimHistory: [skimEvent, ...current.skimHistory],
      };

      onUpdateLoan(updatedLoan);
      setLastResult(skimEvent);

      if (simpleSpeech.audioUnlocked) {
        void SoundboxAudioService.playChime().then(() =>
          simpleSpeech.speak(formatSaleSentence(skimEvent), lang)
        );
      }
    } catch (err: unknown) {
      const apiErr = err instanceof ApiServiceError ? err : null;
      const isExpiredOrMissing =
        apiErr?.code === 'DEMO_LOAN_EXPIRED' ||
        apiErr?.code === 'LOAN_NOT_FOUND' ||
        current.dbLoanId === undefined;

      const msg =
        apiErr?.code === 'DEMO_LOAN_EXPIRED'
          ? t(lang, 'error.loanExpired')
          : apiErr?.code === 'LOAN_NOT_FOUND'
            ? t(lang, 'error.loanNotFound')
            : !apiErr?.code
              ? t(lang, 'error.offlinePayment')
              : t(lang, 'error.paymentFailed');

      setErrorState({ message: msg, needsNewLoan: isExpiredOrMissing });
      if (simpleSpeech.audioUnlocked) {
        void simpleSpeech.speak(msg, lang);
      }
    } finally {
      setIsPaying(false);
    }
  };

  const recentThree = activeLoan.skimHistory.slice(0, 3);

  return (
    <section className="flex flex-1 flex-col gap-4 py-1">
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-4 py-2.5 text-[18px] font-bold text-[var(--simple-amber-ink)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" />
        <span>{t(lang, 'demo.notice')}</span>
      </div>

      <h1 className="simple-headline">{t(lang, 'repay.title')}</h1>

      {/* Paid vs Still to pay bar */}
      <MoneyBar
        label={t(lang, 'repay.stillToPay')}
        amount={outstandingBalance}
        maxAmount={totalRepayable}
        icon={<Wallet className="h-6 w-6" />}
        tone="loan"
        helperText={t(lang, 'repay.paidLabel', {
          amount: formatSimpleRupees(amountRepaid),
        })}
      />

      <div className="space-y-2 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[18px] font-bold text-[var(--simple-ink)]">
          <span>
            {t(lang, 'repay.loanReceived', {
              amount: formatSimpleRupees(activeLoan.disbursedAmount),
            })}
          </span>
          <span>
            {t(lang, 'repay.paidBackFromSale', {
              skim: activeLoan.skimPercentage,
            })}
          </span>
        </div>

        {/* Paid vs Still to pay comparison bar */}
        <div
          aria-hidden="true"
          className="flex h-4 w-full overflow-hidden rounded-full border border-[var(--simple-border)] bg-[var(--simple-surface-alt)]"
        >
          <div
            className="bg-[var(--simple-green-border)]"
            style={{ width: `${paidPercent}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[18px] font-bold text-[var(--simple-ink-muted)]">
          <RupeeAmount amount={amountRepaid} size="md" />
          <RupeeAmount amount={outstandingBalance} size="md" />
        </div>
      </div>

      {isSettled && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] p-4 text-[18px] font-extrabold text-[var(--simple-green-ink)]"
        >
          <CheckCircle2 aria-hidden="true" className="h-7 w-7 shrink-0" />
          <span>{t(lang, 'repay.settled')}</span>
        </div>
      )}

      {errorState && (
        <ErrorCard
          message={errorState.message}
          retryLabel={t(lang, 'common.tryAgain')}
          retrySpokenLabel={t(lang, 'common.tryAgain')}
          backLabel={t(lang, 'common.back')}
          backSpokenLabel={t(lang, 'common.back')}
          onRetry={() => {
            if (errorState.needsNewLoan) {
              onRecoverLoan();
            } else {
              void handlePresetPayment(lastPresetRef.current);
            }
          }}
          onBack={onBack}
        />
      )}

      {/* Three preset buttons for Try a customer payment */}
      {!isSettled && (
        <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-4 shadow-sm">
          <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">
            {t(lang, 'repay.tryPaymentTitle')}
          </h2>

          <div className="flex flex-col gap-3">
            {PRESET_PAYMENTS.map((amount) => {
              const label = t(lang, 'repay.presetAmount', {
                amount: formatSimpleRupees(amount),
              });
              return (
                <BigButton
                  key={amount}
                  icon={<Coins className="h-6 w-6" />}
                  label={label}
                  spokenLabel={label}
                  loading={isPaying && lastPresetRef.current === amount}
                  loadingLabel={t(lang, 'common.pleaseWait')}
                  disabled={isPaying}
                  variant="primary"
                  onClick={() => void handlePresetPayment(amount)}
                />
              );
            })}
          </div>

          {lastResult && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border-2 border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] p-3.5 text-[18px] font-extrabold text-[var(--simple-green-ink)]"
            >
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0" />
              <span>{formatSaleSentence(lastResult)}</span>
            </div>
          )}
        </div>
      )}

      {/* Last three sales */}
      <div className="space-y-2.5 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface)] p-4">
        <h2 className="text-[20px] font-extrabold text-[var(--simple-ink)]">
          {t(lang, 'repay.lastThreeSales')}
        </h2>

        {recentThree.length === 0 ? (
          <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
            {t(lang, 'repay.noSalesYet')}
          </p>
        ) : (
          <div className="space-y-2">
            {recentThree.map((event) => {
              const line = formatSaleSentence(event);
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => {
                    simpleSpeech.unlock();
                    void simpleSpeech.speak(line, lang);
                  }}
                  aria-label={line}
                  className="simple-tap-target flex w-full items-center gap-3 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-3 text-left text-[18px] font-bold text-[var(--simple-ink)] hover:border-[var(--simple-primary)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer"
                >
                  <Volume2
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 text-[var(--simple-primary)]"
                  />
                  <span>{line}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <BigButton
        icon={<ArrowLeft className="h-6 w-6" />}
        label={t(lang, 'common.back')}
        spokenLabel={t(lang, 'common.back')}
        variant="secondary"
        onClick={onBack}
      />
    </section>
  );
};
