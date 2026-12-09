import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register service worker (web mode only — not in Electron)
if ('serviceWorker' in navigator && typeof window !== 'undefined' && !('nexusAPI' in (window as unknown as Record<string, unknown>))) {
  (window as Window).addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
