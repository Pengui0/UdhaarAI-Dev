import React, { useEffect, useRef, useState } from 'react';
import { Coins } from 'lucide-react';
import { formatSimpleRupees } from '../i18n';

export interface RupeeAmountProps {
  /** Numeric amount in Indian Rupees. */
  amount: number;
  /** Display size (default lg 28px; xl 36px within 28-40px range). */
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
  const target = Math.abs(Number(amount) || 0);
  const [displayAmount, setDisplayAmount] = useState<number>(target);
  const prevTargetRef = useRef<number>(target);

  useEffect(() => {
    const startVal = prevTargetRef.current;
    prevTargetRef.current = target;

    if (typeof window === 'undefined' || startVal === target) {
      setDisplayAmount(target);
      return;
    }

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayAmount(target);
      return;
    }

    let rafId = 0;
    const durationMs = 200;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayAmount(Math.round(startVal + (target - startVal) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayAmount(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const sizeClass =
    size === 'xl'
      ? 'text-[36px] leading-tight'
      : size === 'lg'
        ? 'text-[28px] leading-tight'
        : 'text-[22px] leading-snug';

  const formatted = formatSimpleRupees(displayAmount);
  const sign = amount < 0 ? '-' : prefix;

  return (
    <span
      className={`simple-amount inline-flex items-center gap-2 text-[var(--simple-ink)] ${sizeClass} ${className}`}
    >
      {showCoinIcon && (
        <Coins
          aria-hidden="true"
          className="h-6 w-6 shrink-0 text-[var(--simple-brand)]"
          strokeWidth={2}
        />
      )}
      <span>
        {sign}
        {formatted}
      </span>
    </span>
  );
};
