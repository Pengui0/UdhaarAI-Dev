import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { HelpSheet, getHelpSpokenText } from './components/HelpSheet';
import { LanguageBottomSheet } from './components/LanguageBottomSheet';
import { LanguageScreen } from './screens/LanguageScreen';
import { ConsentScreen } from './screens/ConsentScreen';
import { AboutShopScreen } from './screens/AboutShopScreen';
import { RecordScreen } from './screens/RecordScreen';
import { ShopHealthScreen } from './screens/ShopHealthScreen';
import { LoanOfferScreenSimple, type SelectedOfferOverride } from './screens/LoanOfferScreenSimple';
import { ReviewOfferScreen } from './screens/ReviewOfferScreen';
import { RepaymentScreenSimple } from './screens/RepaymentScreenSimple';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { SIMPLE_STEPS, SimpleAboutShop, SimpleAccountDetails, SimpleStepId } from './types';
import {
  consumePendingConsent,
  createConsentRecord,
  type SimpleConsentRecord,
} from './consentController';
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
import { resolveLoanDecision } from './offerController';
import { computeLoanReviewTotals } from './reviewHoldController';
import { hasSeenFirstRunGuide, markFirstRunGuideSeen } from './guideState';
import { simpleSpeech, type SimpleSpeechState } from './speech';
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

const SIMPLE_FLOW_STORAGE_KEY = 'udhaarai-simple-flow';
interface SavedSimpleFlow {
  step?: SimpleStepId;
  aboutShop?: SimpleAboutShop;
  selectedShopId?: string | null;
  hasConsented?: boolean;
  pendingConsent?: SimpleConsentRecord | null;
}

function readSavedSimpleFlow(): SavedSimpleFlow {
  if (typeof window === 'undefined') return {};
  try {
    const value = JSON.parse(localStorage.getItem(SIMPLE_FLOW_STORAGE_KEY) || '{}') as SavedSimpleFlow;
    if (!value || typeof value !== 'object') return {};
    const validConsent =
      value.pendingConsent &&
      typeof value.pendingConsent.version === 'string' &&
      typeof value.pendingConsent.timestamp === 'string'
        ? value.pendingConsent
        : null;
    return {
      step: SIMPLE_STEPS.includes(value.step as SimpleStepId) ? value.step : undefined,
      aboutShop: value.aboutShop && typeof value.aboutShop.ownerName === 'string'
        ? value.aboutShop
        : undefined,
      selectedShopId: typeof value.selectedShopId === 'string' ? value.selectedShopId : null,
      hasConsented: value.hasConsented === true,
      pendingConsent: validConsent,
    };
  } catch {
    try { localStorage.removeItem(SIMPLE_FLOW_STORAGE_KEY); } catch { /* Storage may be blocked. */ }
    return {};
  }
}

export interface SimpleAppProps {
  flow: AppFlowState;
  onSwitchToAdvanced: () => void;
}

