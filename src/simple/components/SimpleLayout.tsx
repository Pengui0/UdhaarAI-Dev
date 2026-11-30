import React, { useLayoutEffect } from 'react';
import { ArrowLeft, HelpCircle, SlidersHorizontal } from 'lucide-react';
import { StepBar } from './StepBar';
import { ListenDockProvider } from './ListenDockContext';

export interface SimpleHeaderLabels {
  home: string;
  listenAgain: string;
  stopListening: string;
  language: string;
  help: string;
  back?: string;
}

export interface SimpleLayoutProps {
  /** Current 1-based step (1..8). */
  currentStep: number;
  totalSteps?: number;
  stepLabel?: string;
  screenTitle?: string;
  languageChip?: string;
  isSpeaking?: boolean;
  hasBottomBar?: boolean;
  listenLabel?: string;
  stopLabel?: string;
  listenHintLabel?: string;
  onBack?: () => void;
  onHome: () => void;
  onListenAgain: () => void;
  onReplaySlowly?: () => void;
  onLanguage: () => void;
  onHelp: () => void;
  onSwitchToAdvanced: () => void;
  headerLabels?: Partial<SimpleHeaderLabels>;
  advancedViewLabel?: string;
  children: React.ReactNode;
}

const DEFAULT_HEADER_LABELS: SimpleHeaderLabels = {
  home: 'Home',
  listenAgain: 'Listen',
  stopListening: 'Stop',
  language: 'Language',
  help: 'Help',
  back: 'Back',
};

export const SimpleLayout: React.FC<SimpleLayoutProps> = ({
  currentStep,
  totalSteps = 8,
  stepLabel,
  screenTitle = 'UdhaarAI',
  languageChip = 'EN',
  isSpeaking = false,
  hasBottomBar = true,
  listenLabel = 'Listen',
  stopLabel = 'Stop',
  listenHintLabel,
  onBack,
  onHome,
  onListenAgain,
  onReplaySlowly,
  onLanguage,
  onHelp,
  onSwitchToAdvanced,
  headerLabels,
  advancedViewLabel = 'Advanced view',
  children,
}) => {
  const labels = { ...DEFAULT_HEADER_LABELS, ...headerLabels };
  const showBack = currentStep > 1 && typeof onBack === 'function';

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousScrollBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previousScrollBehavior;
  }, [currentStep]);

  return (
    <div className="simple-root flex min-h-screen flex-col">
      {/* Compact Top App Bar (non-sticky so it scrolls cleanly) */}
      <header className="w-full border-b border-[var(--simple-border)] bg-[var(--simple-surface)]">
        <div className="mx-auto flex min-h-[60px] max-w-md items-center justify-between gap-1.5 px-2.5 py-1 md:max-w-2xl md:px-4">
          {/* Left: back arrow (hidden on step 1) */}
          <div className="flex w-12 shrink-0 items-center justify-start">
            {showBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={labels.back}
                data-spoken-label={labels.back}
                className="simple-btn-press inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
              >
                <ArrowLeft aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Center: current screen title (wraps cleanly on Indic scripts at 360px) */}
          <button
            type="button"
            onClick={onHome}
            aria-label={`${screenTitle}. ${labels.home}`}
            title={labels.home}
            data-spoken-label={labels.home}
            className="simple-btn-press min-h-[48px] min-w-0 flex-1 cursor-pointer rounded-xl px-1.5 py-1 text-center text-[15px] font-bold leading-snug text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] sm:text-[17px]"
          >
            {screenTitle}
          </button>

          {/* Right: language code chip + help icon (all >= 48px targets) */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onLanguage}
              aria-label={labels.language}
              data-spoken-label={labels.language}
              className="simple-btn-press inline-flex h-12 min-w-[48px] w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-1 text-[14px] font-bold text-[var(--simple-brand-dark)] hover:border-[var(--simple-brand)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              {languageChip}
            </button>
            <button
              type="button"
              onClick={onHelp}
              aria-label={labels.help}
              data-spoken-label={labels.help}
              className="simple-btn-press inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              <HelpCircle aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-md md:max-w-2xl">
          <StepBar
            currentStep={currentStep}
            totalSteps={totalSteps}
            stepLabel={stepLabel}
          />
        </div>
      </header>

      {/* Main Content — BottomActionBar hosts the docked Listen control cleanly */}
      <ListenDockProvider
        value={{
          isSpeaking,
          listenLabel,
          stopLabel,
          hintLabel: listenHintLabel,
          onToggleSpeak: onListenAgain,
          onLongPressSlow: onReplaySlowly || onListenAgain,
        }}
      >
        <main
          key={currentStep}
          className={`simple-screen-fade-enter mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-3 md:max-w-2xl md:gap-5 md:px-6 ${
            hasBottomBar ? 'pb-40 md:pb-28' : 'pb-16'
          }`}
        >
          {children}

          {/* Subtle desktop/scroll footer for Advanced view link */}
          <div className="mt-auto flex flex-col items-center gap-2 pt-4 text-center">
            <button
              type="button"
              onClick={onSwitchToAdvanced}
              aria-label={advancedViewLabel}
              data-spoken-label={advancedViewLabel}
              className="hidden min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface)] px-4 py-2 text-[14px] font-bold text-[var(--simple-ink-muted)] hover:text-[var(--simple-ink)] hover:underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] lg:inline-flex"
            >
              <SlidersHorizontal aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
              <span>{advancedViewLabel}</span>
            </button>
          </div>
        </main>
      </ListenDockProvider>
    </div>
  );
};
