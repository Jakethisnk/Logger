import React from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store';
import { App } from './App';
import { inClaudePreview } from './platform';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StoreProvider>
    <App />
  </StoreProvider>,
);

// Offline support for the installed app. Claude preview pages don't allow service workers.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !inClaudePreview()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline mode unavailable */ });
  });
}
