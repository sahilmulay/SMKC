import AsyncStorage from '@react-native-async-storage/async-storage';

const SERVER_URL_STORAGE_KEY = 'smkc_rn_server_base_url';

const ENV_API_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim();
const DEFAULT_PRODUCTION_API_URL = 'https://geopresence-backend-production.up.railway.app/api/v1';
const IS_DEV_RUNTIME =
  typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

export class AppConfig {
  static readonly isEnvConfigured: boolean =
    ENV_API_URL.length > 0 && AppConfig.isValidServerUrl(ENV_API_URL);
  static readonly isProductionLocked: boolean = !IS_DEV_RUNTIME && AppConfig.isEnvConfigured;

  static baseUrl: string = ENV_API_URL
    ? AppConfig.normalizeApiUrl(ENV_API_URL)
    : !IS_DEV_RUNTIME
    ? DEFAULT_PRODUCTION_API_URL
    : '';
  static readonly placeholderUrl: string = 'http://<MAC_WIFI_IP>:5001/api/v1';
  static readonly boundaryPolicyLabel: string = 'DRAFT_POSITION_UNVERIFIED';

  static get isConfigured(): boolean {
    return this.baseUrl.length > 0 && this.isValidServerUrl(this.baseUrl);
  }

  static normalizeApiUrl(raw: string): string {
    let trimmed = raw.trim();
    if (!trimmed) return '';
    while (trimmed.endsWith('/')) {
      trimmed = trimmed.slice(0, -1);
    }
    if (!trimmed.endsWith('/api/v1')) {
      trimmed = `${trimmed}/api/v1`;
    }
    return trimmed;
  }

  static isValidServerUrl(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return false;
    }
    if (trimmed.includes('<') || trimmed.includes('>')) {
      return false;
    }
    try {
      const parsed = new URL(trimmed);
      return Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }

  static async loadSavedBaseUrl(): Promise<string> {
    if (this.isProductionLocked) {
      this.baseUrl = this.normalizeApiUrl(ENV_API_URL);
      return this.baseUrl;
    }
    try {
      const saved = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY);
      if (saved && this.isValidServerUrl(saved)) {
        this.baseUrl = this.normalizeApiUrl(saved);
      }
    } catch {
      // keep current baseUrl
    }
    return this.baseUrl;
  }

  static async saveBaseUrl(url: string): Promise<string> {
    if (this.isProductionLocked) {
      return this.baseUrl;
    }
    if (!this.isValidServerUrl(url)) {
      throw new Error('Please enter a valid http:// or https:// server URL.');
    }
    const normalized = this.normalizeApiUrl(url);
    this.baseUrl = normalized;
    await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
    return normalized;
  }

  static async clearBaseUrl(): Promise<string> {
    this.baseUrl = ENV_API_URL
      ? AppConfig.normalizeApiUrl(ENV_API_URL)
      : !IS_DEV_RUNTIME
      ? DEFAULT_PRODUCTION_API_URL
      : '';
    await AsyncStorage.removeItem(SERVER_URL_STORAGE_KEY);
    return this.baseUrl;
  }
}
