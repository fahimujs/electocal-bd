import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  EngineeringProjectWorkspace,
  LoadCalculationResult,
  PageId,
  SavedCalculation,
} from './types/electrical';
import {
  assignCalculationToWorkspace,
  clearHistory,
  deleteProject,
  deleteWorkspaceProject,
  duplicateProject,
  duplicateWorkspaceProject,
  emptyDeletedProjects,
  getDeletedProjects,
  getFavourites,
  getHistory,
  getLastLoadResult,
  getRecentCalculators,
  getSavedProjects,
  getStoredTheme,
  getWorkspaceProjects,
  importProjectsFromJson,
  permanentlyDeleteProject,
  pushHistory,
  recordRecentCalculator,
  renameProject,
  restoreDeletedProject,
  saveLastLoadResult,
  saveProject,
  saveWorkspaceProject,
  setStoredTheme,
  toggleFavourite,
} from './utils/storage';
import { PlatformPrefsProvider } from './utils/platformContext';
import { Layout } from './components/Layout';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { WelcomePopup } from './components/WelcomePopup';
import { HomePage } from './pages/HomePage';
import { AutomationSubModule } from './utils/automationEngine';
import { SEO_PAGES, resolvePageIdFromLocation } from './data/seoContent';
import { applyPageSeoMeta, getCanonicalPath } from './utils/seoMeta';
import { initAnalytics, trackPageView } from './utils/analytics';

