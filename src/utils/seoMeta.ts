// ============================================================================
// SEO, Canonical URL, Open Graph, Twitter Card & JSON-LD Runtime Manager
// Canonical Domain: https://electrocalcbd.xyz
// ============================================================================

import { PageId } from '../types/electrical';
import {
  CANONICAL_DOMAIN,
  OG_IMAGE_URL,
  SEO_PAGES,
  buildStructuredDataGraph,
  resolvePageIdFromLocation,
} from '../data/seoContent';

export { CANONICAL_DOMAIN, OG_IMAGE_URL, SEO_PAGES, buildStructuredDataGraph, resolvePageIdFromLocation };

export interface PageSeoMeta {
  title: string;
  description: string;
  keywords: string;
  path: string;
}

export const PAGE_SEO_MAP: Record<PageId, PageSeoMeta> = Object.values(SEO_PAGES).reduce(
  (acc, cfg) => {
    acc[cfg.id] = {
      title: cfg.title,
      description: cfg.description,
      keywords: cfg.keywords,
      path: cfg.path,
    };
    return acc;
  },
  {} as Record<PageId, PageSeoMeta>
);

export function getCanonicalPath(pageId: PageId): string {
  return (SEO_PAGES[pageId] ?? SEO_PAGES.home).path;
}

export function getCanonicalShareUrl(pageId: PageId): string {
  const path = getCanonicalPath(pageId);
  return `${CANONICAL_DOMAIN}${path}`;
}

export function applyPageSeoMeta(pageId: PageId): void {
  if (typeof document === 'undefined') return;
  const page = SEO_PAGES[pageId] ?? SEO_PAGES.home;
  const fullUrl = `${CANONICAL_DOMAIN}${page.path}`;

  document.title = page.title;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, value: string) => {
    let el = document.querySelector(selector) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  setMeta('meta[name="description"]', 'name', 'description', page.description);
  setMeta('meta[name="keywords"]', 'name', 'keywords', page.keywords);

  // Open Graph (Bangla + English share text, electrocalcbd.xyz og:url & preview image)
  setMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
  setMeta('meta[property="og:site_name"]', 'property', 'og:site_name', 'ElectroCalc BD');
  setMeta('meta[property="og:locale"]', 'property', 'og:locale', 'bn_BD');
  setMeta('meta[property="og:url"]', 'property', 'og:url', fullUrl);
  setMeta('meta[property="og:title"]', 'property', 'og:title', page.ogTitle);
  setMeta('meta[property="og:description"]', 'property', 'og:description', page.ogDescription);
  setMeta('meta[property="og:image"]', 'property', 'og:image', OG_IMAGE_URL);
  setMeta('meta[property="og:image:width"]', 'property', 'og:image:width', '1200');
  setMeta('meta[property="og:image:height"]', 'property', 'og:image:height', '630');
  setMeta('meta[property="og:image:alt"]', 'property', 'og:image:alt', page.ogTitle);

  // Twitter / X Card
  setMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image');
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', page.ogTitle);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', page.ogDescription);
  setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', OG_IMAGE_URL);

  // Canonical link
  let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', fullUrl);

  // Structured data JSON-LD: WebApplication + BreadcrumbList + FAQPage
  const ldJson = JSON.stringify(buildStructuredDataGraph(pageId));
  let ldScript = document.querySelector(
    'script#electrocalc-ld-json[type="application/ld+json"]'
  ) as HTMLScriptElement | null;
  if (!ldScript) {
    // Reuse existing static JSON-LD script if present so there are never duplicate graphs
    ldScript = document.querySelector('script[type="application/ld+json"]') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.id = 'electrocalc-ld-json';
  }
  ldScript.textContent = ldJson;
}
