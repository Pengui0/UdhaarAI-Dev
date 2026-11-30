import React from 'react';
import { AlertCircle, ArrowLeft, Inbox, RefreshCw } from 'lucide-react';
import { BigButton } from './BigButton';

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`simple-card space-y-3 ${className}`}
  >
    <div className="h-5 w-2/5 rounded-lg bg-[var(--simple-border)]/70 animate-pulse" />
    <div className="h-8 w-3/5 rounded-lg bg-[var(--simple-border)]/50 animate-pulse" />
    <div className="h-4 w-full rounded-lg bg-[var(--simple-border)]/40 animate-pulse" />
  </div>
);

export const SkeletonList: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div aria-hidden="true" className="space-y-3">
    {Array.from({ length: count }, (_, idx) => (
      <div
        key={idx}
        className="simple-card flex items-center gap-4"
      >
        <div className="h-12 w-12 shrink-0 rounded-2xl bg-[var(--simple-border)]/65 animate-pulse" />
        <div className="flex-1 space-y-2">
          <div className="h-5 w-3/4 rounded-lg bg-[var(--simple-border)]/70 animate-pulse" />
          <div className="h-4 w-1/2 rounded-lg bg-[var(--simple-border)]/45 animate-pulse" />
        </div>
      </div>
    ))}
  </div>
);

export interface EmptyStateCardProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  title,
  subtitle,
  actionLabel,
  onAction,
}) => (
  <div className="simple-card flex flex-col items-center gap-3 text-center">
    <span
      aria-hidden="true"
      className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--simple-surface-alt)] text-[var(--simple-ink-muted)]"
    >
      <Inbox className="h-6 w-6" strokeWidth={2} />
    </span>
    <h2 className="text-[20px] font-bold text-[var(--simple-ink)]">{title}</h2>
    {subtitle && (
      <p className="text-[17px] text-[var(--simple-ink-muted)]">{subtitle}</p>
    )}
    {actionLabel && onAction && (
      <div className="w-full pt-2">
        <BigButton
          icon={<ArrowLeft className="h-6 w-6" strokeWidth={2} />}
          label={actionLabel}
          spokenLabel={actionLabel}
          onClick={onAction}
          variant="primary"
        />
      </div>
    )}
  </div>
);

export interface ErrorStateCardProps {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  backLabel?: string;
  onBack?: () => void;
}

export const ErrorStateCard: React.FC<ErrorStateCardProps> = ({
  message,
  retryLabel,
  onRetry,
  backLabel,
  onBack,
}) => (
  <div
    role="alert"
    className="simple-card border-[var(--simple-danger)] bg-[var(--simple-surface)] text-[var(--simple-ink)]"
  >
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--simple-red-bg)] text-[var(--simple-danger)]"
      >
        <AlertCircle className="h-6 w-6" strokeWidth={2} />
      </span>
      <p className="text-[17px] font-bold leading-snug text-[var(--simple-ink)] break-words">
        {message}
      </p>
    </div>

    <div className="mt-4 flex flex-col gap-2.5">
      {onRetry && retryLabel && (
        <BigButton
          icon={<RefreshCw className="h-6 w-6" strokeWidth={2} />}
          label={retryLabel}
          spokenLabel={retryLabel}
          onClick={onRetry}
          variant="primary"
        />
      )}
      {onBack && backLabel && (
        <BigButton
          icon={<ArrowLeft className="h-6 w-6" strokeWidth={2} />}
          label={backLabel}
          spokenLabel={backLabel}
          onClick={onBack}
          variant="secondary"
        />
      )}
    </div>
  </div>
);
