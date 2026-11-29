import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { BigButton } from './components/BigButton';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { SimpleStepId } from './types';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  parseStepFromHash,
} from './stepMachine';
import { AppFlowState } from '../hooks/useAppFlowState';
import { apiService } from '../services/api';

const STEP_COPY: Record<SimpleStepId, { title: string; subtitle: string }> = {
  language: {
    title: 'Language',
    subtitle: 'Pick your language. Next takes you to your shop.',
  },
  shop: {
    title: 'Pick your shop',
    subtitle: 'Pick a sample shop or your payments record.',
  },
  health: {
    title: "Your shop's health",
    subtitle: 'See money in, money out, and safe days.',
  },
  offer: {
    title: 'Your loan offer',
    subtitle: 'See the loan you can get and daily payback.',
  },
  repayment: {
    title: 'Your repayment',
    subtitle: 'See still to pay and try a customer payment.',
  },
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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const historyDepthRef = useRef(0);

  const stopSpeech = useCallback(() => {
    apiService.stopSpeech();
    setIsSpeaking(false);
  }, []);

  // Ensure the initial URL hash matches the active Simple step without adding history clutter
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentHashStep = parseStepFromHash(window.location.hash);
    if (currentHashStep !== step) {
      window.history.replaceState({ simpleStep: step }, '', `#${step}`);
    } else if (!window.history.state?.simpleStep) {
      window.history.replaceState({ simpleStep: step }, '', `#${step}`);
    }
  }, []);

  // Sync with browser Back/Forward and Android hardware Back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = (stateStep?: unknown) => {
      stopSpeech();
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
  }, [stopSpeech]);

  // Cancel speech on unmount
  useEffect(() => {
    return () => {
      apiService.stopSpeech();
    };
  }, []);

  const navigateToStep = useCallback(
    (target: SimpleStepId) => {
      stopSpeech();
      setShowHelp(false);
      if (target === step) return;
      if (typeof window !== 'undefined') {
        window.history.pushState({ simpleStep: target }, '', `#${target}`);
        historyDepthRef.current += 1;
      }
      setStep(target);
    },
    [step, stopSpeech]
  );

  const handleNext = useCallback(() => {
    const next = getNextStep(step);
    if (next) navigateToStep(next);
  }, [navigateToStep, step]);

  const handleBack = useCallback(() => {
    stopSpeech();
    setShowHelp(false);
    const prev = getPrevStep(step);
    if (!prev) return;

    if (typeof window !== 'undefined' && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }

    if (typeof window !== 'undefined') {
      window.history.replaceState({ simpleStep: prev }, '', `#${prev}`);
    }
    setStep(prev);
  }, [step, stopSpeech]);

  const handleListenAgain = useCallback(() => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    const copy = STEP_COPY[step];
    apiService.speakText(
      `${copy.title}. ${copy.subtitle}`,
      flow.selectedLanguage,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false),
      () => setIsSpeaking(false)
    );
  }, [flow.selectedLanguage, isSpeaking, step, stopSpeech]);

  const handleSwitchToAdvanced = useCallback(() => {
    stopSpeech();
    onSwitchToAdvanced();
  }, [onSwitchToAdvanced, stopSpeech]);

  const currentCopy = STEP_COPY[step];
  const nextStep = getNextStep(step);
  const prevStep = getPrevStep(step);

  return (
    <SimpleLayout
      currentStep={getStepNumber(step)}
      isSpeaking={isSpeaking}
      onHome={() => navigateToStep('language')}
      onListenAgain={handleListenAgain}
      onLanguage={() => navigateToStep('language')}
      onHelp={() => setShowHelp((prev) => !prev)}
      onSwitchToAdvanced={handleSwitchToAdvanced}
      demoNotice="This is a demonstration. Not a real loan offer."
    >
      {showHelp && (
        <div
          role="region"
          aria-label="Help"
          className="rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-4 shadow-sm"
        >
          <p className="text-[18px] font-bold text-[var(--simple-ink)]">
            Tap Next to move forward. Tap Back to go back.
          </p>
          <div className="mt-3">
            <BigButton
              icon={<X className="h-6 w-6" />}
              label="Close help"
              spokenLabel="Close help"
              variant="secondary"
              onClick={() => setShowHelp(false)}
            />
          </div>
        </div>
      )}

      <PlaceholderScreen
        title={currentCopy.title}
        subtitle={currentCopy.subtitle}
        onNext={nextStep ? handleNext : undefined}
        onBack={prevStep ? handleBack : undefined}
      />
    </SimpleLayout>
  );
};

export default SimpleApp;
