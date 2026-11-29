import React from 'react';
import { Globe, HelpCircle, Home, SlidersHorizontal, Volume2, Square } from 'lucide-react';
import { StepBar } from './StepBar';

export interface SimpleHeaderLabels {
  home: string;
  listenAgain: string;
  stopListening: string;
  language: string;
  help: string;
}

export interface SimpleLayoutProps {
  /** Current 1-based step (1..5). */
  currentStep: number;
  totalSteps?: number;
  stepLabel?: string;
  isSpeaking?: boolean;
  onHome: () => void;
  onListenAgain: () => void;
  onLanguage: () => void;
  onHelp: () => void;
  onSwitchToAdvanced: () => void;
  headerLabels?: Partial<SimpleHeaderLabels>;
  advancedViewLabel?: string;
  demoNotice?: string;
  children: React.ReactNode;
}

const DEFAULT_HEADER_LABELS: SimpleHeaderLabels = {
  home: 'Home',
  listenAgain: 'Listen again',
  stopListening: 'Stop',
  language: 'Language',
  help: 'Help',
};

export const SimpleLayout: React.FC<SimpleLayoutProps> = ({
  currentStep,
  totalSteps = 5,
  stepLabel,
  isSpeaking = false,
  onHome,
  onListenAgain,
  onLanguage,
  onHelp,
  onSwitchToAdvanced,
  headerLabels,
  advancedViewLabel = 'Advanced view',
  demoNotice,
  children,
}) => {
  const labels = { ...DEFAULT_HEADER_LABELS, ...headerLabels };

  const headerBtnClass =
    'simple-tap-target flex items-center justify-center gap-1.5 rounded-[var(--simple-radius-btn)] border-2 border-[var(--simple-border-strong)] bg-[var(--simple-surface)] px-2 py-2 text-[18px] font-bold leading-tight text-center text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer';

  return (
    <div className="simple-root flex min-h-screen flex-col">
      {/* Persistent Header: strictly Home, Listen again, Language, Help */}
      <header className="sticky top-0 z-30 border-b-2 border-[var(--simple-border)] bg-[var(--simple-bg)] px-3 py-2.5">
        <div className="mx-auto max-w-md space-y-2.5">
          <nav aria-label="Main actions" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onHome}
              aria-label={labels.home}
              data-spoken-label={labels.home}
              className={headerBtnClass}
            >
              <Home aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="break-words">{labels.home}</span>
            </button>

            <button
              type="button"
              onClick={onListenAgain}
              aria-label={isSpeaking ? labels.stopListening : labels.listenAgain}
              aria-pressed={isSpeaking}
              data-spoken-label={isSpeaking ? labels.stopListening : labels.listenAgain}
              className={`simple-tap-target flex items-center justify-center gap-1.5 rounded-[var(--simple-radius-btn)] border-2 px-2 py-2 text-[18px] font-bold leading-tight text-center focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer ${
                isSpeaking
                  ? 'simple-gentle-pulse border-[var(--simple-primary)] bg-[var(--simple-primary)] text-[var(--simple-primary-ink)]'
                  : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)]'
              }`}
            >
              {isSpeaking ? (
                <Square aria-hidden="true" className="h-5 w-5 shrink-0 fill-current" />
              ) : (
                <Volume2 aria-hidden="true" className="h-5 w-5 shrink-0" />
              )}
              <span className="break-words">
                {isSpeaking ? labels.stopListening : labels.listenAgain}
              </span>
            </button>

            <button
              type="button"
              onClick={onLanguage}
              aria-label={labels.language}
              data-spoken-label={labels.language}
              className={headerBtnClass}
            >
              <Globe aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="break-words">{labels.language}</span>
            </button>

            <button
              type="button"
              onClick={onHelp}
              aria-label={labels.help}
              data-spoken-label={labels.help}
              className={headerBtnClass}
            >
              <HelpCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="break-words">{labels.help}</span>
            </button>
          </nav>

          <StepBar
            currentStep={currentStep}
            totalSteps={totalSteps}
            stepLabel={stepLabel}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-3 py-4">
        {children}
      </main>

      {/* Persistent Footer with small Advanced view link */}
      <footer className="border-t-2 border-[var(--simple-border)] bg-[var(--simple-surface)] px-3 py-4">
        <div className="mx-auto flex max-w-md flex-col items-center gap-2 text-center">
          {demoNotice && (
            <p className="text-[18px] font-medium text-[var(--simple-ink-muted)]">
              {demoNotice}
            </p>
          )}
          <button
            type="button"
            onClick={onSwitchToAdvanced}
            aria-label={advancedViewLabel}
            data-spoken-label={advancedViewLabel}
            className="simple-tap-target inline-flex items-center justify-center gap-2 rounded-[var(--simple-radius-btn)] border border-[var(--simple-border)] bg-[var(--simple-bg)] px-4 py-2 text-[18px] font-bold text-[var(--simple-ink)] underline-offset-4 hover:underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer"
          >
            <SlidersHorizontal aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>{advancedViewLabel}</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
