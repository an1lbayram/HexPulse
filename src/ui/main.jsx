import React from 'react';
import { createRoot } from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import App from './App.jsx';
import '../index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('HexPulse root element was not found.');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <>
      <App />
      {import.meta.env.VERCEL && (
        <>
          <Analytics />
          <SpeedInsights />
        </>
      )}
    </>
  </React.StrictMode>,
);
