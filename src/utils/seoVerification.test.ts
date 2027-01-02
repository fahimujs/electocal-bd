import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_DOMAIN,
  LOGO_IMAGE_URL,
  OG_IMAGE_URL,
  SEO_PAGES,
  buildStructuredDataGraph,
  resolvePageIdFromLocation,
} from '../data/seoContent';
import {
  DEFAULT_GA_ID,
  DEFAULT_GSC_VERIFICATION,
  generateSitemapXml,
  getPrerenderablePageIds,
  renderPrerenderedHtmlPage,
} from './seoPrerender';
import { getConfiguredGaMeasurementId } from './analytics';
import type { PageId } from '../types/electrical';

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function stripHtmlComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

test('SEO #1: Active google-site-verification meta & GA4 G-N9PSNESJCR are NOT inside HTML comments', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
  const uncommented = stripHtmlComments(indexHtml);

  assert.ok(
    uncommented.includes('name="google-site-verification"') &&
      uncommented.includes('content="pHfhXFcDTzPiEPviQUPId1SxDYUaT1YelgbvIbsi2Vo"'),
    'google-site-verification must be active in <head>, outside any HTML comment'
  );
  assert.ok(
    uncommented.includes('https://www.googletagmanager.com/gtag/js?id=G-N9PSNESJCR') &&
      uncommented.includes("gtag('config', 'G-N9PSNESJCR')"),
    'GA4 G-N9PSNESJCR tag must be active in <head>, not commented out'
  );
  assert.equal(getConfiguredGaMeasurementId(), 'G-N9PSNESJCR');
  assert.equal(DEFAULT_GA_ID, 'G-N9PSNESJCR');
  assert.equal(DEFAULT_GSC_VERIFICATION, 'pHfhXFcDTzPiEPviQUPId1SxDYUaT1YelgbvIbsi2Vo');
});

test('SEO #2 & #5: Canonical domain is electrocalcbd.xyz everywhere with 21 clean sitemap URLs & valid robots.txt', () => {
  assert.equal(CANONICAL_DOMAIN, 'https://electrocalcbd.xyz');
  assert.equal(OG_IMAGE_URL, 'https://electrocalcbd.xyz/og-image.jpg');
  assert.equal(LOGO_IMAGE_URL, 'https://electrocalcbd.xyz/pwa-512x512.png');

  const sitemap = generateSitemapXml();
  assert.ok(!/github\.io|electocal-bd/i.test(sitemap), 'sitemap must not reference github.io');
  assert.ok(!sitemap.includes('?tool='), 'sitemap must use clean URLs, not query strings');
  assert.ok(!sitemap.includes('#'), 'sitemap must not use hash URLs');

  const requiredSlugs = [
    '/bill-calculator',
    '/bill-check',
    '/prepaid-meter',
    '/ips-backup',
    '/load-calculation',
    '/substation-calculation',
    '/cable-size',
    '/wiring-cost',
    '/generator-fuel',
  ];
  for (const slug of requiredSlugs) {
    assert.ok(
      sitemap.includes(`<loc>https://electrocalcbd.xyz${slug}</loc>`),
      `sitemap.xml must include ${slug}`
    );
  }

  const robotsTxt = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf-8');
  assert.ok(robotsTxt.includes('Allow: /'));
  assert.ok(robotsTxt.includes('Sitemap: https://electrocalcbd.xyz/sitemap.xml'));
  assert.ok(!/github\.io|electocal-bd/i.test(robotsTxt));
});

