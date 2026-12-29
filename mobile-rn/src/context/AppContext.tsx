import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { AppState } from 'react-native';
import { AppConfig } from '../config/appConfig';
import { apiClient, AuthUser, TodayAttendanceResponse, ApiError } from '../api/client';
import { secureStorage } from '../storage/secureStorage';
import { offlineQueue } from '../storage/offlineQueue';
import { startBackgroundTracking, stopBackgroundTracking } from '../services/backgroundTracking';
import { AppLang } from '../i18n/translations';
import { voiceService } from '../guidance/voiceService';

interface AppContextValue {
  isBootstrapping: boolean;
  isLoadingAuth: boolean;
  user: AuthUser | null;
  authError: string | null;
  language: AppLang;
  isMuted: boolean;
  serverUrl: string;
  attendance: TodayAttendanceResponse;
  isLoadingAttendance: boolean;
  attendanceError: string | null;
  justCheckedIn: boolean;
  pendingSyncCount: number;
  isSyncingOffline: boolean;
  setLanguage: (lang: AppLang) => Promise<void>;
  toggleMute: () => Promise<void>;
  updateServerUrl: (url: string) => Promise<void>;
  resetServerUrl: () => Promise<void>;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshAttendance: () => Promise<void>;
  markJustCheckedIn: () => void;
  syncOfflineQueue: () => Promise<void>;
  refreshPendingSyncCount: () => Promise<void>;
}

