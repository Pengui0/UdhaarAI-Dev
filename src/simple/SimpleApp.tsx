import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Gauge, X } from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { BigButton } from './components/BigButton';
import { VoiceMicButton } from './components/VoiceMicButton';
import { LanguageScreen } from './screens/LanguageScreen';
import { PickShopScreen } from './screens/PickShopScreen';
import { ShopHealthScreen } from './screens/ShopHealthScreen';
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
  formatSimpleRupees,
  loadSavedLanguage,
  saveLanguage,
  t,
} from './i18n';
import { computeHealthTrafficLight } from './healthSignal';
import { simpleSpeech, type SimpleSpeechState } from './speech';
import { useVoiceCommands, type VoiceCommandAction } from './useVoiceCommands';
import { AppFlowState } from '../hooks/useAppFlowState';
import type { CashflowReportData, LanguageCode } from '../types';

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
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [voiceShopRequest, setVoiceShopRequest] = useState<
    'tea' | 'vegetable' | 'mobile' | null
  >(null);
  const [offerConfirmOpen, setOfferConfirmOpen] = useState(false);
  const [speechState, setSpeechState] = useState<SimpleSpeechState>(() =>
    simpleSpeech.getState()
  );
  const [showHelp, setShowHelp] = useState(false);
  const historyDepthRef = useRef(0);
  const lastSpokenStepRef = useRef<string | null>(null);
  const hasSpokenDemoNoticeRef = useRef(false);

  const lang = flow.selectedLanguage;

  useEffect(() => {
    const saved = loadSavedLanguage();
    applyDocumentLanguage(saved);
    if (saved !== flow.selectedLanguage) {
      flow.setSelectedLanguage(saved);
    }
    return simpleSpeech.subscribe(setSpeechState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentHashStep = parseStepFromHash(window.location.hash);
    if (currentHashStep !== step || !window.history.state?.simpleStep) {
      window.history.replaceState({ simpleStep: step }, '', `#${step}`);
    }
  }, []);

  const getSpokenSentenceForStep = useCallback(
    (targetStep: SimpleStepId, activeLang: LanguageCode): string => {
      if (targetStep === 'health' && flow.reportData) {
        const signal = computeHealthTrafficLight({
          avgMonthlyIncome: flow.reportData.avgMonthlyIncome,
          avgMonthlyExpenses: flow.reportData.avgMonthlyExpenses,
          volatilityScore: flow.reportData.volatilityScore,
          volatilityLabel: flow.reportData.volatilityLabel,
          lowBalanceDays: flow.reportData.lowBalanceDays,
          topCustomerConcentration: flow.reportData.topCustomerConcentration,
        });
        const healthSummary = t(activeLang, 'health.spokenSummary', {
          word: t(activeLang, signal.wordKey),
          moneyIn: formatSimpleRupees(flow.reportData.avgMonthlyIncome),
          moneyOut: formatSimpleRupees(flow.reportData.avgMonthlyExpenses),
        });
        if (!hasSpokenDemoNoticeRef.current) {
          hasSpokenDemoNoticeRef.current = true;
          return `${t(activeLang, 'demo.spokenOnce')} ${healthSummary}`;
        }
        return healthSummary;
      }

      const title = t(activeLang, STEP_TITLE_KEYS[targetStep]);
      const help = t(activeLang, STEP_HELP_KEYS[targetStep]);
      return `${title}. ${help}`;
    },
    [flow.reportData]
  );

  // Speak screen's main sentence on entry once audio has been unlocked
  useEffect(() => {
    if (!speechState.audioUnlocked) return;
    const entryKey = `${step}::${lang}::${flow.reportData?.reportId || ''}`;
    if (lastSpokenStepRef.current === entryKey) return;
    lastSpokenStepRef.current = entryKey;
    void simpleSpeech.speak(getSpokenSentenceForStep(step, lang), lang);
  }, [
    flow.reportData?.reportId,
    getSpokenSentenceForStep,
    lang,
    speechState.audioUnlocked,
    step,
  ]);

  const navigateToStep = useCallback(
    (target: SimpleStepId) => {
      simpleSpeech.stop();
      setShowHelp(false);
      setOfferConfirmOpen(false);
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
    setOfferConfirmOpen(false);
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
      lastSpokenStepRef.current = `language::${nextLang}::${flow.reportData?.reportId || ''}`;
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

  const handleShopParsed = useCallback(
    (report: CashflowReportData, shopId: string) => {
      flow.applyParsedReport(report);
      setSelectedShopId(shopId);
      navigateToStep('health');
    },
    [flow, navigateToStep]
  );

  const handleVoiceCommand = useCallback(
    (action: VoiceCommandAction) => {
      simpleSpeech.unlock();
      if (action === 'help') {
        setShowHelp(true);
        void simpleSpeech.speak(t(lang, 'help.body'), lang);
        return;
      }
      if (action === 'repeat') {
        void simpleSpeech.speak(getSpokenSentenceForStep(step, lang), lang);
        return;
      }
      if (action === 'back') {
        handleBack();
        return;
      }
      if (action === 'no') {
        setShowHelp(false);
        setOfferConfirmOpen(false);
        return;
      }
      if (step === 'shop' && (action === 'tea' || action === 'vegetable' || action === 'mobile')) {
        setVoiceShopRequest(action);
        return;
      }
      if (step === 'offer' && action === 'yes') {
        // Never commit money by voice alone; open on-screen confirmation requiring a tap.
        setOfferConfirmOpen(true);
        return;
      }
      if (action === 'next') {
        if (step === 'shop' && !flow.reportData) {
          return;
        }
        handleNext();
      }
    },
    [flow.reportData, getSpokenSentenceForStep, handleBack, handleNext, lang, step]
  );

  const voice = useVoiceCommands({
    lang,
    includeShopNames: step === 'shop',
    onCommand: handleVoiceCommand,
  });

  // Sync browser Back/Forward & Android hardware Back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = (stateStep?: unknown) => {
      simpleSpeech.stop();
      voice.resetFeedback();
      setShowHelp(false);
      setOfferConfirmOpen(false);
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
  }, [voice]);

  useEffect(() => {
    voice.resetFeedback();
  }, [step]);

  useEffect(() => {
    return () => {
      simpleSpeech.stop();
    };
  }, []);

  const handleSwitchToAdvanced = useCallback(() => {
    simpleSpeech.stop();
    voice.stopListening();
    onSwitchToAdvanced();
  }, [onSwitchToAdvanced, voice]);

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
      demoNotice={step === 'health' ? undefined : t(lang, 'demo.notice')}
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

      {voice.isSupported && (
        <VoiceMicButton
          lang={lang}
          status={voice.status}
          heardText={voice.heardText}
          message={voice.message}
          onStart={voice.startListening}
          onStop={voice.stopListening}
        />
      )}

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

      {step === 'language' && (
        <LanguageScreen
          selectedLanguage={lang}
          onSelectLanguage={handleSelectLanguage}
          onNext={handleNext}
        />
      )}

      {step === 'shop' && (
        <PickShopScreen
          lang={lang}
          selectedShopId={selectedShopId}
          voiceShopRequest={voiceShopRequest}
          onClearVoiceShopRequest={() => setVoiceShopRequest(null)}
          onShopParsed={handleShopParsed}
          onBack={handleBack}
        />
      )}

      {step === 'health' &&
        (flow.reportData ? (
          <ShopHealthScreen
            lang={lang}
            report={flow.reportData}
            onNext={handleNext}
            onBack={handleBack}
          />
        ) : (
          <PlaceholderScreen
            title={t(lang, 'shop.title')}
            subtitle={t(lang, 'shop.subtitle')}
            nextLabel={t(lang, 'common.back')}
            backLabel={t(lang, 'common.back')}
            onNext={() => navigateToStep('shop')}
          />
        ))}

      {(step === 'offer' || step === 'repayment') && (
        <>
          {step === 'offer' && offerConfirmOpen && (
            <div
              role="alert"
              className="rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-primary)] bg-[var(--simple-surface)] p-4 text-[18px] font-bold text-[var(--simple-ink)]"
            >
              {t(lang, 'offer.confirmTitle')}
            </div>
          )}
          <PlaceholderScreen
            title={t(lang, STEP_TITLE_KEYS[step])}
            subtitle={t(lang, STEP_HELP_KEYS[step])}
            nextLabel={t(lang, 'common.next')}
            backLabel={t(lang, 'common.back')}
            onNext={nextStep ? handleNext : undefined}
            onBack={prevStep ? handleBack : undefined}
          />
        </>
      )}
    </SimpleLayout>
  );
};

export default SimpleApp;
