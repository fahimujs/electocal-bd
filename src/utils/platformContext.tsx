import React, { createContext, useContext, useEffect, useState } from 'react';
import type { PageId } from '../types/electrical';

export type AppLanguage = 'en' | 'bn';

interface PlatformPrefsContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  studyMode: boolean;
  setStudyMode: (enabled: boolean) => void;
  toggleStudyMode: () => void;
  navigate: (page: PageId) => void;
}

const STUDY_KEY = 'electrocalc_bd_study_mode_v1';

const PlatformPrefsContext = createContext<PlatformPrefsContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  studyMode: false,
  setStudyMode: () => {},
  toggleStudyMode: () => {},
  navigate: () => {},
});

export function PlatformPrefsProvider({
  children,
  onNavigate,
}: {
  children: React.ReactNode;
  onNavigate?: (page: PageId) => void;
}) {
  const lang: AppLanguage = 'en';

  const [studyMode, setStudyModeState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(STUDY_KEY) === 'true';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STUDY_KEY, String(studyMode));
    } catch {
      // Ignore storage quota errors
    }
  }, [studyMode]);

  const setLang = () => {};
  const toggleLang = () => {};
  const setStudyMode = (enabled: boolean) => setStudyModeState(enabled);
  const toggleStudyMode = () => setStudyModeState((prev) => !prev);
  const navigate = (page: PageId) => {
    if (onNavigate) onNavigate(page);
  };

  return (
    <PlatformPrefsContext.Provider
      value={{ lang, setLang, toggleLang, studyMode, setStudyMode, toggleStudyMode, navigate }}
    >
      {children}
    </PlatformPrefsContext.Provider>
  );
}

export function usePlatformPrefs() {
  return useContext(PlatformPrefsContext);
}