const DEFAULT_ATTENDANCE: TodayAttendanceResponse = {
  status: 'NOT_CHECKED_IN',
  attendance: null,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [language, setLanguageState] = useState<AppLang>('en');
  const [isMuted, setIsMuted] = useState(false);
  const [serverUrl, setServerUrl] = useState(AppConfig.baseUrl);
  const [attendance, setAttendance] = useState<TodayAttendanceResponse>(DEFAULT_ATTENDANCE);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);

  const refreshPendingSyncCount = useCallback(async () => {
    const count = await offlineQueue.getPendingCount();
    setPendingSyncCount(count);
  }, []);

  const refreshAttendance = useCallback(async () => {
    setIsLoadingAttendance(true);
    setAttendanceError(null);
    try {
      const today = await apiClient.getTodayAttendance();
      setAttendance(today);
      if (today.status === 'PRESENT_TRACKING') {
        startBackgroundTracking().catch(() => undefined);
      } else {
        stopBackgroundTracking().catch(() => undefined);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to fetch today status.';
      setAttendanceError(msg);
    } finally {
      setIsLoadingAttendance(false);
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (isSyncingOffline) return;
    setIsSyncingOffline(true);
    try {
      const queuedAtt = await offlineQueue.getQueuedAttendance();
      for (const item of queuedAtt) {
        try {
          await apiClient.submitAttendancePhoto({
            isCheckIn: item.isCheckIn,
            photoUri: item.photoUri,
            latitude: item.latitude,
            longitude: item.longitude,
            accuracy: item.accuracy,
            isMock: item.isMock,
            deviceTimestamp: item.deviceTimestamp,
          });
          if (typeof item.id === 'number') {
            await offlineQueue.deleteAttendance(item.id);
          }
        } catch (err) {
          if (err instanceof ApiError && err.code === 'NETWORK_OFFLINE') {
            break;
          }
          // Drop non-retryable server rejections so queue doesn't block forever
          if (typeof item.id === 'number') {
            await offlineQueue.deleteAttendance(item.id);
          }
        }
      }

      const batch = await offlineQueue.getQueuedLocations(50);
      if (batch.length > 0) {
        await apiClient.syncLocationBatch(
          batch.map((p) => ({
            latitude: p.latitude,
            longitude: p.longitude,
            accuracy: p.accuracy,
            isMock: p.isMock,
            timestamp: p.deviceTimestamp,
          }))
        );
        await offlineQueue.deleteLocations(
          batch.map((p) => p.id).filter((id): id is number => typeof id === 'number')
        );
      }
    } catch {
      // Remain queued until connectivity improves
    } finally {
      await refreshPendingSyncCount();
      setIsSyncingOffline(false);
    }
  }, [isSyncingOffline, refreshPendingSyncCount]);

  useEffect(() => {
    (async () => {
      await secureStorage.purgeLegacySavedAccounts();
      const [loadedUrl, loadedLang, token, savedUser] = await Promise.all([
        AppConfig.loadSavedBaseUrl(),
        secureStorage.getLanguage(),
        secureStorage.getAccessToken(),
        secureStorage.getUserJson(),
      ]);
      setServerUrl(loadedUrl);
      setLanguageState(loadedLang);
      await refreshPendingSyncCount();

      if (token && savedUser && AppConfig.isConfigured) {
        try {
          const freshUser = await apiClient.getMe();
          setUser(freshUser);
          await secureStorage.saveUserJson(freshUser as unknown as Record<string, unknown>);
          const muted = await secureStorage.getMutePreference(freshUser.id);
          setIsMuted(muted);
          if (freshUser.employee) {
            await refreshAttendance();
          }
          syncOfflineQueue().catch(() => undefined);
        } catch {
          await secureStorage.clearSession();
          setUser(null);
        }
      }
      setIsBootstrapping(false);
    })();
  }, [refreshAttendance, refreshPendingSyncCount]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && user) {
        syncOfflineQueue().catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [user, syncOfflineQueue]);

  const setLanguage = useCallback(async (lang: AppLang) => {
    setLanguageState(lang);
    await secureStorage.saveLanguage(lang);
  }, []);

  const toggleMute = useCallback(async () => {
    const next = !isMuted;
    setIsMuted(next);
    if (next) {
      await voiceService.stop();
    }
    await secureStorage.saveMutePreference(user?.id || 'anon', next);
  }, [isMuted, user?.id]);

  const updateServerUrl = useCallback(async (url: string) => {
    const saved = await AppConfig.saveBaseUrl(url);
    setServerUrl(saved);
  }, []);

  const resetServerUrl = useCallback(async () => {
    const def = await AppConfig.clearBaseUrl();
    setServerUrl(def);
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      if (!AppConfig.isConfigured) {
        setAuthError('Please configure the Server URL before signing in.');
        return false;
      }
      setIsLoadingAuth(true);
      setAuthError(null);
      setJustCheckedIn(false);
      voiceService.clearSpoken();
      try {
        const res = await apiClient.login(username.trim(), password);
        await secureStorage.saveTokens(res.accessToken, res.refreshToken);
        await secureStorage.saveUserJson(res.user as unknown as Record<string, unknown>);
        const muted = await secureStorage.getMutePreference(res.user.id);
        setIsMuted(muted);
        setUser(res.user);
        if (res.user.employee) {
          await refreshAttendance();
        } else {
          setAttendance(DEFAULT_ATTENDANCE);
        }
        syncOfflineQueue().catch(() => undefined);
        return true;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
        return false;
      } finally {
        setIsLoadingAuth(false);
      }
    },
    [refreshAttendance, syncOfflineQueue]
  );

  const logout = useCallback(async () => {
    await stopBackgroundTracking();
    const rt = await secureStorage.getRefreshToken();
    await apiClient.logout(rt);
    await secureStorage.clearSession();
    await voiceService.stop();
    voiceService.clearSpoken();
    setUser(null);
    setAttendance(DEFAULT_ATTENDANCE);
    setAttendanceError(null);
    setJustCheckedIn(false);
    setAuthError(null);
  }, []);

  const markJustCheckedIn = useCallback(() => {
    setJustCheckedIn(true);
  }, []);

  return (
    <AppContext.Provider
      value={{
        isBootstrapping,
        isLoadingAuth,
        user,
        authError,
        language,
        isMuted,
        serverUrl,
        attendance,
        isLoadingAttendance,
        attendanceError,
        justCheckedIn,
        pendingSyncCount,
        isSyncingOffline,
        setLanguage,
        toggleMute,
        updateServerUrl,
        resetServerUrl,
        login,
        logout,
        refreshAttendance,
        markJustCheckedIn,
        syncOfflineQueue,
        refreshPendingSyncCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
