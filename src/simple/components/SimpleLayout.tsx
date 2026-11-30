import React from 'react';
import { ArrowLeft, HelpCircle, SlidersHorizontal } from 'lucide-react';
import { StepBar } from './StepBar';
import { FloatingListenButton } from './FloatingListenButton';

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
  demoNotice?: string;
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
  demoNotice,
  children,
}) => {
  const labels = { ...DEFAULT_HEADER_LABELS, ...headerLabels };
  const showBack = currentStep > 1 && typeof onBack === 'function';

  return (
    <div className="simple-root flex min-h-screen flex-col">
      {/* Compact Top App Bar (56px, non-sticky so it scrolls cleanly) */}
      <header className="w-full border-b border-[var(--simple-border)] bg-[var(--simple-surface)]">
        <div className="mx-auto flex h-[56px] max-w-md items-center justify-between gap-2 px-3 md:max-w-2xl">
          {/* Left: back arrow (hidden on step 1) */}
          <div className="flex w-11 shrink-0 items-center justify-start">
            {showBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label={labels.back}
                data-spoken-label={labels.back}
                className="simple-btn-press inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
              >
                <ArrowLeft aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Center: current screen title (tap to go Home) */}
          <button
            type="button"
            onClick={onHome}
            aria-label={`${screenTitle}. ${labels.home}`}
            title={labels.home}
            data-spoken-label={labels.home}
            className="simple-btn-press min-w-0 flex-1 cursor-pointer truncate rounded-xl px-2 py-1.5 text-center text-[17px] font-bold text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
          >
            {screenTitle}
          </button>

          {/* Right: language code chip + help icon */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onLanguage}
              aria-label={labels.language}
              data-spoken-label={labels.language}
              className="simple-btn-press inline-flex h-10 min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-[var(--simple-border)] bg-[var(--simple-surface-alt)] px-2.5 text-[14px] font-bold text-[var(--simple-brand-dark)] hover:border-[var(--simple-brand)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
            >
              {languageChip}
            </button>
            <button
              type="button"
              onClick={onHelp}
              aria-label={labels.help}
              data-spoken-label={labels.help}
              className="simple-btn-press inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--simple-ink)] hover:bg-[var(--simple-surface-alt)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)]"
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

      {/* Main Content — generous bottom clearance above fixed action bar & floating Listen button */}
      <main
        className={`simple-screen-enter mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-3 pb-44 md:max-w-2xl md:gap-5 md:px-6 ${
          hasBottomBar ? 'pb-48' : 'pb-24'
        }`}
      >
        {children}

        {/* Subtle desktop/scroll footer for Advanced view link (only non-consent screens omit demoNotice) */}
        <div className="mt-auto flex flex-col items-center gap-2 pt-4 text-center">
          {demoNotice && (
            <p className="text-[14px] font-semibold text-[var(--simple-ink-muted)]">
              {demoNotice}
            </p>
          )}
          <button
            type="button"
            onClick={onSwitchToAdvanced}
            aria-label={advancedViewLabel}
            data-spoken-label={advancedViewLabel}
            className="hidden min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--simple-border)] bg-[var(--simple-surface)] px-4 py-2 text-[14px] font-bold text-[var(--simple-ink-muted)] hover:text-[var(--simple-ink)] hover:underline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] lg:inline-flex"
          >
            <SlidersHorizontal aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
            <span>{advancedViewLabel}</span>
          </button>
        </div>
      </main>

      {/* Single 48px floating Listen button (tap toggles Speak/Stop; long-press replays slowly) */}
      <FloatingListenButton
        isSpeaking={isSpeaking}
        listenLabel={listenLabel}
        stopLabel={stopLabel}
        hintLabel={listenHintLabel}
        hasBottomBar={hasBottomBar}
        onToggleSpeak={onListenAgain}
        onLongPressSlow={onReplaySlowly || onListenAgain}
      />
    </div>
  );
};
