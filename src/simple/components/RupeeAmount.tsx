import React from 'react';
import { Coins } from 'lucide-react';

export interface RupeeAmountProps {
  /** Numeric amount in Indian Rupees. */
  amount: number;
  /** Optional display size; defaults to headline scale (>= 28px). */
  size?: 'lg' | 'xl' | 'md';
  /** Show a coin visual beside the amount. */
  showCoinIcon?: boolean;
  /** Optional prefix such as '+' or '-'. */
  prefix?: string;
  className?: string;
}

/**
 * Formats a rupee figure using Indian digit grouping (e.g. ₹1,50,000).
 */
export function formatIndianRupees(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${Math.abs(safe).toLocaleString('en-IN')}`;
}

export const RupeeAmount: React.FC<RupeeAmountProps> = ({
  amount,
  size = 'lg',
  showCoinIcon = false,
  prefix = '',
  className = '',
}) => {
  const sizeClass =
    size === 'xl'
      ? 'text-[34px] leading-tight'
      : size === 'lg'
        ? 'text-[28px] leading-tight'
        : 'text-[22px] leading-snug';

  const sign = amount < 0 ? '-' : prefix;

  return (
    <span
      className={`inline-flex items-center gap-2 font-extrabold tabular-nums text-[var(--simple-ink)] ${sizeClass} ${className}`}
    >
      {showCoinIcon && (
        <Coins
          aria-hidden="true"
          className="h-7 w-7 shrink-0 text-[var(--simple-amber-border)]"
        />
      )}
      <span>
        {sign}
        {formatIndianRupees(amount)}
      </span>
    </span>
  );
};
