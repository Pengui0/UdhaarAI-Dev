import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Gauge } from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { HelpSheet, getHelpSpokenText } from './components/HelpSheet';
import { VoiceMicButton } from './components/VoiceMicButton';
import { LanguageScreen } from './screens/LanguageScreen';
import { ConsentScreen } from './screens/ConsentScreen';
import { AboutShopScreen } from './screens/AboutShopScreen';
import { RecordScreen } from './screens/RecordScreen';
import { ShopHealthScreen } from './screens/ShopHealthScreen';
import { LoanOfferScreenSimple } from './screens/LoanOfferScreenSimple';
import { ReviewOfferScreen } from './screens/ReviewOfferScreen';
import { RepaymentScreenSimple } from './screens/RepaymentScreenSimple';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { SIMPLE_STEPS, SimpleAboutShop, SimpleStepId } from './types';
import {
  getNextStep,
  getPrevStep,
  getStepNumber,
  guardStep,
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
import { computeLoanReviewTotals } from './reviewHoldController';
import { hasSeenFirstRunGuide, markFirstRunGuideSeen } from './guideState';
import { simpleSpeech, type SimpleSpeechState } from './speech';
import { useVoiceCommands, type VoiceCommandAction } from './useVoiceCommands';
import { AppFlowState } from '../hooks/useAppFlowState';
import type { ActiveLoan, CashflowReportData, LanguageCode } from '../types';

const STEP_TITLE_KEYS: Record<SimpleStepId, SimpleStringKey> = {
  language: 'lang.title',
  consent: 'consent.title',
  about: 'about.title',
  record: 'shop.title',
  health: 'health.title',
  offer: 'offer.title',
  review: 'review.title',
  repayment: 'repay.title',
};

const STEP_HELP_KEYS: Record<SimpleStepId, SimpleStringKey> = {
  language: 'help.language',
  consent: 'help.consent',
  about: 'help.about',
  record: 'help.shop',
  health: 'help.health',
  offer: 'help.offer',
  review: 'help.review',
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
  const [hasConsented, setHasConsented] = useState(false);
  const hasConsentedRef = useRef(false);
  const [step, setStep] = useState<SimpleStepId>(() => {
    if (typeof window === 'undefined') return 'language';
    const initial = parseStepFromHash(window.location.hash) ?? 'language';
    return guardStep(initial, false);
  });
  const [aboutShop, setAboutShop] = useState<SimpleAboutShop>({
    ownerName: '',
    shopType: 'tea-stall',
    shopName: '',
    yearsInBusiness: '1_to_3',
    udyamNumber: '',
  });
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [voiceShopRequest, setVoiceShopRequest] = useState<
    'tea' | 'vegetable' | 'mobile' | null
  >(null);
  const [showFirstRunGuide, setShowFirstRunGuide] = useState(false);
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
          decision: flow.reportData.decision,
          avgMonthlyIncome: flow.reportData.avgMonthlyIncome,
          avgMonthlyExpenses: flow.reportData.avgMonthlyExpenses,
          volatilityScore: flow.reportData.volatilityScore,
          volatilityLabel: flow.reportData.volatilityLabel,
          lowBalanceDays: flow.reportData.lowBalanceDays,
          topCustomerConcentration: flow.reportData.topCustomerConcentration,
          monthsCovered: flow.reportData.monthsCovered,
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

      if (targetStep === 'offer' && flow.reportData) {
        const decision = flow.reportData.decision ?? (flow.reportData.eligibleAmount > 0 ? 'ELIGIBLE' : 'NOT_YET');
        if (decision === 'NEEDS_MORE_DATA') {
          return `${t(activeLang, 'offer.needsMoreDataTitle')}. ${t(activeLang, 'offer.needsMoreDataBody')}`;
        }
        if (decision === 'NOT_YET') {
          return `${t(activeLang, 'offer.notYetTitle')}. ${t(activeLang, 'offer.notYetBody')}`;
        }
        const skimOn100 = Math.round((Number(flow.reportData.skimRatePercent) || 0) * 10) / 10;
        const keepOn100 = Math.max(0, Math.round((100 - skimOn100) * 10) / 10);
        return t(activeLang, 'offer.spokenSummary', {
          amount: formatSimpleRupees(flow.reportData.eligibleAmount),
          skim: skimOn100,
          keep: keepOn100,
        });
      }

      if (targetStep === 'review' && flow.reportData) {
        const totals = computeLoanReviewTotals(
          flow.reportData.eligibleAmount,
          flow.reportData.tenureMonths,
          flow.reportData.interestRate
        );
        return t(activeLang, 'review.spokenSummary', {
          amount: formatSimpleRupees(flow.reportData.eligibleAmount),
          months: flow.reportData.tenureMonths,
          monthly: formatSimpleRupees(totals.monthlyCost),
          total: formatSimpleRupees(totals.totalToRepay),
        });
      }

      if (targetStep === 'repayment' && flow.activeLoan) {
        return t(activeLang, 'repay.spokenSummary', {
          amount: formatSimpleRupees(flow.activeLoan.outstandingBalance),
        });
      }

      const title = t(activeLang, STEP_TITLE_KEYS[targetStep]);
      const help = t(activeLang, STEP_HELP_KEYS[targetStep]);
      return `${title}. ${help}`;
    },
    [flow.activeLoan, flow.reportData]
  );

  // Speak screen's main sentence on entry once audio has been unlocked
  useEffect(() => {
    if (!speechState.audioUnlocked) return;
    const entryKey = `${step}::${lang}::${flow.reportData?.reportId || ''}::${flow.activeLoan?.id || ''}`;
    if (lastSpokenStepRef.current === entryKey) return;
    lastSpokenStepRef.current = entryKey;
    void simpleSpeech.speak(getSpokenSentenceForStep(step, lang), lang);
  }, [
    flow.activeLoan?.id,
    flow.reportData?.reportId,
    getSpokenSentenceForStep,
    lang,
    speechState.audioUnlocked,
    step,
  ]);

  const navigateToStep = useCallback(
    (target: SimpleStepId, overrideConsented?: boolean) => {
      simpleSpeech.stop();
      setShowHelp(false);
      const effectiveConsent = overrideConsented ?? hasConsentedRef.current;
      const safeTarget = guardStep(target, effectiveConsent);
      if (safeTarget !== 'language') {
        setShowFirstRunGuide(false);
      }
      if (safeTarget === step) {
        if (typeof window !== 'undefined' && safeTarget !== target) {
          window.history.replaceState({ simpleStep: safeTarget }, '', `#${safeTarget}`);
        }
        return;
      }
      if (typeof window !== 'undefined') {
        window.history.pushState({ simpleStep: safeTarget }, '', `#${safeTarget}`);
        historyDepthRef.current += 1;
      }
      lastSpokenStepRef.current = null;
      setStep(safeTarget);
    },
    [step]
  );

  const handleConsentAgree = useCallback(() => {
    hasConsentedRef.current = true;
    setHasConsented(true);
    navigateToStep('about', true);
  }, [navigateToStep]);

  const handleConsentNoThanks = useCallback(() => {
    hasConsentedRef.current = false;
    setHasConsented(false);
    navigateToStep('language', false);
  }, [navigateToStep]);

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
      lastSpokenStepRef.current = `language::${nextLang}::${flow.reportData?.reportId || ''}::${flow.activeLoan?.id || ''}`;

      if (!hasSeenFirstRunGuide()) {
        markFirstRunGuideSeen();
        setShowFirstRunGuide(true);
        void simpleSpeech.speak(
          `${spokenName}. ${t(nextLang, 'guide.welcome')}`,
          nextLang
        );
      } else {
        void simpleSpeech.speak(spokenName, nextLang);
      }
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

  const handleToggleHelp = useCallback(() => {
    simpleSpeech.unlock();
    setShowHelp((prev) => {
      const next = !prev;
      if (next) {
        void simpleSpeech.speak(getHelpSpokenText(lang, step), lang);
      } else {
        simpleSpeech.stop();
      }
      return next;
    });
  }, [lang, step]);

  const handleReplayEverythingSlowly = useCallback(() => {
    simpleSpeech.unlock();
    simpleSpeech.setSlowMode(true);
    const fullText = `${getSpokenSentenceForStep(step, lang)} ${getHelpSpokenText(lang, step)}`;
    void simpleSpeech.speak(fullText, lang);
  }, [getSpokenSentenceForStep, lang, step]);

  const handleShopParsed = useCallback(
    (report: CashflowReportData, shopId: string) => {
      flow.applyParsedReport(report);
      setSelectedShopId(shopId);
    },
    [flow]
  );

  const handleLoanApproved = useCallback(
    (loan: ActiveLoan) => {
      flow.handleLoanApproved(loan);
      navigateToStep('repayment');
    },
    [flow, navigateToStep]
  );

  const handleRecoverLoan = useCallback(() => {
    flow.handleExpiredDemoLoan();
    navigateToStep('offer');
  }, [flow, navigateToStep]);

  const handleVoiceCommand = useCallback(
    (action: VoiceCommandAction) => {
      simpleSpeech.unlock();
      if (action === 'help') {
        setShowHelp(true);
        void simpleSpeech.speak(getHelpSpokenText(lang, step), lang);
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
        if (step === 'review') handleBack();
        return;
      }
      if (step === 'record' && (action === 'tea' || action === 'vegetable' || action === 'mobile')) {
        setVoiceShopRequest(action);
        return;
      }
      if (step === 'offer' && action === 'yes') {
        // Voice moves to the review confirmation screen; disbursal still requires an explicit tap.
        if (flow.reportData?.decision === 'ELIGIBLE') {
          navigateToStep('review');
        }
        return;
      }
      if (action === 'next') {
        if (step === 'consent' && !hasConsentedRef.current) return;
        if (step === 'record' && (!flow.reportData || flow.reportData.decision === 'NEEDS_MORE_DATA')) return;
        if (step === 'offer' && flow.reportData?.decision !== 'ELIGIBLE') return;
        if (step === 'review') return; // Never trigger loan disbursal via voice command
        handleNext();
      }
    },
    [
      flow.reportData,
      getSpokenSentenceForStep,
      handleBack,
      handleNext,
      lang,
      navigateToStep,
      step,
    ]
  );

  const voice = useVoiceCommands({
    lang,
    includeShopNames: step === 'record',
    onCommand: handleVoiceCommand,
  });

  // Sync browser Back/Forward & Android hardware Back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = (stateStep?: unknown) => {
      simpleSpeech.stop();
      voice.resetFeedback();
      setShowHelp(false);
      const fromState =
        typeof stateStep === 'string' ? parseStepFromHash(`#${stateStep}`) : null;
      const fromHash = parseStepFromHash(window.location.hash);
      const rawStep = fromState ?? fromHash ?? 'language';
      const resolved = guardStep(rawStep, hasConsentedRef.current);
      if (resolved !== rawStep) {
        window.history.replaceState({ simpleStep: resolved }, '', `#${resolved}`);
      }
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

  const stepNumber = getStepNumber(step);
  const totalSteps = SIMPLE_STEPS.length;
  const screenHasTopDemoNotice =
    step === 'consent' ||
    step === 'health' ||
    step === 'offer' ||
    step === 'review' ||
    step === 'repayment';

  return (
    <SimpleLayout
      currentStep={stepNumber}
      totalSteps={totalSteps}
      stepLabel={t(lang, 'common.stepOf', { current: stepNumber, total: totalSteps })}
      isSpeaking={speechState.isSpeaking}
      onHome={() => navigateToStep('language')}
      onListenAgain={handleListenAgain}
      onLanguage={() => navigateToStep('language')}
      onHelp={handleToggleHelp}
      onSwitchToAdvanced={handleSwitchToAdvanced}
      headerLabels={{
        home: t(lang, 'header.home'),
        listenAgain: t(lang, 'header.listenAgain'),
        stopListening: t(lang, 'header.stop'),
        language: t(lang, 'header.language'),
        help: t(lang, 'header.help'),
      }}
      advancedViewLabel={t(lang, 'footer.advancedView')}
      demoNotice={screenHasTopDemoNotice ? undefined : t(lang, 'demo.notice')}
    >
      {/* Screen reader live region announcing spoken status changes */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {speechState.lastSpokenText}
      </div>

      {/* Slower speech toggle + optional device voice notice */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => simpleSpeech.toggleSlowMode()}
          aria-pressed={speechState.isSlow}
          aria-label={t(lang, speechState.isSlow ? 'header.normalSpeed' : 'header.slower')}
          data-spoken-label={t(lang, 'header.slower')}
          className={`simple-tap-target inline-flex items-center gap-2 rounded-[var(--simple-radius-btn)] border-2 px-3.5 py-2 text-[18px] font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--simple-ink)] cursor-pointer ${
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
        <HelpSheet
          lang={lang}
          step={step}
          onReplaySlowly={handleReplayEverythingSlowly}
          onClose={() => {
            simpleSpeech.stop();
            setShowHelp(false);
          }}
        />
      )}

      {step === 'language' && (
        <LanguageScreen
          selectedLanguage={lang}
          showFirstRunGuide={showFirstRunGuide}
          onSelectLanguage={handleSelectLanguage}
          onNext={handleNext}
        />
      )}

      {step === 'consent' && (
        <ConsentScreen
          lang={lang}
          onAgree={handleConsentAgree}
          onNoThanks={handleConsentNoThanks}
        />
      )}

      {step === 'about' && (
        <AboutShopScreen
          lang={lang}
          about={aboutShop}
          onChange={setAboutShop}
          onNext={handleNext}
          onBack={handleBack}
        />
      )}

      {step === 'record' && (
        <RecordScreen
          lang={lang}
          about={aboutShop}
          selectedShopId={selectedShopId}
          voiceShopRequest={voiceShopRequest}
          onClearVoiceShopRequest={() => setVoiceShopRequest(null)}
          onShopParsed={handleShopParsed}
          onNext={handleNext}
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
            onNext={() => navigateToStep('record')}
          />
        ))}

      {step === 'offer' &&
        (flow.reportData ? (
          <LoanOfferScreenSimple
            lang={lang}
            report={flow.reportData}
            onAcceptOffer={() => navigateToStep('review')}
            onTryAnotherRecord={() => navigateToStep('record')}
            onBack={handleBack}
          />
        ) : (
          <PlaceholderScreen
            title={t(lang, 'shop.title')}
            subtitle={t(lang, 'shop.subtitle')}
            nextLabel={t(lang, 'common.back')}
            backLabel={t(lang, 'common.back')}
            onNext={() => navigateToStep('record')}
          />
        ))}

      {step === 'review' &&
        (flow.reportData && flow.reportData.decision === 'ELIGIBLE' ? (
          <ReviewOfferScreen
            lang={lang}
            report={flow.reportData}
            onLoanApproved={handleLoanApproved}
            onNotEligible={() => navigateToStep('record')}
            onBack={handleBack}
          />
        ) : (
          <PlaceholderScreen
            title={t(lang, 'offer.title')}
            subtitle={t(lang, 'offer.notYetBody')}
            nextLabel={t(lang, 'common.back')}
            backLabel={t(lang, 'common.back')}
            onNext={() => navigateToStep(flow.reportData ? 'offer' : 'record')}
          />
        ))}

      {step === 'repayment' &&
        (flow.activeLoan ? (
          <RepaymentScreenSimple
            lang={lang}
            activeLoan={flow.activeLoan}
            onUpdateLoan={(updated) => flow.setActiveLoan(updated)}
            onRecoverLoan={handleRecoverLoan}
            onBack={handleBack}
          />
        ) : (
          <PlaceholderScreen
            title={t(lang, 'offer.title')}
            subtitle={t(lang, 'offer.loanYouCanGet')}
            nextLabel={t(lang, 'common.back')}
            backLabel={t(lang, 'common.back')}
            onNext={() => navigateToStep(flow.reportData ? 'offer' : 'record')}
          />
        ))}
    </SimpleLayout>
  );
};

export default SimpleApp;