export const SimpleApp: React.FC<SimpleAppProps> = ({
  flow,
  onSwitchToAdvanced,
}) => {
  const [savedSimpleFlow] = useState(readSavedSimpleFlow);
  const hasConsentedRef = useRef(Boolean(savedSimpleFlow.hasConsented));
  const pendingConsentRef = useRef<SimpleConsentRecord | null>(savedSimpleFlow.pendingConsent ?? null);
  const [step, setStep] = useState<SimpleStepId>(() => {
    if (typeof window === 'undefined') return 'language';
    const initial = savedSimpleFlow.step ?? parseStepFromHash(window.location.hash) ?? 'language';
    return guardStep(initial, Boolean(savedSimpleFlow.hasConsented));
  });
  const [aboutShop, setAboutShop] = useState<SimpleAboutShop>(savedSimpleFlow.aboutShop ?? {
    ownerName: '',
    shopType: 'tea-stall',
    shopName: '',
    yearsInBusiness: '1_to_3',
    udyamNumber: '',
  });
  const [accountDetails, setAccountDetails] = useState<SimpleAccountDetails>({
    accountType: 'current',
    bankLabel: '',
    accountHolderName: '',
    last4Digits: '',
  });
  const [selectedShopId, setSelectedShopId] = useState<string | null>(savedSimpleFlow.selectedShopId ?? null);
  const [selectedOfferOverride, setSelectedOfferOverride] = useState<SelectedOfferOverride | null>(null);
  const [showFirstRunGuide, setShowFirstRunGuide] = useState(false);
  const [speechState, setSpeechState] = useState<SimpleSpeechState>(() =>
    simpleSpeech.getState()
  );
  const [showHelp, setShowHelp] = useState(false);
  const [showLanguageSheet, setShowLanguageSheet] = useState(false);
  const historyDepthRef = useRef(0);
  const lastSpokenStepRef = useRef<string | null>(null);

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

  useEffect(() => {
    try {
      localStorage.setItem(SIMPLE_FLOW_STORAGE_KEY, JSON.stringify({
        step,
        aboutShop,
        selectedShopId,
        hasConsented: hasConsentedRef.current,
        pendingConsent: pendingConsentRef.current,
      } satisfies SavedSimpleFlow));
    } catch { /* Ignore blocked or full storage. */ }
  }, [aboutShop, selectedShopId, step]);

  const getSpokenSentenceForStep = useCallback(
    (targetStep: SimpleStepId, activeLang: LanguageCode): string => {
      if (targetStep === 'record') {
        return `${t(activeLang, 'shop.title')}. ${t(activeLang, 'help.shop')} ${t(activeLang, 'record.useSample')}. ${t(activeLang, 'record.uploadOwn')}.`;
      }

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
        return healthSummary;
      }

      if (targetStep === 'offer' && flow.reportData) {
        const decision = resolveLoanDecision(flow.reportData);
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

      if (targetStep === 'review' && !flow.reportData) {
        return `${t(activeLang, 'shop.title')}. ${t(activeLang, 'shop.subtitle')}`;
      }

      if (targetStep === 'review' && flow.reportData) {
        const decision = resolveLoanDecision(flow.reportData);
        if (decision !== 'ELIGIBLE') {
          return decision === 'NEEDS_MORE_DATA'
            ? `${t(activeLang, 'offer.needsMoreDataTitle')}. ${t(activeLang, 'offer.needsMoreDataBody')}`
            : `${t(activeLang, 'offer.notYetTitle')}. ${t(activeLang, 'offer.notYetBody')}`;
        }
        const reviewReport = selectedOfferOverride
          ? {
              ...flow.reportData,
              eligibleAmount: selectedOfferOverride.amount,
              tenureMonths: selectedOfferOverride.tenureMonths,
              interestRate: selectedOfferOverride.interestRateMonthly,
              skimRatePercent: selectedOfferOverride.skimRatePercent,
            }
          : flow.reportData;
        const totals = computeLoanReviewTotals(
          reviewReport.eligibleAmount,
          reviewReport.tenureMonths,
          reviewReport.interestRate
        );
        return t(activeLang, 'review.spokenSummary', {
          amount: formatSimpleRupees(reviewReport.eligibleAmount),
          months: reviewReport.tenureMonths,
          monthly: formatSimpleRupees(totals.monthlyCost),
          total: formatSimpleRupees(totals.totalToRepay),
        });
      }

      if (targetStep === 'repayment' && flow.activeLoan) {
        return t(activeLang, 'repay.spokenSummary', {
          amount: formatSimpleRupees(flow.activeLoan.outstandingBalance),
        });
      }

      if (targetStep === 'consent') {
        return `${t(activeLang, 'consent.heroTitle')}. ${t(activeLang, 'consent.heroSubtitle')} ${t(activeLang, 'consent.readScopeNote')}`;
      }

      const title = t(activeLang, STEP_TITLE_KEYS[targetStep]);
      const help = t(activeLang, STEP_HELP_KEYS[targetStep]);
      return `${title}. ${help}`;
    },
    [flow.activeLoan, flow.reportData, selectedOfferOverride]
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
      const consentSafeTarget = guardStep(target, effectiveConsent);
      const needsShopDetails =
        SIMPLE_STEPS.indexOf(consentSafeTarget) >= SIMPLE_STEPS.indexOf('record') &&
        !aboutShop.ownerName.trim();
      const safeTarget = needsShopDetails ? 'about' : consentSafeTarget;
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
    [aboutShop.ownerName, step]
  );

  const handleConsentAgree = useCallback(() => {
    hasConsentedRef.current = true;
    const record = createConsentRecord();
    pendingConsentRef.current = record;
    navigateToStep('about', true);
  }, [navigateToStep]);

  const handleConsentNoThanks = useCallback(() => {
    hasConsentedRef.current = false;
    pendingConsentRef.current = null;
    navigateToStep('language', false);
  }, [navigateToStep]);

  const handleConsumeConsent = useCallback(() => {
    const { consentPayload, remainingConsent } = consumePendingConsent(pendingConsentRef.current);
    pendingConsentRef.current = remainingConsent;
    return consentPayload;
  }, []);

  const handleDataDeleted = useCallback(() => {
    hasConsentedRef.current = false;
    pendingConsentRef.current = null;
    setSelectedShopId(null);
    setSelectedOfferOverride(null);
    setAboutShop({
      ownerName: '',
      shopType: 'tea-stall',
      shopName: '',
      yearsInBusiness: '1_to_3',
      udyamNumber: '',
    });
    setAccountDetails({
      accountType: 'current',
      bankLabel: '',
      accountHolderName: '',
      last4Digits: '',
    });
    flow.clearAllData();
    try {
      localStorage.removeItem(SIMPLE_FLOW_STORAGE_KEY);
    } catch { /* Storage may be blocked. */ }
  }, [flow]);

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
      setSelectedOfferOverride(null);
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

  // Sync browser Back/Forward & Android hardware Back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = (stateStep?: unknown) => {
      simpleSpeech.stop();
      lastSpokenStepRef.current = null;
      setShowHelp(false);
      const fromState =
        typeof stateStep === 'string' ? parseStepFromHash(`#${stateStep}`) : null;
      const fromHash = parseStepFromHash(window.location.hash);
      const rawStep = fromState ?? fromHash ?? 'language';
      const consentSafeStep = guardStep(rawStep, hasConsentedRef.current);
      const needsShopDetails =
        SIMPLE_STEPS.indexOf(consentSafeStep) >= SIMPLE_STEPS.indexOf('record') &&
        !aboutShop.ownerName.trim();
      const resolved = needsShopDetails ? 'about' : consentSafeStep;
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
  }, [aboutShop.ownerName]);

  useEffect(() => {
    return () => {
      simpleSpeech.stop();
    };
  }, []);

  const handleSwitchToAdvanced = useCallback(() => {
    simpleSpeech.stop();
    onSwitchToAdvanced();
  }, [onSwitchToAdvanced]);

  const stepNumber = getStepNumber(step);
  const totalSteps = SIMPLE_STEPS.length;

  return (
    <SimpleLayout
      currentStep={stepNumber}
      totalSteps={totalSteps}
      stepLabel={t(lang, 'common.stepOf', { current: stepNumber, total: totalSteps })}
      screenTitle={t(lang, STEP_TITLE_KEYS[step])}
      languageChip={t(lang, 'header.langChip')}
      isSpeaking={speechState.isSpeaking}
      hasBottomBar
      listenLabel={t(lang, 'floating.listen')}
      stopLabel={t(lang, 'floating.stop')}
      listenHintLabel={t(lang, 'floating.listenHint')}
      onBack={handleBack}
      onHome={() => navigateToStep('language')}
      onListenAgain={handleListenAgain}
      onReplaySlowly={handleReplayEverythingSlowly}
      onLanguage={() => setShowLanguageSheet(true)}
      onHelp={handleToggleHelp}
      onSwitchToAdvanced={handleSwitchToAdvanced}
      headerLabels={{
        home: t(lang, 'header.home'),
        listenAgain: t(lang, 'header.listenAgain'),
        stopListening: t(lang, 'header.stop'),
        language: t(lang, 'header.language'),
        help: t(lang, 'header.help'),
        back: t(lang, 'common.back'),
      }}
      advancedViewLabel={t(lang, 'footer.advancedView')}
    >
      {/* Screen reader live region announcing spoken status changes */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {speechState.lastSpokenText}
      </div>

      {speechState.hasNoVoiceWarning && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[var(--simple-radius-btn)] border border-[var(--simple-warn)] bg-[var(--simple-surface)] px-3.5 py-2.5 text-[14px] font-semibold text-[var(--simple-warn)]"
        >
          <AlertCircle aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={2} />
          <span>{t(lang, 'audio.noVoiceNotice')}</span>
        </div>
      )}

      {showHelp && (
        <HelpSheet
          lang={lang}
          step={step}
          isSpeaking={speechState.isSpeaking}
          onToggleSpeak={handleListenAgain}
          onReplaySlowly={handleReplayEverythingSlowly}
          onClose={() => {
            simpleSpeech.stop();
            setShowHelp(false);
          }}
        />
      )}

      <LanguageBottomSheet
        open={showLanguageSheet}
        selectedLanguage={lang}
        title={t(lang, 'header.chooseLanguage')}
        homeLabel={t(lang, 'header.home')}
        closeLabel={t(lang, 'common.close')}
        onSelectLanguage={handleSelectLanguage}
        onGoHome={() => navigateToStep('language')}
        onClose={() => setShowLanguageSheet(false)}
      />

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
          initialConsented={hasConsentedRef.current}
          onAgree={handleConsentAgree}
          onNoThanks={handleConsentNoThanks}
          onDataDeleted={handleDataDeleted}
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
          initialReport={flow.reportData}
          accountDetails={accountDetails}
          onAccountDetailsChange={setAccountDetails}
          selectedShopId={selectedShopId}
          onConsumeConsent={handleConsumeConsent}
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
            initialOfferOverride={selectedOfferOverride}
            onOfferChanged={setSelectedOfferOverride}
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
        (flow.reportData ? (
          resolveLoanDecision(flow.reportData) === 'ELIGIBLE' ? (
            <ReviewOfferScreen
              lang={lang}
              report={
                selectedOfferOverride
                  ? {
                      ...flow.reportData,
                      eligibleAmount: selectedOfferOverride.amount,
                      tenureMonths: selectedOfferOverride.tenureMonths,
                      interestRate: selectedOfferOverride.interestRateMonthly,
                      skimRatePercent: selectedOfferOverride.skimRatePercent,
                    }
                  : flow.reportData
              }
              onLoanApproved={handleLoanApproved}
              onNotEligible={() => navigateToStep('record')}
              onBack={handleBack}
            />
          ) : (
            <LoanOfferScreenSimple
              lang={lang}
              report={flow.reportData}
              initialOfferOverride={selectedOfferOverride}
              onOfferChanged={setSelectedOfferOverride}
              onAcceptOffer={() => navigateToStep('offer')}
              onTryAnotherRecord={() => navigateToStep('record')}
              onBack={handleBack}
            />
          )
        ) : (
          <PlaceholderScreen
            title={t(lang, 'shop.title')}
            subtitle={t(lang, 'shop.subtitle')}
            nextLabel={t(lang, 'common.next')}
            backLabel={t(lang, 'common.back')}
            onNext={() => navigateToStep('record')}
          />
        ))}

      {step === 'repayment' &&
        (flow.activeLoan ? (
          <RepaymentScreenSimple
            lang={lang}
            activeLoan={flow.activeLoan}
            reportTransactions={flow.reportData?.transactions}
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
