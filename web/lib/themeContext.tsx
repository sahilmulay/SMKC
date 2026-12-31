'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppTheme = 'light' | 'dark';

interface PreferencesContextType {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  compactView: boolean;
  setCompactView: (val: boolean) => void;
  autoRefreshSec: number;
  setAutoRefreshSec: (sec: number) => void;
  notificationsEnabled: boolean;
  setNotificationsEnabled: (val: boolean) => void;
  voiceGuidanceEnabled: boolean;
  setVoiceGuidanceEnabled: (val: boolean) => void;
}

const ThemeContext = createContext<PreferencesContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>('light');
  const [compactView, setCompactViewState] = useState(false);
  const [autoRefreshSec, setAutoRefreshSecState] = useState(30);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(true);
  const [voiceGuidanceEnabled, setVoiceGuidanceEnabledState] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = (localStorage.getItem('smkc_theme') as AppTheme) || 'light';
    const nextTheme: AppTheme = savedTheme === 'dark' ? 'dark' : 'light';
    setThemeState(nextTheme);
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');

    const savedCompact = localStorage.getItem('smkc_compact_view') === '1';
    setCompactViewState(savedCompact);
    document.documentElement.classList.toggle('compact-mode', savedCompact);

    const savedRefresh = Number(localStorage.getItem('smkc_auto_refresh_sec'));
    if (!Number.isNaN(savedRefresh) && savedRefresh >= 0) {
      setAutoRefreshSecState(savedRefresh);
    }

    const savedNotif = localStorage.getItem('smkc_notifications');
    if (savedNotif !== null) {
      setNotificationsEnabledState(savedNotif === '1');
    }

    const savedVoice = localStorage.getItem('smkc_voice_guidance');
    if (savedVoice !== null) {
      setVoiceGuidanceEnabledState(savedVoice === '1');
    }
  }, []);

  const setTheme = (next: AppTheme) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('smkc_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
  };

  const setCompactView = (val: boolean) => {
    setCompactViewState(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('smkc_compact_view', val ? '1' : '0');
      document.documentElement.classList.toggle('compact-mode', val);
    }
  };

  const setAutoRefreshSec = (sec: number) => {
    setAutoRefreshSecState(sec);
    if (typeof window !== 'undefined') {
      localStorage.setItem('smkc_auto_refresh_sec', String(sec));
    }
  };

  const setNotificationsEnabled = (val: boolean) => {
    setNotificationsEnabledState(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('smkc_notifications', val ? '1' : '0');
    }
  };

  const setVoiceGuidanceEnabled = (val: boolean) => {
    setVoiceGuidanceEnabledState(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('smkc_voice_guidance', val ? '1' : '0');
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        compactView,
        setCompactView,
        autoRefreshSec,
        setAutoRefreshSec,
        notificationsEnabled,
        setNotificationsEnabled,
        voiceGuidanceEnabled,
        setVoiceGuidanceEnabled,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): PreferencesContextType {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
