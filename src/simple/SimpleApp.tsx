import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Gauge, X } from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { BigButton } from './components/BigButton';
import { LanguageScreen } from './screens/LanguageScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { SimpleStepId } from './types';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  parseStepFromHash,
} from './stepMachine';
import {
  SimpleStringKey,
  applyDocumentLanguage,
  loadSavedLanguage,
  saveLanguage,
  t,
} from './i18n';
import { simpleSpeech, type SimpleSpeechState } from './speech';
import { AppFlowState } from '../hooks/useAppFlowState';
import type { LanguageCode } from '../types';

const STEP_TITLE_KEYS: Record<SimpleStepId, SimpleStringKey> = {
  language: 'lang.title',
  shop: 'shop.title',
  health: 'health.title',
  offer: 'offer.title',
  repayment: 'repay.title',
};

const STEP_HELP_KEYS: Record<SimpleStepId, SimpleStringKey> = {
  language: 'help.language',
  shop: 'help.shop',
  health: 'help.health',
  offer: 'help.offer',
  repayment: 'help.repayment',
};

export interface SimpleAppProps {
  flow: AppFlowState;
  onSwitchToAdvanced: () => void;
}

export const SimpleApp: React.FC<SimpleAppProps> = ({
  flow,
  onSwitchToAdvanced,
}) => {
  const [step, setStep] = useState<SimpleStepId>(() => {
    if (typeof window === 'undefined') return 'language';
    return parseStepFromHash(window.location.hash) ?? 'language';
  });
  const [speechState, setSpeechState] = useState<SimpleSpeechState>(() =>
    simpleSpeech.getState()
  );
  const [showHelp, setShowHelp] = useState(false);
  const historyDepthRef = useRef(0);
  const lastSpokenStepRef = useRef<string | null>(null);

  const lang = flow.selectedLanguage;

  // Restore saved language on mount and sync <html lang="...">
  useEffect(() => {
    const saved = loadSavedLanguage();
    applyDocumentLanguage(saved);
    if (saved !== flow.selectedLanguage) {
      flow.setSelectedLanguage(saved);
    }
    return simpleSpeech.subscribe(setSpeechState);
  }, []);

  // Ensure initial URL hash matches current Simple step
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentHashStep = parseStepFromHash(window.location.hash);
    if (currentHashStep !== step || !window.history.state?.simpleStep) {
      window.history.replaceState({ simpleStep: step }, '', `#${step}`);
    }
  }, []);

  // Sync browser Back/Forward & Android hardware Back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = (stateStep?: unknown) => {
      simpleSpeech.stop();
      setShowHelp(false);
      const fromState =
        typeof stateStep === 'string' ? parseStepFromHash(`#${stateStep}`) : null;
      const fromHash = parseStepFromHash(window.location.hash);
      const resolved = fromState ?? fromHash ?? 'language';
      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      setStep(resolved);
    };

    const handlePopState = (event: PopStateEvent) => {
      syncFromLocation(event.state?.simpleStep);
    };

    const handleHashChange = () => {
      syncFromLocation();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Cancel speech on unmount
  useEffect(() => {
    return () => {
      simpleSpeech.stop();
    };
  }, []);

  const getSpokenSentenceForStep = useCallback(
    (targetStep: SimpleStepId, activeLang: LanguageCode): string => {
      const title = t(activeLang, STEP_TITLE_KEYS[targetStep]);
      const help = t(activeLang, STEP_HELP_KEYS[targetStep]);
      return `${title}. ${help}`;
    },
    []
  );

  // Speak screen's main sentence on entry once audio has been unlocked by a user tap
  useEffect(() => {
    if (!speechState.audioUnlocked) return;
    const entryKey = `${step}::${lang}`;
    if (lastSpokenStepRef.current === entryKey) return;
    lastSpokenStepRef.current = entryKey;
    void simpleSpeech.speak(getSpokenSentenceForStep(step, lang), lang);
  }, [getSpokenSentenceForStep, lang, speechState.audioUnlocked, step]);

  const navigateToStep = useCallback(
    (target: SimpleStepId) => {
      simpleSpeech.stop();
      setShowHelp(false);
      if (target === step) return;
      if (typeof window !== 'undefined') {
        window.history.pushState({ simpleStep: target }, '', `#${target}`);
        historyDepthRef.current += 1;
      }
      lastSpokenStepRef.current = null;
      setStep(target);
    },
    [step]
  );

  const handleNext = useCallback(() => {
    const next = getNextStep(step);
    if (next) navigateToStep(next);
  }, [navigateToStep, step]);

  const handleBack = useCallback(() => {
    simpleSpeech.stop();
    setShowHelp(false);
    const prev = getPrevStep(step);
    if (!prev) return;

    lastSpokenStepRef.current = null;
    if (typeof window !== 'undefined' && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }

    if (typeof window !== 'undefined') {
      window.history.replaceState({ simpleStep: prev }, '', `#${prev}`);
    }
    setStep(prev);
  }, [step]);

  const handleSelectLanguage = useCallback(
    (nextLang: LanguageCode, spokenName: string) => {
      saveLanguage(nextLang);
      flow.setSelectedLanguage(nextLang);
      simpleSpeech.unlock();
      // Mark current language screen entry as already spoken by this tap
      lastSpokenStepRef.current = `language::${nextLang}`;
      void simpleSpeech.speak(spokenName, nextLang);
    },
    [flow]
  );

  const handleListenAgain = useCallback(() => {
    simpleSpeech.unlock();
    if (speechState.isSpeaking) {
      simpleSpeech.stop();
      return;
    }
    void simpleSpeech.speak(getSpokenSentenceForStep(step, lang), lang);
  }, [getSpokenSentenceForStep, lang, speechState.isSpeaking, step]);

  const handleSwitchToAdvanced = useCallback(() => {
    simpleSpeech.stop();
    onSwitchToAdvanced();
  }, [onSwitchToAdvanced]);

  const nextStep = getNextStep(step);
  const prevStep = getPrevStep(step);
  const stepNumber = getStepNumber(step);

  return (
    <SimpleLayout
      currentStep={stepNumber}
      stepLabel={t(lang, 'common.stepOf', { current: stepNumber, total: 5 })}
      isSpeaking={speechState.isSpeaking}
      onHome={() => navigateToStep('language')}
      onListenAgain={handleListenAgain}
      onLanguage={() => navigateToStep('language')}
      onHelp={() => setShowHelp((prev) => !prev)}
      onSwitchToAdvanced={handleSwitchToAdvanced}
      headerLabels={{
        home: t(lang, 'header.home'),
        listenAgain: t(lang, 'header.listenAgain'),
        stopListening: t(lang, 'header.stop'),
        language: t(lang, 'header.language'),
        help: t(lang, 'header.help'),
      }}
      advancedViewLabel={t(lang, 'footer.advancedView')}
      demoNotice={t(lang, 'demo.notice')}
    >
      {/* Slower speech toggle + optional device voice notice */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => simpleSpeech.toggleSlowMode()}
          aria-pressed={speechState.isSlow}
          aria-label={t(lang, speechState.isSlow ? 'header.normalSpeed' : 'header.slower')}
          data-spoken-label={t(lang, 'header.slower')}
          className={`simple-tap-target inline-flex items-center gap-2 rounded-[var(--simple-radius-btn)] border-2 px-3.5 py-2 text-[18px] font-bold cursor-pointer ${
            speechState.isSlow
              ? 'border-[var(--simple-primary)] bg-[var(--simple-primary)] text-[var(--simple-primary-ink)]'
              : 'border-[var(--simple-border-strong)] bg-[var(--simple-surface)] text-[var(--simple-ink)]'
          }`}
        >
          <Gauge aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{t(lang, 'header.slower')}</span>
        </button>

        {speechState.hasNoVoiceWarning && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-[var(--simple-radius-btn)] border border-[var(--simple-amber-border)] bg-[var(--simple-amber-bg)] px-3 py-2 text-[18px] font-semibold text-[var(--simple-amber-ink)]"
          >
            <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>{t(lang, 'audio.noVoiceNotice')}</span>
          </div>
        )}
      </div>

      {showHelp && (
        <div
          role="region"
          aria-label={t(lang, 'help.title')}
          className="rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-4 shadow-sm"
        >
          <p className="text-[18px] font-bold text-[var(--simple-ink)]">
            {t(lang, 'help.body')}
          </p>
          <div className="mt-3">
            <BigButton
              icon={<X className="h-6 w-6" />}
              label={t(lang, 'common.close')}
              spokenLabel={t(lang, 'common.close')}
              variant="secondary"
              onClick={() => setShowHelp(false)}
            />
          </div>
        </div>
      )}

      {step === 'language' ? (
        <LanguageScreen
          selectedLanguage={lang}
          onSelectLanguage={handleSelectLanguage}
          onNext={handleNext}
        />
      ) : (
        <PlaceholderScreen
          title={t(lang, STEP_TITLE_KEYS[step])}
          subtitle={t(lang, STEP_HELP_KEYS[step])}
          nextLabel={t(lang, 'common.next')}
          backLabel={t(lang, 'common.back')}
          onNext={nextStep ? handleNext : undefined}
          onBack={prevStep ? handleBack : undefined}
        />
      )}
    </SimpleLayout>
  );
};

export default SimpleApp;
