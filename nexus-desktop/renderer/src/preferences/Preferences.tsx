import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Language = 'he' | 'en';
export type Theme = 'dark' | 'light' | 'system';
export type Density = 'comfortable' | 'compact';
export type Accent = 'cyan' | 'violet' | 'blue';
export type LandingPage = 'home' | 'engines' | 'jobs' | 'channels' | 'network';

export interface Preferences {
  language: Language;
  theme: Theme;
  density: Density;
  accent: Accent;
  landingPage: LandingPage;
}

const STORAGE_KEY = 'nexus.workbench.preferences.v1';
const DEFAULTS: Preferences = {
  language: 'he',
  theme: 'dark',
  density: 'comfortable',
  accent: 'cyan',
  landingPage: 'home',
};

interface PreferencesContextValue {
  preferences: Preferences;
  update: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  reset: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const value = JSON.parse(raw) as Partial<Preferences>;
    return {
      language: value.language === 'en' ? 'en' : 'he',
      theme: value.theme === 'light' || value.theme === 'system' ? value.theme : 'dark',
      density: value.density === 'compact' ? 'compact' : 'comfortable',
      accent: value.accent === 'violet' || value.accent === 'blue' ? value.accent : 'cyan',
      landingPage: ['engines', 'jobs', 'channels', 'network'].includes(value.landingPage ?? '')
        ? value.landingPage as LandingPage : 'home',
    };
  } catch {
    return DEFAULTS;
  }
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);

  useEffect(() => {
    document.documentElement.lang = preferences.language;
    document.documentElement.dir = preferences.language === 'he' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.density = preferences.density;
    document.documentElement.dataset.accent = preferences.accent;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // The UI remains usable if browser storage is unavailable.
    }
  }, [preferences]);

  const value = useMemo<PreferencesContextValue>(() => ({
    preferences,
    update: (key, next) => setPreferences((current) => ({ ...current, [key]: next })),
    reset: () => setPreferences(DEFAULTS),
  }), [preferences]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used inside PreferencesProvider');
  return context;
}

export const copy = {
  he: {
    home: 'סקירה כללית', engines: 'מנועים', jobs: 'משימות', channels: 'ערוצים',
    network: 'רשת ביתית', settings: 'הגדרות', signOut: 'התנתקות',
    serverOffline: 'השרת אינו מחובר', settingsTitle: 'הגדרות מערכת',
    settingsSubtitle: 'התאמה אישית של סביבת העבודה שלך',
  },
  en: {
    home: 'Overview', engines: 'Engines', jobs: 'Jobs', channels: 'Channels',
    network: 'Home Network', settings: 'Settings', signOut: 'Sign out',
    serverOffline: 'Server offline', settingsTitle: 'System settings',
    settingsSubtitle: 'Customize your workspace',
  },
} as const;
