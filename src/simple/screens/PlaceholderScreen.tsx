import React from 'react';
import { EmptyStateCard } from '../components/StatePlaceholders';
import { ScreenHeroBand } from '../components/ScreenHeroBand';
import { Inbox } from 'lucide-react';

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
  onNext,
  onBack,
}) => {
  return (
    <section className="flex flex-1 flex-col gap-4">
      <ScreenHeroBand
        title={title}
        subtitle={subtitle}
        icon={<Inbox className="h-6 w-6" strokeWidth={2} />}
      />

      <div className="relative z-10 -mt-6">
        <EmptyStateCard
          title={title}
          subtitle={subtitle}
          actionLabel={onNext ? nextLabel : undefined}
          onAction={onNext || onBack}
        />
      </div>
    </section>
  );
};
