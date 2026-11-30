import React from 'react';
import {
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
} from 'lucide-react';
import type { CashflowReportData, LanguageCode } from '../../types';
import { SimpleStringKey, formatSimpleRupees, t } from '../i18n';
import { simpleSpeech } from '../speech';
import { BottomActionBar } from '../components/BottomActionBar';
import { RupeeAmount } from '../components/RupeeAmount';
import { ScreenHeroBand } from '../components/ScreenHeroBand';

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

export interface LoanOfferScreenSimpleProps {
  lang: LanguageCode;
  report: CashflowReportData;
  onAcceptOffer: () => void;
  onTryAnotherRecord: () => void;
  onBack: () => void;
}

export const LoanOfferScreenSimple: React.FC<LoanOfferScreenPropsFallback> = ({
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
      <section className="flex flex-1 flex-col gap-4">
        <ScreenHeroBand
          title={title}
          subtitle={body}
          icon={<Clock className="h-6 w-6" strokeWidth={2} />}
        />

        <div className="simple-card relative z-10 -mt-6 space-y-3 border-[var(--simple-warn)]">
          <div className="flex items-center gap-2.5 text-[var(--simple-warn)]">
            <Clock aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            <h2 className="text-[20px] font-extrabold">{title}</h2>
          </div>
          <p className="text-[17px] font-semibold text-[var(--simple-ink)]">{body}</p>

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
                      className="simple-tap-target simple-btn-press flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-3.5 py-3 text-left text-[var(--simple-ink)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--simple-surface)] text-[var(--simple-brand-dark)]"
                      >
                        <Icon className="h-6 w-6" strokeWidth={2} />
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

        <div
          role="note"
          className="simple-card flex items-center gap-3 border-[var(--simple-warn)] text-[17px] font-bold text-[var(--simple-warn)]"
        >
          <Info aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
          <span>{t(lang, 'offer.practiceNotice')}</span>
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
      <ScreenHeroBand
        title={t(lang, 'offer.title')}
        subtitle={t(lang, 'offer.lenderLine')}
        icon={<Coins className="h-6 w-6" strokeWidth={2} />}
      />

      <div className="simple-card relative z-10 -mt-6 space-y-4">
        <div>
          <p className="simple-label text-[var(--simple-ink-muted)]">
            {t(lang, 'offer.loanYouCanGet')}
          </p>
          <div className="mt-1">
            <RupeeAmount amount={report.eligibleAmount} size="xl" showCoinIcon />
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] p-4">
          <div className="flex items-start gap-2.5">
            <Coins
              aria-hidden="true"
              className="mt-0.5 h-6 w-6 shrink-0 text-[var(--simple-brand)]"
              strokeWidth={2}
            />
            <p className="text-[17px] font-bold leading-snug text-[var(--simple-ink)]">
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
              style={{
                width: `${Math.max(0, 100 - Math.max(4, Math.min(100, skimOn100)))}%`,
              }}
            />
          </div>
        </div>

        <div className="space-y-2.5 text-[17px] font-bold text-[var(--simple-ink)]">
          <div className="flex items-center gap-2.5">
            <Calendar aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
            <span>{t(lang, 'offer.monthsToPayBack', { months: report.tenureMonths })}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Percent aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
            <span>
              {t(lang, 'offer.monthlyCostAmount', {
                amount: formatSimpleRupees(monthlyCostRupees),
                rate: report.interestRate,
              })}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Building2 aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--simple-brand)]" strokeWidth={2} />
            <span>{t(lang, 'offer.lenderLine')}</span>
          </div>
        </div>
      </div>

      <div
        role="note"
        className="simple-card flex items-center gap-3 border-[var(--simple-warn)] text-[17px] font-bold text-[var(--simple-warn)]"
      >
        <Info aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
        <span>{t(lang, 'offer.practiceNotice')}</span>
      </div>

      <BottomActionBar
        primary={{
          icon: <Check className="h-6 w-6" strokeWidth={2} />,
          label: t(lang, 'offer.accept'),
          spokenLabel: t(lang, 'offer.accept'),
          onClick: onAcceptOffer,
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

type LoanOfferScreenPropsFallback = LoanOfferScreenSimpleProps;
