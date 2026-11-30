import React from 'react';
import { Check, Clock, Frown, Meh, Minus, Smile, X } from 'lucide-react';
import { TrafficLightStatus } from '../types';

export interface TrafficLightProps {
  status: TrafficLightStatus;
  word: string;
  sentence: string;
  spokenLabel?: string;
}

const STATUS_META: Record<
  TrafficLightStatus,
  {
    container: string;
    badge: string;
    wordClass: string;
    FaceIcon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    SymbolIcon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }
> = {
  green: {
    container: 'border-[var(--simple-success)] bg-[var(--simple-surface)]',
    badge: 'bg-[var(--simple-success)] text-white',
    wordClass: 'text-[var(--simple-success)]',
    FaceIcon: Smile,
    SymbolIcon: Check,
  },
  amber: {
    container: 'border-[var(--simple-warn)] bg-[var(--simple-surface)]',
    badge: 'bg-[var(--simple-warn)] text-white',
    wordClass: 'text-[var(--simple-warn)]',
    FaceIcon: Meh,
    SymbolIcon: Minus,
  },
  red: {
    container: 'border-[var(--simple-danger)] bg-[var(--simple-surface)]',
    badge: 'bg-[var(--simple-danger)] text-white',
    wordClass: 'text-[var(--simple-danger)]',
    FaceIcon: Frown,
    SymbolIcon: X,
  },
  grey: {
    container: 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)]',
    badge: 'bg-[var(--simple-ink-muted)] text-white',
    wordClass: 'text-[var(--simple-ink-muted)]',
    FaceIcon: Clock,
    SymbolIcon: Clock,
  },
};

export const TrafficLight: React.FC<TrafficLightProps> = ({
  status,
  word,
  sentence,
  spokenLabel,
}) => {
  const meta = STATUS_META[status];
  const { FaceIcon } = meta;

  const lamps: Array<'green' | 'amber' | 'red'> = ['green', 'amber', 'red'];

  return (
    <section
      aria-label={spokenLabel || `${word}. ${sentence}`}
      data-spoken-label={spokenLabel || `${word}. ${sentence}`}
      className={`simple-card border-l-4 ${meta.container}`}
    >
      <div className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="flex shrink-0 flex-col items-center gap-1.5 rounded-2xl bg-[var(--simple-ink)] p-2"
        >
          {lamps.map((lamp) => {
            const isActive = lamp === status;
            const lampColor =
              lamp === 'green'
                ? 'bg-[var(--simple-success)]'
                : lamp === 'amber'
                  ? 'bg-[var(--simple-warn)]'
                  : 'bg-[var(--simple-danger)]';
            const LampSymbol = STATUS_META[lamp].SymbolIcon;

            return (
              <span
                key={lamp}
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  isActive
                    ? `${lampColor} border-white text-white`
                    : 'border-slate-600 bg-slate-800 text-slate-500 opacity-35'
                }`}
              >
                {isActive && <LampSymbol className="h-4 w-4" strokeWidth={2.5} />}
              </span>
            );
          })}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.badge}`}
            >
              <FaceIcon className="h-6 w-6" strokeWidth={2} />
            </span>
            <h2 className={`text-[24px] font-extrabold leading-tight break-words ${meta.wordClass}`}>
              {word}
            </h2>
          </div>

          <p className="mt-2 text-[17px] font-semibold leading-snug text-[var(--simple-ink)] break-words">
            {sentence}
          </p>
        </div>
      </div>
    </section>
  );
};
