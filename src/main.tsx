import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const isComponentPreview =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('preview') === 'components';

const ComponentPreview = lazy(() => import('./simple/ComponentPreview'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isComponentPreview ? (
      <Suspense fallback={<div className="p-6 text-lg font-bold">Loading preview...</div>}>
        <ComponentPreview />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
