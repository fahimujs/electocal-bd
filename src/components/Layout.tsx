import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  ChevronDown,
  ChevronRight,
  Cpu,
  Factory,
  FolderKanban,
  GraduationCap,
  Home,
  LayoutGrid,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { CALCULATOR_DIRECTORY } from '../data/bnbcData';
import { AUTOMATION_SUB_MODULES } from '../data/automationNav';
import { CalculatorCategory, PageId } from '../types/electrical';
import { AutomationSubModule } from '../utils/automationEngine';
import { usePlatformPrefs } from '../utils/platformContext';
import { CalcIcon } from './IconMap';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  automationSubModule: AutomationSubModule;
  onNavigateAutomation: (sub: AutomationSubModule) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  savedProjectCount: number;
  children: React.ReactNode;
}

const TOP_NAV_LINKS: { id: PageId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'calculators', label: 'Calculators' },
  { id: 'substation', label: 'Substation' },
  { id: 'projects', label: 'Projects' },
  { id: 'reference', label: 'Reference' },
];

const SIDEBAR_CATEGORY_ORDER: CalculatorCategory[] = [
  'Electrical Load & Building Design',
  'Electrical Protection',
  'Cable & Wiring',
  'Power System',
  'Energy & Utility',
];

const REGULAR_CALCULATORS = CALCULATOR_DIRECTORY.filter(
  (c) => c.id !== 'substation' && c.id !== 'automation'
);

