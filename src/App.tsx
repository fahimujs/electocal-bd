import React, { useCallback, useEffect, useState } from 'react';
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
import { SupportChatWidget } from './components/SupportChatWidget';
import { WelcomePopup } from './components/WelcomePopup';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { LoadCalcPage } from './pages/LoadCalcPage';
import { BasicCalcPage } from './pages/BasicCalcPage';
import { CableSizingPage } from './pages/CableSizingPage';
import { BreakerSizingPage } from './pages/BreakerSizingPage';
import { SubstationPage } from './pages/SubstationPage';
import { PfiPage } from './pages/PfiPage';
import { MotorPage } from './pages/MotorPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { SolarPage } from './pages/SolarPage';
import { EarthingLightningPage } from './pages/EarthingLightningPage';
import { EnergyBillPage } from './pages/EnergyBillPage';
import { IlluminationPage } from './pages/IlluminationPage';
import { ReferenceLibraryPage } from './pages/ReferenceLibraryPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { IndustrialAutomationPage } from './pages/IndustrialAutomationPage';
import { AutomationSubModule } from './utils/automationEngine';

function isAdminPathname(pathname: string): boolean {
  const cleaned = pathname.replace(/\/+$/, '');
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return cleaned === '/admin' || (basePath !== '' && cleaned === `${basePath}/admin`);
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPathname(window.location.pathname) : false
  );
  const [currentPage, setCurrentPage] = useState<PageId>('home');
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
    const handlePopState = () => {
      setIsAdminRoute(isAdminPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLeaveAdmin = useCallback(() => {
    const homePath = import.meta.env.BASE_URL || '/';
    if (window.location.pathname !== homePath) {
      window.history.pushState({}, '', homePath);
    }
    setIsAdminRoute(false);
  }, []);

  const handleNavigate = (page: PageId) => {
    setCurrentPage(page);
    setRecentIds(recordRecentCalculator(page));
  };

  const handleNavigateAutomation = (sub: AutomationSubModule) => {
    setAutomationSubModule(sub);
    setCurrentPage('automation');
    setRecentIds(recordRecentCalculator('automation'));
  };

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
        <PlatformPrefsProvider>
          <OfflineIndicator />
          <AdminPage onBackToSite={handleLeaveAdmin} />
        </PlatformPrefsProvider>
      </FirestoreErrorBoundary>
    );
  }

  return (
    <FirestoreErrorBoundary>
      <PlatformPrefsProvider>
        <WelcomePopup />
        <OfflineIndicator />
        <PWAInstallBanner />
        <SupportChatWidget />
        <Layout
          currentPage={currentPage}
          onNavigate={handleNavigate}
          automationSubModule={automationSubModule}
          onNavigateAutomation={handleNavigateAutomation}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          savedProjectCount={projects.length + workspaceProjects.length}
        >
          {renderPage()}
        </Layout>
      </PlatformPrefsProvider>
    </FirestoreErrorBoundary>
  );
}
