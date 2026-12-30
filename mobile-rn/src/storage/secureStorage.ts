import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACCESS_TOKEN_KEY = 'smkc_rn_access_token';
const REFRESH_TOKEN_KEY = 'smkc_rn_refresh_token';
const USER_JSON_KEY = 'smkc_rn_user_json';
const LEGACY_SAVED_ACCOUNTS_KEY = 'smkc_rn_saved_accounts';
const LANGUAGE_KEY = 'smkc_rn_language';

export const secureStorage = {
  async purgeLegacySavedAccounts(): Promise<void> {
    try {
      await AsyncStorage.removeItem(LEGACY_SAVED_ACCOUNTS_KEY);
    } catch {
      // ignore
    }
  },

  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
  },

  async getAccessToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async saveUserJson(user: Record<string, unknown>): Promise<void> {
    await AsyncStorage.setItem(USER_JSON_KEY, JSON.stringify(user));
  },

  async getUserJson(): Promise<Record<string, unknown> | null> {
    try {
      const raw = await AsyncStorage.getItem(USER_JSON_KEY);
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  },

  async clearSession(): Promise<void> {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY).catch(() => undefined);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(USER_JSON_KEY).catch(() => undefined);
  },

  async saveLanguage(lang: 'en' | 'mr' | 'kn'): Promise<void> {
    await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  },

  async getLanguage(): Promise<'en' | 'mr' | 'kn'> {
    try {
      const val = await AsyncStorage.getItem(LANGUAGE_KEY);
      if (val === 'mr' || val === 'kn' || val === 'en') return val;
    } catch {
      // ignore
    }
    return 'en';
  },

  async saveMutePreference(userId: string, muted: boolean): Promise<void> {
    await AsyncStorage.setItem(`smkc_rn_voice_muted_${userId || 'anon'}`, muted ? '1' : '0');
  },

  async getMutePreference(userId: string): Promise<boolean> {
    try {
      const val = await AsyncStorage.getItem(`smkc_rn_voice_muted_${userId || 'anon'}`);
      return val === '1';
    } catch {
      return false;
    }
  },

  async getOrCreateDeviceId(): Promise<string> {
    const key = 'smkc_rn_device_id';
    try {
      const existing = await AsyncStorage.getItem(key);
      if (existing) return existing;
      const created = `rn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem(key, created);
      return created;
    } catch {
      return `rn-fallback-${Date.now()}`;
    }
  },
};
