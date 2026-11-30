import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  CalendarCheck,
  Check,
  Coffee,
  FileUp,
  ShoppingBasket,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import './simple.css';
import { SimpleLayout } from './components/SimpleLayout';
import { BigButton } from './components/BigButton';
import { PictureCard } from './components/PictureCard';
import { SpeakButton } from './components/SpeakButton';
import { StepBar } from './components/StepBar';
import { TrafficLight } from './components/TrafficLight';
import { MoneyBar } from './components/MoneyBar';
import { RupeeAmount } from './components/RupeeAmount';
import { ErrorCard } from './components/ErrorCard';
import { ScreenHeroBand } from './components/ScreenHeroBand';
import { EmptyStateCard, SkeletonList } from './components/StatePlaceholders';

export const ComponentPreview: React.FC = () => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedShop, setSelectedShop] = useState<'tea' | 'veg' | 'mobile'>('tea');
  const [lastAction, setLastAction] = useState<string>('Ready');

  return (
    <div className="min-h-screen bg-slate-200 py-2">
      <div className="mx-auto w-full max-w-[360px] overflow-x-hidden border-x-2 border-slate-400 shadow-lg">
        <SimpleLayout
          currentStep={2}
          screenTitle="Component Preview"
          languageChip="EN"
          isSpeaking={isSpeaking}
          hasBottomBar={false}
          onBack={() => setLastAction('Back tapped')}
          onHome={() => setLastAction('Home tapped')}
          onListenAgain={() => {
            setIsSpeaking((prev) => !prev);
            setLastAction('Listen toggled');
          }}
          onLanguage={() => setLastAction('Language sheet tapped')}
          onHelp={() => setLastAction('Help tapped')}
          onSwitchToAdvanced={() => setLastAction('Advanced view tapped')}
          demoNotice="Demo only. Not a real loan."
        >
          <ScreenHeroBand
            title="Component Preview"
            subtitle={`360px width check. Last tap: ${lastAction}`}
          />

          <SkeletonList count={2} />
          <EmptyStateCard title="Empty state" subtitle="Nothing here yet." />

          {/* 1. StepBar states */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">StepBar</h2>
            <StepBar currentStep={1} />
            <StepBar currentStep={2} />
            <StepBar currentStep={5} />
          </section>

          {/* 2. BigButton states */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">BigButton</h2>
            <BigButton
              icon={<Check className="h-6 w-6" />}
              label="Yes, I want it"
              spokenLabel="Yes, I want it"
              variant="primary"
              onClick={() => setLastAction('Primary tapped')}
            />
            <BigButton
              icon={<X className="h-6 w-6" />}
              label="Not now"
              spokenLabel="Not now"
              variant="secondary"
              onClick={() => setLastAction('Secondary tapped')}
            />
            <BigButton
              icon={<ArrowRight className="h-6 w-6" />}
              label="Saving"
              spokenLabel="Saving your choice"
              variant="primary"
              loading
              loadingLabel="Please wait..."
            />
            <BigButton
              icon={<ArrowRight className="h-6 w-6" />}
              label="Disabled button"
              spokenLabel="Disabled button"
              variant="secondary"
              disabled
            />
          </section>

          {/* 3. PictureCard states */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">PictureCard</h2>
            <PictureCard
              picture={<Coffee className="h-8 w-8 text-[var(--simple-ink)]" />}
              title="Tea stall"
              subtitle="हिन्दी • চা • चाय"
              spokenLabel="Tea stall"
              selected={selectedShop === 'tea'}
              onClick={() => setSelectedShop('tea')}
            />
            <PictureCard
              picture={<ShoppingBasket className="h-8 w-8 text-[var(--simple-ink)]" />}
              title="Vegetable seller"
              subtitle="Daily QR sales"
              spokenLabel="Vegetable seller"
              selected={selectedShop === 'veg'}
              onClick={() => setSelectedShop('veg')}
            />
            <PictureCard
              picture={<Smartphone className="h-8 w-8 text-[var(--simple-ink)]" />}
              title="Mobile repair"
              subtitle="Disabled sample"
              spokenLabel="Mobile repair"
              disabled
            />
            <PictureCard
              picture={<FileUp className="h-6 w-6 text-[var(--simple-ink)]" />}
              title="Use my own statement"
              spokenLabel="Use my own statement"
              compact
              onClick={() => setLastAction('Upload tapped')}
            />
          </section>

          {/* 4. SpeakButton states */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">SpeakButton</h2>
            <div className="flex flex-col gap-3">
              <SpeakButton
                label="Listen"
                spokenLabel="Listen"
                onClick={() => setLastAction('Speak idle tapped')}
              />
              <SpeakButton
                label="Stop"
                spokenLabel="Stop"
                isPlaying
                onClick={() => setLastAction('Speak playing tapped')}
              />
              <SpeakButton
                label="Loading"
                spokenLabel="Loading voice"
                isLoading
              />
              <SpeakButton
                label="Disabled"
                spokenLabel="Voice off"
                disabled
              />
            </div>
          </section>

          {/* 5. TrafficLight states */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">TrafficLight</h2>
            <TrafficLight
              status="green"
              word="Ready"
              sentence="Your daily sales look steady."
            />
            <TrafficLight
              status="amber"
              word="Be careful"
              sentence="Some days had low money."
            />
            <TrafficLight
              status="red"
              word="Low"
              sentence="Money out is high right now."
            />
          </section>

          {/* 6. RupeeAmount & MoneyBar */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">RupeeAmount</h2>
            <div className="flex flex-col gap-2 rounded-[var(--simple-radius-card)] border-2 border-[var(--simple-border)] bg-[var(--simple-surface)] p-4">
              <RupeeAmount amount={150000} size="xl" showCoinIcon />
              <RupeeAmount amount={100} size="lg" />
              <RupeeAmount amount={0} size="md" />
            </div>

            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">MoneyBar</h2>
            <MoneyBar
              label="Money in"
              amount={85000}
              maxAmount={100000}
              icon={<ArrowDownLeft className="h-6 w-6" />}
              tone="in"
            />
            <MoneyBar
              label="Money out"
              amount={61200}
              maxAmount={100000}
              icon={<ArrowUpRight className="h-6 w-6" />}
              tone="out"
            />
            <MoneyBar
              label="Safe days"
              amount={26}
              maxAmount={30}
              valueLabel="26 days"
              icon={<CalendarCheck className="h-6 w-6" />}
              tone="neutral"
            />
            <MoneyBar
              label="Still to pay"
              amount={92000}
              maxAmount={150000}
              icon={<Wallet className="h-6 w-6" />}
              tone="loan"
              helperText="Paid back from each sale."
            />
          </section>

          {/* 7. ErrorCard */}
          <section className="space-y-3">
            <h2 className="text-[22px] font-extrabold text-[var(--simple-ink)]">ErrorCard</h2>
            <ErrorCard
              message="Could not read your payments record. Please try again."
              onRetry={() => setLastAction('Try again tapped')}
              onBack={() => setLastAction('Back tapped')}
            />
          </section>
        </SimpleLayout>
      </div>
    </div>
  );
};

export default ComponentPreview;