// Lazy-loaded pages & widgets for fast mobile load on slow Bangladesh networks
const SupportChatWidget = lazy(() =>
  import('./components/SupportChatWidget').then((m) => ({ default: m.SupportChatWidget }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const LoadCalcPage = lazy(() =>
  import('./pages/LoadCalcPage').then((m) => ({ default: m.LoadCalcPage }))
);
const BasicCalcPage = lazy(() =>
  import('./pages/BasicCalcPage').then((m) => ({ default: m.BasicCalcPage }))
);
const CableSizingPage = lazy(() =>
  import('./pages/CableSizingPage').then((m) => ({ default: m.CableSizingPage }))
);
const BreakerSizingPage = lazy(() =>
  import('./pages/BreakerSizingPage').then((m) => ({ default: m.BreakerSizingPage }))
);
const SubstationPage = lazy(() =>
  import('./pages/SubstationPage').then((m) => ({ default: m.SubstationPage }))
);
const PfiPage = lazy(() =>
  import('./pages/PfiPage').then((m) => ({ default: m.PfiPage }))
);
const MotorPage = lazy(() =>
  import('./pages/MotorPage').then((m) => ({ default: m.MotorPage }))
);
const GeneratorPage = lazy(() =>
  import('./pages/GeneratorPage').then((m) => ({ default: m.GeneratorPage }))
);
const SolarPage = lazy(() =>
  import('./pages/SolarPage').then((m) => ({ default: m.SolarPage }))
);
const EarthingLightningPage = lazy(() =>
  import('./pages/EarthingLightningPage').then((m) => ({ default: m.EarthingLightningPage }))
);
const EnergyBillPage = lazy(() =>
  import('./pages/EnergyBillPage').then((m) => ({ default: m.EnergyBillPage }))
);
const BillCheckPage = lazy(() =>
  import('./pages/BillCheckPage').then((m) => ({ default: m.BillCheckPage }))
);
const PrepaidRechargePage = lazy(() =>
  import('./pages/PrepaidRechargePage').then((m) => ({ default: m.PrepaidRechargePage }))
);
const IpsBackupPage = lazy(() =>
  import('./pages/IpsBackupPage').then((m) => ({ default: m.IpsBackupPage }))
);
const WiringBoqPage = lazy(() =>
  import('./pages/WiringBoqPage').then((m) => ({ default: m.WiringBoqPage }))
);
const GeneratorFuelPage = lazy(() =>
  import('./pages/GeneratorFuelPage').then((m) => ({ default: m.GeneratorFuelPage }))
);
const IlluminationPage = lazy(() =>
  import('./pages/IlluminationPage').then((m) => ({ default: m.IlluminationPage }))
);
const ReferenceLibraryPage = lazy(() =>
  import('./pages/ReferenceLibraryPage').then((m) => ({ default: m.ReferenceLibraryPage }))
);
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const IndustrialAutomationPage = lazy(() =>
  import('./pages/IndustrialAutomationPage').then((m) => ({
    default: m.IndustrialAutomationPage,
  }))
);

function getBasePrefix(): string {
  return (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
}

function stripBasePrefix(pathname: string): string {
  const basePrefix = getBasePrefix();
  if (basePrefix && (pathname === basePrefix || pathname.startsWith(`${basePrefix}/`))) {
    const stripped = pathname.slice(basePrefix.length);
    return stripped || '/';
  }
  return pathname;
}

function withBasePrefix(canonicalPath: string): string {
  const basePrefix = getBasePrefix();
  if (!basePrefix) return canonicalPath;
  return canonicalPath === '/' ? `${basePrefix}/` : `${basePrefix}${canonicalPath}`;
}

function isAdminPathname(pathname: string): boolean {
  const cleaned = stripBasePrefix(pathname).replace(/\/+$/, '');
  return cleaned === '/admin';
}

function getInitialPageFromUrl(): PageId {
  if (typeof window === 'undefined') return 'home';
  return resolvePageIdFromLocation(
    stripBasePrefix(window.location.pathname),
    window.location.search
  );
}

function PageLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300"
    >
      <span className="w-4 h-4 rounded-full border-2 border-[#0B1F3A] dark:border-amber-400 border-t-transparent animate-spin" />
      <span>Loading calculator...</span>
    </div>
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPathname(window.location.pathname) : false
  );
  const [currentPage, setCurrentPage] = useState<PageId>(() => getInitialPageFromUrl());
  const [automationSubModule, setAutomationSubModule] = useState<AutomationSubModule>('plc');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getStoredTheme());
  const [favourites, setFavourites] = useState<PageId[]>(() => getFavourites());
  const [recentIds, setRecentIds] = useState<PageId[]>(() => getRecentCalculators());
  const [projects, setProjects] = useState<SavedCalculation[]>(() => getSavedProjects());
  const [workspaceProjects, setWorkspaceProjects] = useState<EngineeringProjectWorkspace[]>(() =>
    getWorkspaceProjects()
  );
  const [deletedProjects, setDeletedProjects] = useState<SavedCalculation[]>(() =>
    getDeletedProjects()
  );
  const [history, setHistory] = useState<SavedCalculation[]>(() => getHistory());
  const [lastLoadResult, setLastLoadResult] = useState<LoadCalculationResult | null>(() =>
    getLastLoadResult()
  );
  const [projectToEdit, setProjectToEdit] = useState<SavedCalculation | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    initAnalytics();
  }, []);

  useEffect(() => {
    if (isAdminRoute) return;
    applyPageSeoMeta(currentPage);
    const targetPath = getCanonicalPath(currentPage);
    trackPageView(targetPath, SEO_PAGES[currentPage]?.title ?? 'ElectroCalc BD');
    // Normalize legacy /?tool=... links and legacy slug aliases to clean canonical URLs
    if (typeof window !== 'undefined') {
      const normalizedCurrentPath = stripBasePrefix(window.location.pathname).replace(/\/+$/, '');
      const normalizedTargetPath = targetPath === '/' ? '' : targetPath;
      if (window.location.search.includes('tool=') || normalizedCurrentPath !== normalizedTargetPath) {
        window.history.replaceState({ page: currentPage }, '', withBasePrefix(targetPath));
      }
    }
  }, [currentPage, isAdminRoute]);

  useEffect(() => {
    const handlePopState = () => {
      const admin = isAdminPathname(window.location.pathname);
      setIsAdminRoute(admin);
      if (!admin) {
        setCurrentPage(
          resolvePageIdFromLocation(
            stripBasePrefix(window.location.pathname),
            window.location.search
          )
        );
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLeaveAdmin = useCallback(() => {
    const homeUrl = withBasePrefix('/');
    if (window.location.pathname !== homeUrl) {
      window.history.pushState({}, '', homeUrl);
    }
    setIsAdminRoute(false);
    setCurrentPage('home');
  }, []);

  const handleNavigate = useCallback((page: PageId) => {
    setCurrentPage(page);
    setRecentIds(recordRecentCalculator(page));
    if (typeof window !== 'undefined') {
      const browserPath = withBasePrefix(getCanonicalPath(page));
      if (window.location.pathname !== browserPath || window.location.search !== '') {
        window.history.pushState({ page }, '', browserPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleNavigateAutomation = useCallback((sub: AutomationSubModule) => {
    setAutomationSubModule(sub);
    setCurrentPage('automation');
    setRecentIds(recordRecentCalculator('automation'));
    if (typeof window !== 'undefined') {
      const browserPath = withBasePrefix(getCanonicalPath('automation'));
      if (window.location.pathname !== browserPath || window.location.search !== '') {
        window.history.pushState({ page: 'automation' }, '', browserPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleFavourite = (id: PageId) => {
    setFavourites(toggleFavourite(id));
  };

  const handleSaveProject = (entry: SavedCalculation) => {
    setProjects(saveProject(entry));
    setHistory(
      pushHistory({
        ...entry,
        id: `hist_save_${Date.now()}`,
        createdAt: new Date().toISOString(),
        summary: `[Saved Project] ${entry.summary}`,
      })
    );
  };

  const handleDuplicateProject = (id: string) => {
    setProjects(duplicateProject(id));
  };

  const handleDeleteProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    setProjects(deleteProject(id));
    setDeletedProjects(getDeletedProjects());
    if (target) {
      setHistory(
        pushHistory({
          ...target,
          id: `hist_del_${Date.now()}`,
          createdAt: new Date().toISOString(),
          summary: `[Deleted Project] ${target.summary}`,
        })
      );
    }
  };

  const handleRestoreDeletedProject = (id: string) => {
    const res = restoreDeletedProject(id);
    setProjects(res.projects);
    setDeletedProjects(res.deletedProjects);
  };

  const handlePermanentlyDeleteProject = (id: string) => {
    setDeletedProjects(permanentlyDeleteProject(id));
  };

  const handleEmptyDeletedProjects = () => {
    setDeletedProjects(emptyDeletedProjects());
  };

  const handleRenameProject = (id: string, name: string) => {
    setProjects(renameProject(id, name));
  };

  const handleEditProject = (project: SavedCalculation) => {
    setProjectToEdit(project);
    handleNavigate(project.calculatorId);
  };

  const handleClearProjectToLoad = useCallback(() => {
    setProjectToEdit(null);
  }, []);

  const handleImportProjectsJson = (rawJson: string) => {
    const res = importProjectsFromJson(rawJson);
    setProjects(res.projects);
    if (!res.error && res.importedCount > 0) {
      setHistory(
        pushHistory({
          id: `hist_imp_${Date.now()}`,
          name: `Imported ${res.importedCount} Project(s)`,
          calculatorId: 'projects',
          calculatorTitle: 'Project Backup Import',
          createdAt: new Date().toISOString(),
          summary: `[Imported JSON] Added ${res.importedCount} saved calculation(s)`,
          primaryAnswer: `${res.importedCount} imported`,
          inputs: { importedCount: res.importedCount },
          resultSnapshot: {
            formulaUsed: 'JSON Workspace Backup Import',
            steps: [`Imported ${res.importedCount} saved calculation record(s) into My Projects.`],
            metrics: [{ label: 'Imported Count', value: String(res.importedCount) }],
            recommendationEn: 'Review imported projects under Saved Calculations.',
            recommendationBn: 'ইমপোর্ট করা প্রজেক্টগুলো Saved Calculations ট্যাবে দেখুন।',
          },
        })
      );
    }
    return { importedCount: res.importedCount, error: res.error };
  };

  const handleRecordHistory = (entry: SavedCalculation) => {
    setHistory(pushHistory(entry));
  };

  const handleClearHistory = () => {
    clearHistory();
    setHistory([]);
  };

  const handleSaveLastLoad = useCallback((res: LoadCalculationResult) => {
    saveLastLoadResult(res);
    setLastLoadResult(res);
  }, []);

  const handleSaveWorkspaceProject = (ws: EngineeringProjectWorkspace) => {
    setWorkspaceProjects(saveWorkspaceProject(ws));
  };

  const handleDuplicateWorkspaceProject = (id: string) => {
    setWorkspaceProjects(duplicateWorkspaceProject(id));
  };

  const handleDeleteWorkspaceProject = (id: string) => {
    setWorkspaceProjects(deleteWorkspaceProject(id));
  };

  const handleAssignCalculationToWorkspace = (
    calcId: string,
    workspaceProjectId: string | undefined
  ) => {
    setProjects(assignCalculationToWorkspace(calcId, workspaceProjectId));
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return (
          <HomePage
            mode="home"
            onNavigate={handleNavigate}
            favourites={favourites}
            recentIds={recentIds}
            onToggleFavourite={handleToggleFavourite}
            savedProjectCount={projects.length}
          />
        );
      case 'calculators':
        return (
          <HomePage
            mode="calculators"
            onNavigate={handleNavigate}
            favourites={favourites}
            recentIds={recentIds}
            onToggleFavourite={handleToggleFavourite}
            savedProjectCount={projects.length}
          />
        );
      case 'load':
        return (
          <LoadCalcPage
            isFavourite={favourites.includes('load')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
            onSaveLastLoad={handleSaveLastLoad}
            onNavigate={handleNavigate}
            projectToLoad={projectToEdit}
            onClearProjectToLoad={handleClearProjectToLoad}
          />
        );
      case 'basic':
        return (
          <BasicCalcPage
            isFavourite={favourites.includes('basic')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
            onNavigate={handleNavigate}
          />
        );
      case 'cable':
        return (
          <CableSizingPage
            isFavourite={favourites.includes('cable')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'breaker':
        return (
          <BreakerSizingPage
            isFavourite={favourites.includes('breaker')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'substation':
        return (
          <SubstationPage
            isFavourite={favourites.includes('substation')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
            lastLoadResult={lastLoadResult}
          />
        );
      case 'pfi':
        return (
          <PfiPage
            isFavourite={favourites.includes('pfi')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'motor':
        return (
          <MotorPage
            isFavourite={favourites.includes('motor')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'generator':
        return (
          <GeneratorPage
            isFavourite={favourites.includes('generator')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
            lastLoadResult={lastLoadResult}
          />
        );
      case 'solar':
        return (
          <SolarPage
            isFavourite={favourites.includes('solar')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'earthing':
        return (
          <EarthingLightningPage
            isFavourite={favourites.includes('earthing')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'bill':
        return (
          <EnergyBillPage
            isFavourite={favourites.includes('bill')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'bill_check':
        return (
          <BillCheckPage
            isFavourite={favourites.includes('bill_check')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'prepaid':
        return (
          <PrepaidRechargePage
            isFavourite={favourites.includes('prepaid')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'ips':
        return (
          <IpsBackupPage
            isFavourite={favourites.includes('ips')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'wiring_boq':
        return (
          <WiringBoqPage
            isFavourite={favourites.includes('wiring_boq')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
            savedProjects={projects}
          />
        );
      case 'gen_fuel':
        return (
          <GeneratorFuelPage
            isFavourite={favourites.includes('gen_fuel')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'illumination':
        return (
          <IlluminationPage
            isFavourite={favourites.includes('illumination')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'reference':
        return <ReferenceLibraryPage />;
      case 'projects':
        return (
          <ProjectsPage
            projects={projects}
            workspaceProjects={workspaceProjects}
            deletedProjects={deletedProjects}
            history={history}
            onSaveWorkspaceProject={handleSaveWorkspaceProject}
            onDuplicateWorkspaceProject={handleDuplicateWorkspaceProject}
            onDeleteWorkspaceProject={handleDeleteWorkspaceProject}
            onAssignCalculationToWorkspace={handleAssignCalculationToWorkspace}
            onDeleteProject={handleDeleteProject}
            onDuplicateProject={handleDuplicateProject}
            onRenameProject={handleRenameProject}
            onEditProject={handleEditProject}
            onRestoreDeletedProject={handleRestoreDeletedProject}
            onPermanentlyDeleteProject={handlePermanentlyDeleteProject}
            onEmptyDeletedProjects={handleEmptyDeletedProjects}
            onImportProjectsJson={handleImportProjectsJson}
            onClearHistory={handleClearHistory}
            onNavigate={handleNavigate}
          />
        );
      case 'automation':
        return (
          <IndustrialAutomationPage
            activeSubModule={automationSubModule}
            onSelectSubModule={setAutomationSubModule}
            isFavourite={favourites.includes('automation')}
            onToggleFavourite={handleToggleFavourite}
            onSaveProject={handleSaveProject}
            onRecordHistory={handleRecordHistory}
          />
        );
      default:
        return null;
    }
  };

  if (isAdminRoute) {
    return (
      <FirestoreErrorBoundary>
        <PlatformPrefsProvider onNavigate={handleNavigate}>
          <OfflineIndicator />
          <Suspense fallback={<PageLoadingFallback />}>
            <AdminPage onBackToSite={handleLeaveAdmin} />
          </Suspense>
        </PlatformPrefsProvider>
      </FirestoreErrorBoundary>
    );
  }

  return (
    <FirestoreErrorBoundary>
      <PlatformPrefsProvider onNavigate={handleNavigate}>
        <WelcomePopup />
        <OfflineIndicator />
        <PWAInstallBanner />
        <Suspense fallback={null}>
          <SupportChatWidget />
        </Suspense>
        <Layout
          currentPage={currentPage}
          onNavigate={handleNavigate}
          automationSubModule={automationSubModule}
          onNavigateAutomation={handleNavigateAutomation}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          savedProjectCount={projects.length + workspaceProjects.length}
        >
          <Suspense fallback={<PageLoadingFallback />}>{renderPage()}</Suspense>
        </Layout>
      </PlatformPrefsProvider>
    </FirestoreErrorBoundary>
  );
}
