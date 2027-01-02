// ============================================================================
// Google Analytics 4 (GA4) Integration — ElectroCalc BD
// Reads VITE_GA_MEASUREMENT_ID from environment, defaulting to the site
// owner's verified GA4 Measurement ID (G-N9PSNESJCR).
// ============================================================================

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __ELECTROCALC_GA_INITIAL_PATH__?: string;
  }
}

export const DEFAULT_GA_MEASUREMENT_ID = 'G-N9PSNESJCR';

const GA_ID_PATTERN = /^G-[A-Z0-9]{6,16}$/i;

let analyticsInitialized = false;
let skippedInitialPageView = false;

export function getConfiguredGaMeasurementId(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)
      : undefined;
  const trimmed = raw?.trim() ?? '';
  if (trimmed && GA_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_GA_MEASUREMENT_ID;
}

export function initAnalytics(): boolean {
  if (analyticsInitialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return analyticsInitialized;
  }

  const measurementId = getConfiguredGaMeasurementId();

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId, { send_page_view: false });
  }

  const existingTag = document.querySelector(
    `script[src*="googletagmanager.com/gtag/js?id=${measurementId}"]`
  );
  if (!existingTag) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.setAttribute('data-ga-id', measurementId);
    document.head.appendChild(script);
  }

  analyticsInitialized = true;
  return true;
}

export function trackPageView(path: string, title: string): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }

  // index.html's active gtag('config', ...) already records the initial landing hit
  if (
    !skippedInitialPageView &&
    window.__ELECTROCALC_GA_INITIAL_PATH__ &&
    window.__ELECTROCALC_GA_INITIAL_PATH__ === path
  ) {
    skippedInitialPageView = true;
    return;
  }
  skippedInitialPageView = true;

  window.gtag('event', 'page_view', {
    page_title: title,
    page_path: path,
    page_location: `https://electrocalcbd.xyz${path === '/' ? '/' : path}`,
  });
}
