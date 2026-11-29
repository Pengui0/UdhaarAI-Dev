import React from 'react';
import { Coins } from 'lucide-react';
import { formatSimpleRupees } from '../i18n';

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
 * Formats a rupee figure using the single Indian digit-grouping formatter.
 */
export const formatIndianRupees = formatSimpleRupees;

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

  const formatted = formatSimpleRupees(Math.abs(amount));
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
        {formatted}
      </span>
    </span>
  );
};
