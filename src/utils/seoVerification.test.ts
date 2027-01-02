import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_DOMAIN,
  OG_IMAGE_URL,
  SEO_PAGES,
  buildStructuredDataGraph,
  resolvePageIdFromLocation,
} from '../data/seoContent';
import {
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

test('SEO: Canonical domain is electrocalcbd.xyz everywhere with zero old GitHub Pages URLs', () => {
  assert.equal(CANONICAL_DOMAIN, 'https://electrocalcbd.xyz');
  assert.equal(OG_IMAGE_URL, 'https://electrocalcbd.xyz/og-image.jpg');

  const sitemap = generateSitemapXml();
  assert.ok(!/github\.io|electocal-bd/i.test(sitemap), 'sitemap must not reference github.io');
  assert.ok(!sitemap.includes('?tool='), 'sitemap must use clean URLs, not query strings');
  assert.ok(!sitemap.includes('#'), 'sitemap must not use hash URLs');

  const robotsPath = path.resolve(process.cwd(), 'public/robots.txt');
  const robotsTxt = fs.readFileSync(robotsPath, 'utf-8');
  assert.ok(robotsTxt.includes('Sitemap: https://electrocalcbd.xyz/sitemap.xml'));
  assert.ok(!/github\.io|electocal-bd/i.test(robotsTxt));
});

test('SEO: All sitemap pages have unique titles, descriptions, and clean paths', () => {
  const pageIds = getPrerenderablePageIds();
  assert.equal(pageIds.length, 21, 'Expected 21 indexable pages in sitemap');
  assert.ok(!pageIds.includes('projects'), 'Private local projects page should not be in sitemap');

  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const paths = new Set<string>();

  for (const id of pageIds) {
    const page = SEO_PAGES[id];
    assert.ok(page.title.length >= 25, `${id} title too short`);
    assert.ok(page.description.length >= 80, `${id} description too short`);
    assert.ok(page.path.startsWith('/'), `${id} path must start with /`);
    assert.ok(!page.path.includes('?') && !page.path.includes('#'), `${id} path must be clean`);
    assert.ok(!titles.has(page.title), `Duplicate title on ${id}: ${page.title}`);
    assert.ok(!descriptions.has(page.description), `Duplicate description on ${id}`);
    assert.ok(!paths.has(page.path), `Duplicate path on ${id}: ${page.path}`);
    titles.add(page.title);
    descriptions.add(page.description);
    paths.add(page.path);
  }
});

test('SEO: Major Bangla sections have 300-500 word natural guides with required Bangla keywords', () => {
  const requiredSections: { id: PageId; keyword: string }[] = [
    { id: 'bill_check', keyword: 'বিদ্যুৎ বিল হিসাব' },
    { id: 'bill', keyword: 'বিদ্যুৎ বিল হিসাব' },
    { id: 'prepaid', keyword: 'প্রিপেইড মিটার রিচার্জ' },
    { id: 'ips', keyword: 'আইপিএস ব্যাকআপ হিসাব' },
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
      wordCount >= 280 && wordCount <= 520,
      `${id} Bangla guide word count (${wordCount}) should be in 300-500 word range`
    );
    assert.ok(
      combinedText.includes(keyword) || page.title.includes(keyword) || page.bnSubtitle.includes(keyword),
      `${id} must naturally include Bangla keyword "${keyword}"`
    );
  }
});

test('SEO: Structured data JSON-LD includes WebApplication, BreadcrumbList, and real FAQPage questions', () => {
  const billGraph = buildStructuredDataGraph('bill_check') as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };
  assert.equal(billGraph['@context'], 'https://schema.org');
  const types = billGraph['@graph'].map((n) => n['@type']);
  assert.ok(types.includes('WebApplication'));
  assert.ok(types.includes('BreadcrumbList'));
  assert.ok(types.includes('FAQPage'));

  const billFaq = billGraph['@graph'].find((n) => n['@type'] === 'FAQPage') as {
    mainEntity: Array<{ name: string }>;
  };
  assert.ok(
    billFaq.mainEntity.some((q) => q.name.includes('বিদ্যুৎ বিল বেশি')),
    'Bill Check FAQ must answer why electricity bill is high (bill beshi keno)'
  );

  const prepaidGraph = buildStructuredDataGraph('prepaid') as {
    '@graph': Array<Record<string, unknown>>;
  };
  const prepaidFaq = prepaidGraph['@graph'].find((n) => n['@type'] === 'FAQPage') as {
    mainEntity: Array<{ name: string }>;
  };
  assert.ok(
    prepaidFaq.mainEntity.some((q) => q.name.includes('টাকা কেটে')),
    'Prepaid FAQ must answer why prepaid recharge deducts money (prepaid taka kete ney keno)'
  );

  const ipsGraph = buildStructuredDataGraph('ips') as {
    '@graph': Array<Record<string, unknown>>;
  };
  const ipsFaq = ipsGraph['@graph'].find((n) => n['@type'] === 'FAQPage') as {
    mainEntity: Array<{ name: string }>;
  };
  assert.ok(
    ipsFaq.mainEntity.some((q) => q.name.includes('ব্যাকআপ') && q.name.includes('ঘণ্টা')),
    'IPS FAQ must answer how many hours IPS backup lasts (IPS backup koto ghonta)'
  );
});