export function Layout({
  currentPage,
  onNavigate,
  automationSubModule,
  onNavigateAutomation,
  theme,
  onToggleTheme,
  savedProjectCount,
  children,
}: LayoutProps) {
  const { studyMode, toggleStudyMode } = usePlatformPrefs();
  const [moreOpen, setMoreOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [automationMenuOpen, setAutomationMenuOpen] = useState(true);
  const [topAutomationOpen, setTopAutomationOpen] = useState(false);
  const [calculatorsMenuOpen, setCalculatorsMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchBlurTimeout = useRef<number | null>(null);
  const topAutoDropdownRef = useRef<HTMLDivElement | null>(null);

  const isOtherCalcPage = REGULAR_CALCULATORS.some((c) => c.id === currentPage);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (topAutoDropdownRef.current && !topAutoDropdownRef.current.contains(e.target as Node)) {
        setTopAutomationOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().normalize('NFC').toLowerCase();
    if (!q) return [];
    return CALCULATOR_DIRECTORY.map((c) => {
      const titleLow = c.title.normalize('NFC').toLowerCase();
      const bnLow = c.bnTitle.normalize('NFC').toLowerCase();
      const catLow = c.category.normalize('NFC').toLowerCase();
      const subMatch = c.subTopics?.some((s) => s.normalize('NFC').toLowerCase().includes(q)) ?? false;
      const kwExact = c.keywords.some((k) => k.normalize('NFC').toLowerCase() === q);
      const kwPartial = c.keywords.some((k) => k.normalize('NFC').toLowerCase().includes(q));
      const descMatch = c.shortDesc.normalize('NFC').toLowerCase().includes(q);

      let score = 0;
      if (titleLow.startsWith(q) || bnLow.startsWith(q)) score += 100;
      else if (titleLow.includes(q) || bnLow.includes(q)) score += 70;
      if (kwExact) score += 50;
      if (subMatch) score += 35;
      if (kwPartial) score += 20;
      if (catLow.includes(q)) score += 15;
      if (descMatch) score += 10;

      return { calc: c, score };
    })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.calc)
      .slice(0, 8);
  }, [globalQuery]);

  const handleNav = (page: PageId) => {
    onNavigate(page);
    setMoreOpen(false);
    setTopAutomationOpen(false);
    setGlobalQuery('');
    setSearchFocused(false);
    setMobileSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavAutomation = (sub: AutomationSubModule) => {
    onNavigateAutomation(sub);
    setMoreOpen(false);
    setTopAutomationOpen(false);
    setAutomationMenuOpen(true);
    setGlobalQuery('');
    setSearchFocused(false);
    setMobileSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-clip">
      {/* Sticky Top Header */}
      <header className="no-print sticky top-0 z-30 h-14 md:h-16 bg-[#0B1F3A] text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2 md:gap-3 xl:gap-4">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-5 h-5 text-amber-400 shrink-0" />
            <span>ElectroCalc BD</span>
          </button>

          {/* Desktop Top Nav Links (Dedicated Substation + Industrial Automation Dropdown) */}
          <nav aria-label="Main Navigation" className="hidden lg:flex items-center gap-2.5 xl:gap-4 shrink-0">
            {TOP_NAV_LINKS.map((link) => {
              const active =
                currentPage === link.id || (link.id === 'calculators' && isOtherCalcPage);
              const isSubstationLink = link.id === 'substation';
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => handleNav(link.id)}
                  className={`py-1 text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 border-b-2 ${
                    active
                      ? 'text-amber-400 border-amber-400'
                      : isSubstationLink
                      ? 'text-amber-200 border-transparent hover:text-amber-300 hover:border-amber-300/60'
                      : 'text-slate-200 border-transparent hover:text-white hover:border-white/40'
                  }`}
                >
                  {isSubstationLink && <Factory className="w-3.5 h-3.5 shrink-0" />}
                  <span>{link.label}</span>
                </button>
              );
            })}

            {/* Industrial Automation Dropdown Menu */}
            <div ref={topAutoDropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={topAutomationOpen}
                aria-haspopup="menu"
                onClick={() => setTopAutomationOpen((prev) => !prev)}
                className={`py-1 text-xs xl:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 border-b-2 ${
                  currentPage === 'automation' || topAutomationOpen
                    ? 'text-amber-400 border-amber-400'
                    : 'text-amber-200 border-transparent hover:text-amber-300 hover:border-amber-300/60'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                <span className="xl:hidden">Automation</span>
                <span className="hidden xl:inline">Industrial Automation</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    topAutomationOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {topAutomationOpen && (
                <div
                  role="menu"
                  aria-label="Industrial Automation Sub-menus"
                  className="absolute right-0 top-11 z-50 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 text-slate-900 dark:text-slate-100"
                >
                  {AUTOMATION_SUB_MODULES.map((sub) => {
                    const isSubActive =
                      currentPage === 'automation' && automationSubModule === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavAutomation(sub.id)}
                        className={`w-full px-3 py-2.5 rounded-lg text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                          isSubActive
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isSubActive
                              ? 'bg-amber-400/20 text-amber-300 dark:bg-slate-950/15 dark:text-slate-950'
                              : 'bg-slate-100 dark:bg-slate-800 text-[#0B1F3A] dark:text-amber-400'
                          }`}
                        >
                          <CalcIcon name={sub.iconName} className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold leading-tight">{sub.label}</p>
                          <p
                            className={`text-[11px] mt-0.5 leading-snug ${
                              isSubActive
                                ? 'text-slate-200 dark:text-slate-900/80'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {sub.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Global Calculator Search (Desktop / Tablet inline) */}
          <div className="hidden md:block relative flex-1 min-w-[130px] max-w-[200px] xl:max-w-[240px] 2xl:max-w-xs">
            <Search className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              onFocus={() => {
                if (searchBlurTimeout.current) window.clearTimeout(searchBlurTimeout.current);
                setSearchFocused(true);
              }}
              onBlur={() => {
                searchBlurTimeout.current = window.setTimeout(() => setSearchFocused(false), 180);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  e.preventDefault();
                  handleNav(searchResults[0].id);
                } else if (e.key === 'Escape') {
                  setGlobalQuery('');
                  setSearchFocused(false);
                }
              }}
              placeholder="Search tools: Lux, Cable, RCCB, PFI..."
              aria-label="Global calculator search"
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/10 hover:bg-white/15 focus:bg-white text-white focus:text-slate-900 placeholder:text-slate-300 focus:placeholder:text-slate-400 text-xs font-medium border border-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400 transition-colors"
            />
            {searchFocused && globalQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Global search results"
                className="absolute left-0 right-0 top-11 z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden text-slate-900 dark:text-slate-100"
              >
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    No matching calculator found for "{globalQuery}".
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                    {searchResults.map((calc) => (
                      <button
                        key={calc.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleNav(calc.id)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 cursor-pointer transition-colors"
                      >
                        <span className="w-8 h-8 rounded-lg bg-[#0B1F3A] dark:bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                          <CalcIcon name={calc.iconName} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#0B1F3A] dark:text-white truncate">
                            {calc.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {calc.category}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Controls (Clean on Mobile; Study Mode moves to More Drawer on <sm) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Search calculators"
              className="md:hidden min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <Search className="w-4 h-4 text-amber-300" />
            </button>

            <button
              type="button"
              onClick={toggleStudyMode}
              aria-pressed={studyMode}
              title="Toggle Study & Viva Learning Mode"
              className={`hidden sm:flex min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                studyMode
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>{studyMode ? 'Study: ON' : 'Study'}</span>
            </button>

            <PWAInstallButton variant="header" />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="min-h-[38px] sm:min-h-[36px] min-w-[38px] sm:min-w-0 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-300" />
                  <span className="hidden xl:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-amber-300" />
                  <span className="hidden xl:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Global Search Drawer Bar */}
        {mobileSearchOpen && (
          <div className="md:hidden bg-[#0B1F3A] border-t border-white/10 px-3 py-2.5 shadow-lg">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search any calculator (Substation, Lux, Cable, Breaker)..."
                aria-label="Mobile global calculator search"
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setGlobalQuery('');
                }}
                aria-label="Close search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {globalQuery.trim().length > 0 && (
              <div className="mt-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto text-slate-900 dark:text-slate-100">
                {searchResults.length === 0 ? (
                  <p className="px-3.5 py-2.5 text-xs text-slate-500">
                    No calculators matched "{globalQuery}".
                  </p>
                ) : (
                  searchResults.map((calc) => (
                    <button
                      key={calc.id}
                      type="button"
                      onClick={() => handleNav(calc.id)}
                      className="w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <CalcIcon name={calc.iconName} className="w-4 h-4 text-amber-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{calc.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{calc.category}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Workspace: Desktop Sidebar + Page Viewport */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        {/* Desktop Sidebar Navigation */}
        <aside
          aria-label="Calculator Sections"
          className="no-print hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70"
        >
          <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto table-scroll p-3.5 space-y-3">
            {/* Collapsible Menu 1: Workspace */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-1.5">
              <button
                type="button"
                aria-expanded={workspaceMenuOpen}
                onClick={() => setWorkspaceMenuOpen((prev) => !prev)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-extrabold text-[#0B1F3A] dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 shrink-0" />
                  <span>Workspace</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono-num text-slate-600 dark:text-slate-300">
                    3
                  </span>
                  {workspaceMenuOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </span>
              </button>

              {workspaceMenuOpen && (
                <div className="mt-1 space-y-0.5">
                  {(
                    [
                      { id: 'home', label: 'Home Dashboard', icon: 'Home' },
                      { id: 'projects', label: `My Projects (${savedProjectCount})`, icon: 'FolderKanban' },
                      { id: 'reference', label: 'BNBC Reference', icon: 'BookOpen' },
                    ] as { id: PageId; label: string; icon: string }[]
                  ).map((item) => {
                    const active = currentPage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <CalcIcon name={item.icon} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dedicated Standalone Menu: Substation Design (Special Module) */}
            <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-1.5">
              <button
                type="button"
                onClick={() => handleNav('substation')}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  currentPage === 'substation'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950 shadow-sm'
                    : 'text-[#0B1F3A] dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-500/20'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    currentPage === 'substation'
                      ? 'bg-amber-400/20 text-amber-300 dark:bg-slate-950/15 dark:text-slate-950'
                      : 'bg-[#0B1F3A] text-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  <Factory className="w-4 h-4 shrink-0" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold leading-tight truncate">
                    Substation Design
                  </p>
                  <p
                    className={`text-[10px] mt-0.5 truncate ${
                      currentPage === 'substation'
                        ? 'text-amber-200 dark:text-slate-900/80'
                        : 'text-amber-800/80 dark:text-amber-300/80'
                    }`}
                  >
                    11kV / 415V Dedicated Suite
                  </p>
                </div>
              </button>
            </div>

            {/* Dedicated Collapsible Menu: Industrial Automation (with 5 Sub-Menus) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 p-1.5">
              <button
                type="button"
                aria-expanded={automationMenuOpen}
                onClick={() => setAutomationMenuOpen((prev) => !prev)}
                className="w-full min-h-[40px] px-2 py-2 rounded-lg text-[11.5px] font-extrabold text-[#0B1F3A] dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-1.5 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Cpu className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="whitespace-nowrap">Industrial Automation</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono-num text-slate-600 dark:text-slate-300">
                    {AUTOMATION_SUB_MODULES.length}
                  </span>
                  {automationMenuOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  )}
                </span>
              </button>

              {automationMenuOpen && (
                <div className="mt-1 space-y-0.5">
                  {AUTOMATION_SUB_MODULES.map((sub) => {
                    const active =
                      currentPage === 'automation' && automationSubModule === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleNavAutomation(sub.id)}
                        className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <CalcIcon
                          name={sub.iconName}
                          className={`w-4 h-4 shrink-0 ${
                            active
                              ? 'text-amber-300 dark:text-slate-950'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        />
                        <span className="truncate">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Collapsible Menu 2: Calculators (Grouped by Engineering Categories) */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-1.5">
              <button
                type="button"
                aria-expanded={calculatorsMenuOpen}
                onClick={() => setCalculatorsMenuOpen((prev) => !prev)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-extrabold text-[#0B1F3A] dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 shrink-0" />
                  <span>Calculators</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono-num text-slate-600 dark:text-slate-300">
                    {REGULAR_CALCULATORS.length}
                  </span>
                  {calculatorsMenuOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                  )}
                </span>
              </button>

              {calculatorsMenuOpen && (
                <div className="mt-1.5 space-y-3">
                  {SIDEBAR_CATEGORY_ORDER.map((category) => {
                    const groupItems = REGULAR_CALCULATORS.filter((c) => c.category === category);
                    if (groupItems.length === 0) return null;
                    return (
                      <div key={category} className="space-y-0.5">
                        <p className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {category}
                        </p>
                        {groupItems.map((calc) => {
                          const active = currentPage === calc.id;
                          const shortLabels: Partial<Record<PageId, string>> = {
                            load: 'Load & Room Schedule',
                            wiring_boq: 'House Wiring & BOQ',
                            illumination: 'Lighting / Lux & Fan',
                            breaker: 'Circuit Breaker & RCCB',
                            motor: 'Motor Protection',
                            cable: 'Cable & Voltage Drop',
                            generator: 'Generator & ATS',
                            gen_fuel: 'Generator Fuel Cost',
                            pfi: 'PFI / APFC Bank',
                            earthing: 'Earthing & Lightning',
                            solar: 'Solar PV System',
                            ips: 'IPS Backup & VA',
                            bill_check: 'Bill Check (Why High?)',
                            prepaid: 'Prepaid Recharge',
                            bill: 'Electricity Bill (BD)',
                            basic: 'Power & Conversions',
                          };
                          const label = shortLabels[calc.id] ?? calc.title;
                          return (
                            <button
                              key={calc.id}
                              type="button"
                              onClick={() => handleNav(calc.id)}
                              className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                                active
                                  ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <CalcIcon
                                name={calc.iconName}
                                className={`w-4 h-4 shrink-0 ${
                                  active
                                    ? 'text-amber-300 dark:text-slate-950'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 p-3 sm:p-6 lg:p-8 pb-24 md:pb-10 print-only-full">
            {children}
          </main>

          {/* Footer */}
          <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-6">
            <div className="max-w-5xl space-y-1.5">
              <p className="text-xs sm:text-sm font-bold text-[#0B1F3A] dark:text-white">
                Made for Electrical Students &amp; Engineers of Bangladesh — Based on BNBC 2020 &amp; IEC Principles
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Disclaimer: For education and preliminary engineering design only. Final design, tariffs, and utility charges must be verified by a licensed electrical engineer and your local distribution company (DESCO / DPDC / BPDB / BREB / NESCO / WZPDCL).
              </p>
            </div>
          </footer>
        </div>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 Tabs: Home, Calculators, Substation, Projects, More) */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center shadow-[0_-2px_10px_rgba(11,31,58,0.06)]"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'calculators', label: 'Calculators', icon: Calculator },
            { id: 'substation', label: 'Substation', icon: Factory },
            { id: 'projects', label: 'Projects', icon: FolderKanban },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active =
            currentPage === tab.id || (tab.id === 'calculators' && isOtherCalcPage);
          const isSubstationTab = tab.id === 'substation';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNav(tab.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors relative ${
                active
                  ? 'text-[#0B1F3A] dark:text-amber-400 font-bold'
                  : isSubstationTab
                  ? 'text-amber-700 dark:text-amber-400/90 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 font-medium'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-3 right-3 h-0.5 rounded-b bg-[#0B1F3A] dark:bg-amber-400" />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-none truncate max-w-full px-0.5">
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors relative ${
            moreOpen || currentPage === 'reference' || currentPage === 'automation'
              ? 'text-[#0B1F3A] dark:text-amber-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 font-medium'
          }`}
        >
          {(moreOpen || currentPage === 'reference' || currentPage === 'automation') && (
            <span className="absolute top-0 left-3 right-3 h-0.5 rounded-b bg-[#0B1F3A] dark:bg-amber-400" />
          )}
          <Menu className="w-5 h-5" />
          <span className="text-[10px] leading-none">More</span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet Drawer */}
      {moreOpen && (
        <div
          className="no-print md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-label="All Sections Menu"
            className="bg-white dark:bg-slate-900 rounded-t-3xl max-h-[86vh] flex flex-col border-t border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 mb-2" />
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                Navigation &amp; Tools
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 space-y-4">
              {/* Quick Settings & Mobile Install Controls */}
              <div className="space-y-2">
                <PWAInstallButton variant="drawer" onAfterClick={() => setMoreOpen(false)} />
                <button
                  type="button"
                  onClick={toggleStudyMode}
                  aria-pressed={studyMode}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border ${
                    studyMode
                      ? 'bg-amber-400 text-slate-950 border-amber-500'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>{studyMode ? 'Study Mode: ON' : 'Study Mode: OFF'}</span>
                </button>
              </div>

              {/* Dedicated Featured Menu: Substation Design */}
              <button
                type="button"
                onClick={() => handleNav('substation')}
                className={`w-full min-h-[54px] px-4 py-3 rounded-xl flex items-center gap-3 text-left cursor-pointer border ${
                  currentPage === 'substation'
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                    : 'bg-amber-50 dark:bg-amber-500/10 text-[#0B1F3A] dark:text-amber-200 border-amber-300/80 dark:border-amber-500/40'
                }`}
              >
                <span className="w-9 h-9 rounded-lg bg-[#0B1F3A] text-amber-400 flex items-center justify-center shrink-0">
                  <Factory className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold truncate">Substation Design Suite</p>
                  <p
                    className={`text-xs truncate ${
                      currentPage === 'substation'
                        ? 'text-amber-200 dark:text-slate-900'
                        : 'text-amber-800/80 dark:text-amber-300/80'
                    }`}
                  >
                    11kV / 415V Transformer, HT/LT Switchgear, Busbar &amp; Earthing
                  </p>
                </div>
              </button>

              {/* Dedicated Industrial Automation Sub-Menus */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A] dark:text-amber-300">
                      Industrial Automation
                    </p>
                  </div>
                  <span className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                    {AUTOMATION_SUB_MODULES.length} tools
                  </span>
                </div>
                <div className="space-y-1.5">
                  {AUTOMATION_SUB_MODULES.map((sub) => {
                    const active =
                      currentPage === 'automation' && automationSubModule === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleNavAutomation(sub.id)}
                        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80'
                        }`}
                      >
                        <CalcIcon
                          name={sub.iconName}
                          className={`w-4 h-4 shrink-0 ${
                            active
                              ? 'text-amber-300 dark:text-slate-950'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{sub.label}</p>
                          <p
                            className={`text-[11px] truncate ${
                              active
                                ? 'text-slate-200 dark:text-slate-900/80'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {sub.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BNBC Reference Quick Button */}
              <button
                type="button"
                onClick={() => handleNav('reference')}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-bold cursor-pointer ${
                  currentPage === 'reference'
                    ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">BNBC 2020 Reference &amp; Formulas</span>
              </button>

              {/* Categorized Calculators */}
              {SIDEBAR_CATEGORY_ORDER.map((category) => {
                const groupItems = REGULAR_CALCULATORS.filter((c) => c.category === category);
                if (groupItems.length === 0) return null;
                return (
                  <div key={category} className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                      {category}
                    </p>
                    {groupItems.map((calc) => {
                      const active = currentPage === calc.id;
                      return (
                        <button
                          key={calc.id}
                          type="button"
                          onClick={() => handleNav(calc.id)}
                          className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl flex items-center gap-3 text-left cursor-pointer ${
                            active
                              ? 'bg-[#0B1F3A] text-white dark:bg-amber-500 dark:text-slate-950'
                              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <CalcIcon name={calc.iconName} className="w-5 h-5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{calc.title}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

