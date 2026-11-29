import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Coins,
  FileUp,
  Info,
  Percent,
  X,
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SimpleStringKey, t } from '../i18n';
import { BigButton } from '../components/BigButton';
import { RupeeAmount } from '../components/RupeeAmount';

const REASON_KEY_MAP: Record<string, SimpleStringKey> = {
  TOO_FEW_MONTHS: 'reason.TOO_FEW_MONTHS',
  TOO_FEW_CREDITS: 'reason.TOO_FEW_CREDITS',
  LOW_INFLOW: 'reason.LOW_INFLOW',
  NEGATIVE_CASHFLOW: 'reason.NEGATIVE_CASHFLOW',
  TOO_MANY_LOW_BALANCE_DAYS: 'reason.TOO_MANY_LOW_BALANCE_DAYS',
  CUSTOMER_CONCENTRATION: 'reason.CUSTOMER_CONCENTRATION',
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

  if (decision !== 'ELIGIBLE') {
    const isNeedsMoreData = decision === 'NEEDS_MORE_DATA';
    const title = t(
      lang,
      isNeedsMoreData ? 'offer.needsMoreDataTitle' : 'offer.notYetTitle'
    );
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
            <span>{t(lang, 'demo.notice')}</span>
          </div>

          <div
            className={`space-y-3 rounded-[var(--simple-radius-card)] border-2 p-5 shadow-sm ${
              isNeedsMoreData
                ? 'border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] text-[var(--simple-amber-ink)]'
                : 'border-[var(--simple-red-border)] bg-[var(--simple-red-bg)] text-[var(--simple-red-ink)]'
            }`}
          >
            <div className="flex items-center gap-3">
              {isNeedsMoreData ? (
                <Clock aria-hidden="true" className="h-7 w-7 shrink-0" />
              ) : (
                <AlertTriangle aria-hidden="true" className="h-7 w-7 shrink-0" />
              )}
              <h1 className="text-[28px] font-extrabold leading-tight">{title}</h1>
            </div>
            <p className="text-[18px] font-bold">{body}</p>

            {reasons.length > 0 && (
              <ul className="space-y-2 pt-1">
                {reasons.map((code) => {
                  const key = REASON_KEY_MAP[code];
                  if (!key) return null;
                  return (
                    <li
                      key={code}
                      className="rounded-xl border border-current/25 bg-white/80 px-3.5 py-2 text-[18px] font-bold text-[var(--simple-ink)]"
                    >
                      {t(lang, key)}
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
          <span>{t(lang, 'demo.notice')}</span>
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
              <span>{t(lang, 'offer.costPerMonth', { rate: report.interestRate })}</span>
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
