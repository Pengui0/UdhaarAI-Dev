import React from 'react';
import { ErrorStateCard } from './StatePlaceholders';

export interface ErrorCardProps {
  message: string;
  onRetry?: () => void;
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
  onBack,
  backLabel = 'Back',
}) => {
  return (
    <ErrorStateCard
      message={message}
      retryLabel={retryLabel}
      onRetry={onRetry}
      backLabel={onBack ? backLabel : undefined}
      onBack={onBack}
    />
  );
};
