import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useAppFlowState } from './hooks/useAppFlowState';
import { SimpleApp } from './simple/SimpleApp';
import { loadUiMode, saveUiMode, UiMode } from './simple/stepMachine';

const AdvancedApp = lazy(() => import('./advanced/AdvancedApp'));

function AdvancedLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-[#F4F6FB] p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-14 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-32 animate-pulse rounded-3xl bg-slate-200" />
      </div>
    </div>
  );
}

export default function App() {
  const [uiMode, setUiMode] = useState<UiMode>(() => loadUiMode());
  const [isLaptopLayout, setIsLaptopLayout] = useState(() =>
    typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches
  );
  const flow = useAppFlowState();

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const syncLayout = () => setIsLaptopLayout(query.matches);
    syncLayout();
    query.addEventListener('change', syncLayout);
    return () => query.removeEventListener('change', syncLayout);
  }, []);

  const handleSwitchMode = (nextMode: UiMode) => {
    saveUiMode(nextMode);
    setUiMode(nextMode);
  };

  if (uiMode === 'advanced' && isLaptopLayout) {
    return (
      <Suspense fallback={<AdvancedLoadingSkeleton />}>
        <AdvancedApp
          flow={flow}
          onSwitchToSimple={() => handleSwitchMode('simple')}
        />
      </Suspense>
    );
  }

  return (
    <SimpleApp
      flow={flow}
      onSwitchToAdvanced={() => handleSwitchMode('advanced')}
    />
  );
}