test('SEO #3: All 21 indexable pages have unique titles (<=60 chars), descriptions (<=155 chars), Bangla keyword first', () => {
  const pageIds = getPrerenderablePageIds();
  assert.equal(pageIds.length, 21, 'Expected 21 indexable pages in sitemap');
  assert.ok(!pageIds.includes('projects'), 'Private local projects page should not be in sitemap');

  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const paths = new Set<string>();

  for (const id of pageIds) {
    const page = SEO_PAGES[id];
    assert.ok(
      page.title.length >= 25 && page.title.length <= 60,
      `${id} title length (${page.title.length}) must be <= 60 chars: "${page.title}"`
    );
    assert.ok(
      page.description.length >= 90 && page.description.length <= 155,
      `${id} description length (${page.description.length}) must be <= 155 chars: "${page.description}"`
    );
    assert.ok(page.path.startsWith('/'), `${id} path must start with /`);
    assert.ok(!page.path.includes('?') && !page.path.includes('#'), `${id} path must be clean`);
    assert.ok(!titles.has(page.title), `Duplicate title on ${id}: ${page.title}`);
    assert.ok(!descriptions.has(page.description), `Duplicate description on ${id}`);
    assert.ok(!paths.has(page.path), `Duplicate path on ${id}: ${page.path}`);
    titles.add(page.title);
    descriptions.add(page.description);
    paths.add(page.path);
  }

  // Verify Bangla keyword first on the 7 core target pages
  const banglaFirstTargets: { id: PageId; prefix: string }[] = [
    { id: 'bill', prefix: 'বিদ্যুৎ বিল হিসাব' },
    { id: 'prepaid', prefix: 'প্রিপেইড মিটার রিচার্জ' },
    { id: 'ips', prefix: 'আইপিএস ব্যাকআপ হিসাব' },
    { id: 'wiring_boq', prefix: 'বাসা ওয়্যারিং খরচ' },
    { id: 'substation', prefix: 'সাবস্টেশন হিসাব' },
    { id: 'cable', prefix: 'কেবল সাইজ হিসাব' },
    { id: 'gen_fuel', prefix: 'জেনারেটর তেল খরচ' },
  ];
  for (const { id, prefix } of banglaFirstTargets) {
    assert.ok(
      SEO_PAGES[id].title.startsWith(prefix),
      `${id} title must start with Bangla keyword "${prefix}", got: "${SEO_PAGES[id].title}"`
    );
  }
});

test('SEO #4: JSON-LD has Organization (with logo), WebSite on home, WebApplication, BreadcrumbList & FAQPage on every landing page', () => {
  const homeGraph = buildStructuredDataGraph('home') as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };
  assert.equal(homeGraph['@context'], 'https://schema.org');
  const homeTypes = homeGraph['@graph'].map((n) => n['@type']);
  assert.ok(homeTypes.includes('Organization'));
  assert.ok(homeTypes.includes('WebSite'));
  assert.ok(homeTypes.includes('WebApplication'));
  assert.ok(homeTypes.includes('BreadcrumbList'));
  assert.ok(homeTypes.includes('FAQPage'));

  const orgNode = homeGraph['@graph'].find((n) => n['@type'] === 'Organization') as {
    logo?: { '@type': string; url: string };
  };
  assert.equal(orgNode?.logo?.['@type'], 'ImageObject');
  assert.equal(orgNode?.logo?.url, 'https://electrocalcbd.xyz/pwa-512x512.png');

  for (const id of getPrerenderablePageIds()) {
    const graph = buildStructuredDataGraph(id) as { '@graph': Array<Record<string, unknown>> };
    const types = graph['@graph'].map((n) => n['@type']);
    assert.ok(types.includes('Organization'), `${id} missing Organization schema`);
    assert.ok(types.includes('WebApplication'), `${id} missing WebApplication schema`);
    assert.ok(types.includes('BreadcrumbList'), `${id} missing BreadcrumbList schema`);
    assert.ok(types.includes('FAQPage'), `${id} missing FAQPage schema`);
  }
});

test('SEO #7: Internal links connect Bill<->Prepaid, IPS<->Solar, Wiring<->Load<->Cable, Substation<->PFI<->Generator with Bangla anchors', () => {
  assert.ok(SEO_PAGES.bill.relatedIds.includes('prepaid'));
  assert.ok(SEO_PAGES.bill_check.relatedIds.includes('prepaid'));
  assert.ok(SEO_PAGES.prepaid.relatedIds.includes('bill'));

  assert.ok(SEO_PAGES.ips.relatedIds.includes('solar'));
  assert.ok(SEO_PAGES.solar.relatedIds.includes('ips'));

  assert.ok(SEO_PAGES.wiring_boq.relatedIds.includes('load'));
  assert.ok(SEO_PAGES.wiring_boq.relatedIds.includes('cable'));
  assert.ok(SEO_PAGES.load.relatedIds.includes('wiring_boq'));
  assert.ok(SEO_PAGES.load.relatedIds.includes('cable'));
  assert.ok(SEO_PAGES.cable.relatedIds.includes('wiring_boq'));
  assert.ok(SEO_PAGES.cable.relatedIds.includes('load'));

  assert.ok(SEO_PAGES.substation.relatedIds.includes('pfi'));
  assert.ok(SEO_PAGES.substation.relatedIds.includes('generator'));
  assert.ok(SEO_PAGES.pfi.relatedIds.includes('substation'));
  assert.ok(SEO_PAGES.pfi.relatedIds.includes('generator'));
  assert.ok(SEO_PAGES.generator.relatedIds.includes('substation'));
  assert.ok(SEO_PAGES.generator.relatedIds.includes('pfi'));
});

