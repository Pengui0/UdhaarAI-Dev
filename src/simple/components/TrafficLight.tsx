import React from 'react';
import { Check, Clock, Frown, Meh, Minus, Smile, X } from 'lucide-react';
import { TrafficLightStatus } from '../types';

export interface TrafficLightProps {
  status: TrafficLightStatus;
  /** Short status word (e.g. "Ready", "Be careful", "Low", "More needed"). */
  word: string;
  /** One plain sentence describing readiness. */
  sentence: string;
  /** Spoken label for voice-first announcement. */
  spokenLabel?: string;
}

const STATUS_META: Record<
  TrafficLightStatus,
  {
    container: string;
    badge: string;
    FaceIcon: React.ComponentType<{ className?: string }>;
    SymbolIcon: React.ComponentType<{ className?: string }>;
  }
> = {
  green: {
    container: 'border-[var(--simple-green-border)] bg-[var(--simple-green-bg)] text-[var(--simple-green-ink)]',
    badge: 'bg-[var(--simple-green-border)] text-white',
    FaceIcon: Smile,
    SymbolIcon: Check,
  },
  amber: {
    container: 'border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] text-[var(--simple-amber-ink)]',
    badge: 'bg-[var(--simple-amber-border)] text-white',
    FaceIcon: Meh,
    SymbolIcon: Minus,
  },
  red: {
    container: 'border-[var(--simple-red-border)] bg-[var(--simple-red-bg)] text-[var(--simple-red-ink)]',
    badge: 'bg-[var(--simple-red-border)] text-white',
    FaceIcon: Frown,
    SymbolIcon: X,
  },
  grey: {
    container: 'border-[var(--simple-grey-border)] bg-[var(--simple-grey-bg)] text-[var(--simple-grey-ink)]',
    badge: 'bg-[var(--simple-grey-border)] text-white',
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
      className={`rounded-[var(--simple-radius-card)] border-2 p-4 shadow-sm ${meta.container}`}
    >
      <div className="flex items-center gap-4">
        {/* Three-lamp vertical traffic light with active shape marker */}
        <div
          aria-hidden="true"
          className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-[var(--simple-ink)] bg-[var(--simple-ink)] p-2 shrink-0"
        >
          {lamps.map((lamp) => {
            const isActive = lamp === status;
            const lampColor =
              lamp === 'green'
                ? 'bg-[#16A34A]'
                : lamp === 'amber'
                  ? 'bg-[#D97706]'
                  : 'bg-[#DC2626]';
            const LampSymbol = STATUS_META[lamp].SymbolIcon;

            return (
              <span
                key={lamp}
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  isActive
                    ? `${lampColor} border-white text-white scale-110`
                    : 'border-slate-600 bg-slate-800 text-slate-500 opacity-35'
                }`}
              >
                {isActive && <LampSymbol className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
            );
          })}
        </div>

        {/* Expressive face + status word + single plain sentence */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.badge}`}
            >
              <FaceIcon className="h-7 w-7" />
            </span>
            <h2 className="text-[24px] font-extrabold leading-tight break-words">
              {word}
            </h2>
          </div>

          <p className="mt-2 text-[18px] font-semibold leading-snug break-words">
            {sentence}
          </p>
        </div>
      </div>
    </section>
  );
};
