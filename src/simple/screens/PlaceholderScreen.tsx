import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { BigButton } from '../components/BigButton';

export interface PlaceholderScreenProps {
  title: string;
  subtitle: string;
  nextLabel: string;
  backLabel: string;
  onNext?: () => void;
  onBack?: () => void;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({
  title,
  subtitle,
  nextLabel,
  backLabel,
  onNext,
  onBack,
}) => {
  return (
    <section className="flex flex-1 flex-col justify-between gap-6 py-2">
      <div className="space-y-3 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface)] p-5 shadow-sm">
        <h1 className="simple-headline">{title}</h1>
        <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
          {subtitle}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {onNext && (
          <BigButton
            icon={<ArrowRight className="h-6 w-6" />}
            label={nextLabel}
            spokenLabel={nextLabel}
            onClick={onNext}
            variant="primary"
          />
        )}
        {onBack && (
          <BigButton
            icon={<ArrowLeft className="h-6 w-6" />}
            label={backLabel}
            spokenLabel={backLabel}
            onClick={onBack}
            variant="secondary"
          />
        )}
      </div>
    </section>
  );
};
