import React from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Clock,
  Coins,
  FileUp,
  IndianRupee,
  Info,
  Percent,
  Scale,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BigButton } from '../components/BigButton';
import { RupeeAmount } from '../components/RupeeAmount';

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

export interface LoanOfferScreenSimpleProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onAcceptOffer: () => void;
  onTryAnotherRecord: () => void;
  onBack: () => void;
}

export const LoanOfferScreenSimple: React.FC<LoanOfferScreenSimpleProps> = ({
  lang,
  report,
  onAcceptOffer,
  onTryAnotherRecord,
  onBack,
}) => {
  const decision = report.decision ?? (report.eligibleAmount > 0 ? 'ELIGIBLE' : 'NOT_YET');
  const reasons = report.reasons || [];

  const skimRate = Number(report.skimRatePercent) || 0;
  const skimOn100 = Math.round(skimRate * 10) / 10;
  const keepOn100 = Math.max(0, Math.round((100 - skimOn100) * 10) / 10);
  const monthlyCostRupees = Math.round(
    (Number(report.eligibleAmount) || 0) * ((Number(report.interestRate) || 0) / 100)
  );

  if (decision !== 'ELIGIBLE') {
    const isNeedsMoreData = decision === 'NEEDS_MORE_DATA';
    const title = t(lang, 'offer.notYetTitle');
    const body = t(
      lang,
      isNeedsMoreData ? 'offer.needsMoreDataBody' : 'offer.notYetBody'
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
              <h1 className="text-[28px] font-extrabold leading-tight">{title}</h1>
            </div>
            <p className="text-[18px] font-bold">{body}</p>

            {reasons.length > 0 && (
              <ul className="space-y-2.5 pt-1">
                {reasons.map((code) => {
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
            onClick={onTryAnotherRecord}
          />
          <BigButton
            icon={<ArrowLeft className="h-6 w-6" />}
            label={t(lang, 'common.back')}
            spokenLabel={t(lang, 'common.back')}
            variant="secondary"
            onClick={onBack}
          />
        </div>
      </section>
    );
  }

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

        <h1 className="simple-headline">{t(lang, 'offer.title')}</h1>

        <div className="space-y-4 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] p-5 shadow-sm">
          <div>
            <p className="text-[18px] font-bold text-[var(--simple-ink-muted)]">
              {t(lang, 'offer.loanYouCanGet')}
            </p>
            <div className="mt-1">
              <RupeeAmount amount={report.eligibleAmount} size="xl" showCoinIcon />
            </div>
          </div>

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
                style={{
                  width: `${Math.max(0, 100 - Math.max(4, Math.min(100, skimOn100)))}%`,
                }}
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
              <span>
                {t(lang, 'offer.monthlyCostAmount', {
                  amount: formatSimpleRupees(monthlyCostRupees),
                  rate: report.interestRate,
                })}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Building2 aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'offer.lenderLine')}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 pt-1">
        <BigButton
          icon={<Check className="h-6 w-6" />}
          label={t(lang, 'offer.accept')}
          spokenLabel={t(lang, 'offer.accept')}
          variant="primary"
          onClick={onAcceptOffer}
        />
        <BigButton
          icon={<X className="h-6 w-6" />}
          label={t(lang, 'offer.notNow')}
          spokenLabel={t(lang, 'offer.notNow')}
          variant="secondary"
          onClick={onBack}
        />
      </div>
    </section>
  );
};
