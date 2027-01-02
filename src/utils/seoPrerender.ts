// ============================================================================
// Build-Time Static SEO Prerenderer & Sitemap Generator
// Generates static HTML landing pages for every major ElectroCalc BD route
// with real Bangla + English content, formulas, worked examples, FAQs,
// internal links, canonical/OG/Twitter tags & JSON-LD (not an empty JS shell).
// ============================================================================

import type { PageId } from '../types/electrical';
import {
  CANONICAL_DOMAIN,
  OG_IMAGE_URL,
  SEO_PAGES,
  buildStructuredDataGraph,
} from '../data/seoContent';

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text).replace(/\s+/g, ' ').trim();
}

export function renderPrerenderedBodyHtml(pageId: PageId): string {
  const page = SEO_PAGES[pageId] ?? SEO_PAGES.home;
  const relatedLinksHtml = page.relatedIds
    .map((relId) => {
      const target = SEO_PAGES[relId];
      if (!target) return '';
      return `<li><a href="${escapeAttr(target.path)}">${escapeHtml(target.bnSubtitle)} — ${escapeHtml(target.h1)}</a></li>`;
    })
    .filter(Boolean)
    .join('\n          ');

  const guideHtml = page.banglaGuideParagraphs
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n        ');

  const faqHtml =
    page.faqs.length > 0
      ? `
      <section aria-label="Frequently Asked Questions">
        <h2>সাধারণ প্রশ্ন ও উত্তর (FAQ)</h2>
        <dl>
          ${page.faqs
            .map(
              (f) =>
                `<dt><strong>${escapeHtml(f.question)}</strong></dt><dd>${escapeHtml(f.answer)}</dd>`
            )
            .join('\n          ')}
        </dl>
      </section>`
      : '';

  return `
    <div id="seo-prerender-shell" style="max-width:960px;margin:0 auto;padding:24px 16px;font-family:'DM Sans','Hind Siliguri',sans-serif;color:#0f172a;line-height:1.65;">
      <header style="border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:20px;">
        <a href="/" style="font-weight:800;font-size:18px;color:#0B1F3A;text-decoration:none;">ElectroCalc BD</a>
        <nav aria-label="Breadcrumb" style="font-size:13px;color:#475569;margin-top:6px;">
          <a href="/">Home</a> &rsaquo; <a href="/calculators">Calculators</a>${
            page.id !== 'home' && page.id !== 'calculators'
              ? ` &rsaquo; <span>${escapeHtml(page.h1)}</span>`
              : ''
          }
        </nav>
      </header>
      <main>
        <h1 style="font-size:26px;font-weight:800;color:#0B1F3A;margin:0 0 6px;">${escapeHtml(page.h1)}</h1>
        <p style="font-size:15px;font-weight:600;color:#b45309;margin:0 0 14px;">${escapeHtml(page.bnSubtitle)}</p>
        <p style="background:#ecfdf5;border:1px solid #a7f3d0;padding:12px 14px;border-radius:10px;color:#065f46;font-weight:500;">${escapeHtml(page.answerFirstBn)}</p>
        <section aria-label="Formula and Worked Example" style="margin:18px 0;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
          <h2 style="font-size:16px;margin:0 0 6px;color:#0B1F3A;">Formula &amp; Worked Example (সূত্র ও উদাহরণ)</h2>
          <p style="font-family:'JetBrains Mono',monospace;font-size:13px;margin:0 0 8px;"><strong>Formula:</strong> ${escapeHtml(page.formulaSummary)}</p>
          <p style="font-family:'JetBrains Mono',monospace;font-size:13px;margin:0;"><strong>Example:</strong> ${escapeHtml(page.workedExample)}</p>
        </section>
        <article>
          <h2 style="font-size:19px;color:#0B1F3A;">${escapeHtml(page.banglaGuideTitle)}</h2>
          ${guideHtml}
        </article>${faqHtml}
        <nav aria-label="Related Calculators" style="margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;">
          <h2 style="font-size:16px;color:#0B1F3A;">Related Calculators (সম্পর্কিত ক্যালকুলেটর)</h2>
          <ul>
            ${relatedLinksHtml}
          </ul>
        </nav>
      </main>
    </div>`;
}

export const DEFAULT_GSC_VERIFICATION = 'pHfhXFcDTzPiEPviQUPId1SxDYUaT1YelgbvIbsi2Vo';
export const DEFAULT_GA_ID = 'G-N9PSNESJCR';