test('SEO: Required internal link clusters connect related calculators cleanly', () => {
  assert.ok(SEO_PAGES.bill_check.relatedIds.includes('prepaid'));
  assert.ok(SEO_PAGES.bill_check.relatedIds.includes('bill'));
  assert.ok(SEO_PAGES.bill_check.relatedIds.includes('basic'));

  assert.ok(SEO_PAGES.prepaid.relatedIds.includes('bill_check'));
  assert.ok(SEO_PAGES.prepaid.relatedIds.includes('bill'));

  assert.ok(SEO_PAGES.ips.relatedIds.includes('solar'));
  assert.ok(SEO_PAGES.solar.relatedIds.includes('ips'));

  assert.ok(SEO_PAGES.wiring_boq.relatedIds.includes('load'));
  assert.ok(SEO_PAGES.wiring_boq.relatedIds.includes('cable'));
  assert.ok(SEO_PAGES.wiring_boq.relatedIds.includes('breaker'));

  assert.ok(SEO_PAGES.gen_fuel.relatedIds.includes('generator'));
  assert.ok(SEO_PAGES.gen_fuel.relatedIds.includes('substation'));
});

test('SEO: Clean URL resolver handles clean slugs and legacy ?tool= query strings', () => {
  assert.equal(resolvePageIdFromLocation('/', ''), 'home');
  assert.equal(resolvePageIdFromLocation('/bill-check', ''), 'bill_check');
  assert.equal(resolvePageIdFromLocation('/bill-check/', ''), 'bill_check');
  assert.equal(resolvePageIdFromLocation('/prepaid-recharge', ''), 'prepaid');
  assert.equal(resolvePageIdFromLocation('/ips-backup', ''), 'ips');
  assert.equal(resolvePageIdFromLocation('/house-wiring-cost', ''), 'wiring_boq');
  assert.equal(resolvePageIdFromLocation('/generator-fuel-cost', ''), 'gen_fuel');
  assert.equal(resolvePageIdFromLocation('/substation-design', ''), 'substation');
  assert.equal(resolvePageIdFromLocation('/cable-sizing', ''), 'cable');
  assert.equal(resolvePageIdFromLocation('/', '?tool=ips'), 'ips');
  assert.equal(resolvePageIdFromLocation('/unknown-path', ''), 'home');
});

test('SEO: Build-time prerendered HTML contains real Bangla content, formula, example, FAQ & JSON-LD (not empty JS shell)', () => {
  const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8');

  const rendered = renderPrerenderedHtmlPage(baseHtml, 'bill_check');
  assert.ok(rendered.includes('<link rel="canonical" href="https://electrocalcbd.xyz/bill-check" />'));
  assert.ok(rendered.includes('<meta property="og:url" content="https://electrocalcbd.xyz/bill-check" />'));
  assert.ok(rendered.includes('<meta property="og:image" content="https://electrocalcbd.xyz/og-image.jpg" />'));
  assert.ok(rendered.includes('<h1>') || rendered.includes('<h1 '));
  assert.ok(rendered.includes('বিদ্যুৎ বিল হিসাব'));
  assert.ok(rendered.includes('Formula:'));
  assert.ok(rendered.includes('Example:'));
  assert.ok(rendered.includes('href="/prepaid-recharge"'));
  assert.ok(rendered.includes('"@type":"FAQPage"'));
  assert.ok(!rendered.includes('<div id="root"></div>'), 'Root div must contain prerendered HTML content');
  assert.ok(!/github\.io|electocal-bd/i.test(rendered));
});

test('SEO: GA4 analytics helper never invents a fake ID when env var is unset', () => {
  assert.equal(getConfiguredGaMeasurementId(), null);
});