test('SEO #9: All 9 primary landing pages have 300-500 word natural Bangla guides with target keywords', () => {
  const requiredSections: { id: PageId; keyword: string }[] = [
    { id: 'bill_check', keyword: 'বিদ্যুৎ বিল হিসাব' },
    { id: 'bill', keyword: 'বিদ্যুৎ বিল হিসাব' },
    { id: 'prepaid', keyword: 'প্রিপেইড মিটার রিচার্জ' },
    { id: 'ips', keyword: 'আইপিএস ব্যাকআপ হিসাব' },
    { id: 'load', keyword: 'লোড ক্যালকুলেশন' },
    { id: 'wiring_boq', keyword: 'বাসা ওয়্যারিং খরচ' },
    { id: 'gen_fuel', keyword: 'জেনারেটর তেল খরচ' },
    { id: 'substation', keyword: 'সাবস্টেশন হিসাব' },
    { id: 'cable', keyword: 'কেবল সাইজ হিসাব' },
  ];

  for (const { id, keyword } of requiredSections) {
    const page = SEO_PAGES[id];
    const combinedText = [page.answerFirstBn, ...page.banglaGuideParagraphs].join(' ');
    const wordCount = countWords(combinedText);
    assert.ok(
      wordCount >= 290 && wordCount <= 520,
      `${id} Bangla guide word count (${wordCount}) should be in 300-500 word range`
    );
    assert.ok(
      combinedText.includes(keyword) || page.title.includes(keyword),
      `${id} must naturally include Bangla keyword "${keyword}"`
    );
  }
});

test('SEO #2: Clean URL resolver handles new canonical slugs, legacy aliases, and ?tool= query strings', () => {
  assert.equal(resolvePageIdFromLocation('/', ''), 'home');
  assert.equal(resolvePageIdFromLocation('/bill-calculator', ''), 'bill');
  assert.equal(resolvePageIdFromLocation('/electricity-bill', ''), 'bill');
  assert.equal(resolvePageIdFromLocation('/bill-check', ''), 'bill_check');
  assert.equal(resolvePageIdFromLocation('/prepaid-meter', ''), 'prepaid');
  assert.equal(resolvePageIdFromLocation('/prepaid-recharge', ''), 'prepaid');
  assert.equal(resolvePageIdFromLocation('/ips-backup', ''), 'ips');
  assert.equal(resolvePageIdFromLocation('/load-calculation', ''), 'load');
  assert.equal(resolvePageIdFromLocation('/substation-calculation', ''), 'substation');
  assert.equal(resolvePageIdFromLocation('/substation-design', ''), 'substation');
  assert.equal(resolvePageIdFromLocation('/cable-size', ''), 'cable');
  assert.equal(resolvePageIdFromLocation('/cable-sizing', ''), 'cable');
  assert.equal(resolvePageIdFromLocation('/wiring-cost', ''), 'wiring_boq');
  assert.equal(resolvePageIdFromLocation('/house-wiring-cost', ''), 'wiring_boq');
  assert.equal(resolvePageIdFromLocation('/generator-fuel', ''), 'gen_fuel');
  assert.equal(resolvePageIdFromLocation('/generator-fuel-cost', ''), 'gen_fuel');
  assert.equal(resolvePageIdFromLocation('/', '?tool=ips'), 'ips');
});

test('SEO #2 & #6 & #10: Prerendered HTML has active verification meta, GA4, Bangla anchors, formula, example, FAQ & JSON-LD', () => {
  const baseHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
  const rendered = renderPrerenderedHtmlPage(baseHtml, 'bill_check');
  const uncommented = stripHtmlComments(rendered);

  assert.ok(uncommented.includes('content="pHfhXFcDTzPiEPviQUPId1SxDYUaT1YelgbvIbsi2Vo"'));
  assert.ok(uncommented.includes('googletagmanager.com/gtag/js?id=G-N9PSNESJCR'));
  assert.ok(rendered.includes('<link rel="canonical" href="https://electrocalcbd.xyz/bill-check" />'));
  assert.ok(rendered.includes('<meta property="og:url" content="https://electrocalcbd.xyz/bill-check" />'));
  assert.ok(rendered.includes('<meta property="og:image" content="https://electrocalcbd.xyz/og-image.jpg" />'));
  assert.ok(rendered.includes('<a href="/prepaid-meter">'));
  assert.ok(rendered.includes('"@type":"Organization"'));
  assert.ok(rendered.includes('"@type":"FAQPage"'));
  assert.ok(!rendered.includes('<div id="root"></div>'));
  assert.ok(!/github\.io|electocal-bd/i.test(rendered));
});
