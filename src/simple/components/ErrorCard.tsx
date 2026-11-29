import React from 'react';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';
import { BigButton } from './BigButton';

export interface ErrorCardProps {
  /** Plain-language message (no error codes or technical jargon). */
  message: string;
  onRetry: () => void;
  retryLabel?: string;
  retrySpokenLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  backSpokenLabel?: string;
}

export const ErrorCard: React.FC<ErrorCardProps> = ({
  message,
  onRetry,
  retryLabel = 'Try again',
  retrySpokenLabel = 'Try again',
  onBack,
  backLabel = 'Back',
  backSpokenLabel = 'Back',
}) => {
  return (
    <div
      role="alert"
      className="rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-red-border)] bg-[var(--simple-red-bg)] p-5 text-[var(--simple-red-ink)] shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--simple-red-border)] bg-white text-[var(--simple-red-ink)]"
        >
          <AlertCircle className="h-7 w-7" />
        </span>
        <p className="text-[18px] font-bold leading-snug break-words">
          {message}
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <BigButton
          icon={<RefreshCw className="h-6 w-6" />}
          label={retryLabel}
          spokenLabel={retrySpokenLabel}
          onClick={onRetry}
          variant="primary"
        />

        {onBack && (
          <BigButton
            icon={<ArrowLeft className="h-6 w-6" />}
            label={backLabel}
            spokenLabel={backSpokenLabel}
            onClick={onBack}
            variant="secondary"
          />
        )}
      </div>
    </div>
  );
};