export function renderPrerenderedHtmlPage(
  baseHtml: string,
  pageId: PageId,
  options?: { gscVerification?: string; gaMeasurementId?: string }
): string {
  const page = SEO_PAGES[pageId] ?? SEO_PAGES.home;
  const canonicalUrl = `${CANONICAL_DOMAIN}${page.path}`;
  const ldJson = JSON.stringify(buildStructuredDataGraph(pageId));

  let html = baseHtml;

  // Replace <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`);

  // Replace standard SEO meta tags
  const replaceMeta = (pattern: RegExp, replacement: string) => {
    if (pattern.test(html)) {
      html = html.replace(pattern, replacement);
    } else {
      html = html.replace('</head>', `    ${replacement}\n  </head>`);
    }
  };

  replaceMeta(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeAttr(page.description)}" />`
  );
  replaceMeta(
    /<meta\s+name="keywords"[^>]*>/i,
    `<meta name="keywords" content="${escapeAttr(page.keywords)}" />`
  );
  replaceMeta(
    /<link\s+rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeAttr(canonicalUrl)}" />`
  );

  // Open Graph tags (always on https://electrocalcbd.xyz)
  replaceMeta(
    /<meta\s+property="og:url"[^>]*>/i,
    `<meta property="og:url" content="${escapeAttr(canonicalUrl)}" />`
  );
  replaceMeta(
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escapeAttr(page.ogTitle)}" />`
  );
  replaceMeta(
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escapeAttr(page.ogDescription)}" />`
  );
  replaceMeta(
    /<meta\s+property="og:image"[^>]*>/i,
    `<meta property="og:image" content="${escapeAttr(OG_IMAGE_URL)}" />`
  );
  replaceMeta(
    /<meta\s+property="og:image:alt"[^>]*>/i,
    `<meta property="og:image:alt" content="${escapeAttr(page.ogTitle)}" />`
  );

  // Twitter / X Card tags
  replaceMeta(
    /<meta\s+name="twitter:title"[^>]*>/i,
    `<meta name="twitter:title" content="${escapeAttr(page.ogTitle)}" />`
  );
  replaceMeta(
    /<meta\s+name="twitter:description"[^>]*>/i,
    `<meta name="twitter:description" content="${escapeAttr(page.ogDescription)}" />`
  );
  replaceMeta(
    /<meta\s+name="twitter:image"[^>]*>/i,
    `<meta name="twitter:image" content="${escapeAttr(OG_IMAGE_URL)}" />`
  );

  // Active Google Search Console verification tag (never commented out)
  const gscToken = options?.gscVerification?.trim() || DEFAULT_GSC_VERIFICATION;
  replaceMeta(
    /<meta\s+name="google-site-verification"[^>]*>/i,
    `<meta name="google-site-verification" content="${escapeAttr(gscToken)}" />`
  );

  // Sync GA4 Measurement ID if overridden via env (defaults to G-N9PSNESJCR)
  const gaId = options?.gaMeasurementId?.trim() || DEFAULT_GA_ID;
  if (gaId && gaId !== DEFAULT_GA_ID) {
    html = html.replace(new RegExp(DEFAULT_GA_ID, 'g'), escapeAttr(gaId));
  }

  // Replace JSON-LD structured data script
  const ldScriptTag = `<script id="electrocalc-ld-json" type="application/ld+json">${ldJson}</script>`;
  if (/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/i.test(html)) {
    html = html.replace(
      /<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/i,
      ldScriptTag
    );
  } else {
    html = html.replace('</head>', `    ${ldScriptTag}\n  </head>`);
  }

  // Inject real semantic prerendered HTML into <div id="root">...</div> (replaced cleanly on React mount)
  const bodySnippet = renderPrerenderedBodyHtml(pageId);
  html = html.replace(/<div\s+id="root"[^>]*>[\s\S]*?<\/div>/i, `<div id="root">${bodySnippet}</div>`);

  return html;
}

export function getPrerenderablePageIds(): PageId[] {
  return Object.values(SEO_PAGES)
    .filter((p) => p.includeInSitemap)
    .map((p) => p.id);
}

export function generateSitemapXml(lastModIso = '2026-06-15'): string {
  const entries = Object.values(SEO_PAGES)
    .filter((p) => p.includeInSitemap)
    .map(
      (p) => `  <url>
    <loc>${CANONICAL_DOMAIN}${p.path}</loc>
    <lastmod>${lastModIso}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.sitemapPriority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
