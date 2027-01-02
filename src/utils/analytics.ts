// ============================================================================
// Opt-In Google Analytics 4 (GA4) Loader — Placeholder Only
// Never injects or invents any Measurement ID. Activates ONLY when the site
// owner provides a real VITE_GA_MEASUREMENT_ID (e.g. G-XXXXXXXXXX) in Vercel
// / environment variables.
// ============================================================================

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID_PATTERN = /^G-[A-Z0-9]{6,16}$/i;

let analyticsInitialized = false;

export function getConfiguredGaMeasurementId(): string | null {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)
      : undefined;
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || !GA_ID_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function initAnalytics(): boolean {
  if (analyticsInitialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return analyticsInitialized;
  }

  const measurementId = getConfiguredGaMeasurementId();
  if (!measurementId) {
    return false;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, { send_page_view: false });

  if (!document.querySelector(`script[data-ga-id="${measurementId}"]`)) {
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
  const measurementId = getConfiguredGaMeasurementId();
  if (!measurementId || typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  window.gtag('event', 'page_view', {
    page_title: title,
    page_path: path,
    page_location: `https://electrocalcbd.xyz${path === '/' ? '/' : path}`,
  });
}
