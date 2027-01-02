import React from 'react';
import { ArrowRight, BookOpen, HelpCircle, Link2 } from 'lucide-react';
import type { PageId } from '../types/electrical';
import { CALCULATOR_DIRECTORY } from '../data/bnbcData';
import { SEO_PAGES } from '../data/seoContent';
import { usePlatformPrefs } from '../utils/platformContext';
import { CalcIcon } from './IconMap';

interface SeoGuideSectionProps {
  pageId: PageId;
}

export function SeoGuideSection({ pageId }: SeoGuideSectionProps) {
  const { navigate } = usePlatformPrefs();
  const page = SEO_PAGES[pageId];
  if (!page) return null;

  const relatedLinks = page.relatedIds
    .map((id) => {
      const seo = SEO_PAGES[id];
      const dir = CALCULATOR_DIRECTORY.find((c) => c.id === id);
      if (!seo) return null;
      return {
        id,
        href: seo.path,
        title: dir?.title ?? seo.h1,
        bnTitle: dir?.bnTitle ?? seo.bnSubtitle,
        iconName: dir?.iconName ?? 'Calculator',
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const handleInternalLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: PageId
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(targetId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section
      aria-label={`${page.banglaGuideTitle} & Related Calculators`}
      className="no-print space-y-5 pt-2"
    >
      {/* Internal Links Between Related Calculators */}
      {relatedLinks.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-[#0B1F3A] dark:text-white">
                Related Calculators · <span className="font-bangla">সম্পর্কিত ক্যালকুলেটর</span>
              </h2>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Continue your calculation workflow
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {relatedLinks.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleInternalLinkClick(e, item.id)}
                className="group min-h-[54px] p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50/80 dark:hover:bg-amber-500/10 border border-slate-200/80 dark:border-slate-700/80 hover:border-amber-400/70 flex items-center justify-between gap-2.5 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <CalcIcon name={item.iconName} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bangla text-xs font-bold text-[#0B1F3A] dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 truncate">
                      {item.bnTitle}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.title}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Answer-First Bangla Guide + Formula & Worked Example + Real FAQ */}
      <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0B1F3A]/10 dark:bg-amber-500/15 text-[#0B1F3A] dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h2 className="font-bangla text-base sm:text-lg font-bold text-[#0B1F3A] dark:text-white leading-snug">
              {page.banglaGuideTitle}
            </h2>
            <p className="font-bangla text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl px-3.5 py-2.5 leading-relaxed">
              {page.answerFirstBn}
            </p>
          </div>
        </div>

        {/* Formula & Worked Example Quick Reference */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Formula Used · ব্যবহৃত সূত্র
            </p>
            <p className="mt-1 font-mono-num text-xs sm:text-[13px] font-semibold text-[#0B1F3A] dark:text-amber-300 break-words">
              {page.formulaSummary}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Worked Example · উদাহরণ হিসাব
            </p>
            <p className="mt-1 font-mono-num text-xs text-slate-700 dark:text-slate-200 leading-relaxed break-words">
              {page.workedExample}
            </p>
          </div>
        </div>

        {/* Natural Bangla Detailed Guide Paragraphs */}
        <div className="space-y-3 font-bangla text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {page.banglaGuideParagraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>

        {/* Real FAQ Section (Synced 1:1 with FAQPage JSON-LD) */}
        {page.faqs.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                Frequently Asked Questions · <span className="font-bangla">সাধারণ প্রশ্ন ও উত্তর</span>
              </h3>
            </div>
            <div className="space-y-2">
              {page.faqs.map((faq, idx) => (
                <details
                  key={idx}
                  open={idx === 0}
                  className="group rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3"
                >
                  <summary className="font-bangla text-xs sm:text-sm font-bold text-[#0B1F3A] dark:text-white cursor-pointer list-none flex items-center justify-between gap-2">
                    <span>{faq.question}</span>
                    <span className="text-amber-600 dark:text-amber-400 text-xs font-mono-num shrink-0">
                      Q{idx + 1}
                    </span>
                  </summary>
                  <p className="mt-2 font-bangla text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
