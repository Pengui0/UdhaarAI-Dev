import React from 'react';
import { RupeeAmount } from './RupeeAmount';

export type MoneyBarTone = 'in' | 'out' | 'neutral' | 'loan';

export interface MoneyBarProps {
  /** Short plain-word label. */
  label: string;
  /** Numeric amount (or day count when valueLabel is provided). */
  amount: number;
  /** Reference maximum used to size the bar (0..100%). */
  maxAmount: number;
  /** Icon rendered beside the label. */
  icon: React.ReactNode;
  /** Visual tone using high-contrast, color-blind-safe borders and fills. */
  tone?: MoneyBarTone;
  /** Optional custom text instead of ₹ formatting (e.g., "26 days"). */
  valueLabel?: string;
  /** Optional short supporting line below the bar. */
  helperText?: string;
}

const TONE_STYLES: Record<
  MoneyBarTone,
  { card: string; fill: string; track: string; iconWrap: string }
> = {
  in: {
    card: 'border-[var(--simple-green-border)] bg-[var(--simple-surface)]',
    fill: 'bg-[var(--simple-green-border)]',
    track: 'bg-[var(--simple-green-bg)] border border-[var(--simple-green-border)]',
    iconWrap: 'bg-[var(--simple-green-bg)] text-[var(--simple-green-ink)] border border-[var(--simple-green-border)]',
  },
  out: {
    card: 'border-[var(--simple-amber-border)] bg-[var(--simple-surface)]',
    fill: 'bg-[var(--simple-amber-border)]',
    track: 'bg-[var(--simple-amber-bg)] border border-[var(--simple-amber-border)]',
    iconWrap: 'bg-[var(--simple-amber-bg)] text-[var(--simple-amber-ink)] border border-[var(--simple-amber-border)]',
  },
  loan: {
    card: 'border-[var(--simple-primary)] bg-[var(--simple-surface)]',
    fill: 'bg-[var(--simple-primary)]',
    track: 'bg-[var(--simple-surface-alt)] border border-[var(--simple-border)]',
    iconWrap: 'bg-[var(--simple-surface-alt)] text-[var(--simple-ink)] border border-[var(--simple-border)]',
  },
  neutral: {
    card: 'border-[var(--simple-border)] bg-[var(--simple-surface)]',
    fill: 'bg-[var(--simple-ink)]',
    track: 'bg-[var(--simple-surface-alt)] border border-[var(--simple-border)]',
    iconWrap: 'bg-[var(--simple-surface-alt)] text-[var(--simple-ink)] border border-[var(--simple-border)]',
  },
};

export const MoneyBar: React.FC<MoneyBarProps> = ({
  label,
  amount,
  maxAmount,
  icon,
  tone = 'neutral',
  valueLabel,
  helperText,
}) => {
  const safeMax = maxAmount > 0 ? maxAmount : 1;
  const rawPct = Math.max(0, Math.min(100, (amount / safeMax) * 100));
  const widthPct = amount > 0 ? Math.max(6, Math.round(rawPct)) : 0;
  const styles = TONE_STYLES[tone];

  return (
    <div
      className={`rounded-[var(--simple-radius-card)] border-2 p-4 shadow-sm ${styles.card}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${styles.iconWrap}`}
          >
            {icon}
          </span>
          <span className="text-[18px] font-bold text-[var(--simple-ink)] break-words">
            {label}
          </span>
        </div>

        <div className="shrink-0 text-right">
          {valueLabel ? (
            <span className="text-[28px] font-extrabold tabular-nums leading-tight text-[var(--simple-ink)]">
              {valueLabel}
            </span>
          ) : (
            <RupeeAmount amount={amount} size="lg" />
          )}
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(amount)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        className={`mt-3 h-4 w-full overflow-hidden rounded-full ${styles.track}`}
      >
        <div
          className={`h-full rounded-full ${styles.fill}`}
          style={{ width: `${widthPct}%` }}
        />
      </div>

      {helperText && (
        <p className="mt-2 text-[18px] font-medium text-[var(--simple-ink-muted)]">
          {helperText}
        </p>
      )}
    </div>
  );
};
