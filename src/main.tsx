import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Ignore third-party browser extension errors (e.g. VPN/request-interceptor extensions
// trying to overwrite the host environment's read-only window.fetch getter).
window.addEventListener(
  'error',
  (event) => {
    const src = event.filename || '';
    const stack = (event.error as Error | undefined)?.stack || '';
    const msg = event.message || '';
    const isExtensionOrigin =
      src.startsWith('chrome-extension://') ||
      src.startsWith('moz-extension://') ||
      stack.includes('chrome-extension://');

    if (isExtensionOrigin && msg.includes('Cannot set property fetch')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(<App />);

