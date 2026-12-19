/// <reference types="jest" />

const mockAsyncStore: Record<string, string> = {};
const mockSecureStore: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockAsyncStore[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockAsyncStore[key] = value;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete mockAsyncStore[key];
    }),
  },
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore[key] = value;
  }),
  getItemAsync: jest.fn(async (key: string) => mockSecureStore[key] ?? null),
  deleteItemAsync: jest.fn(async (key: string) => {
    delete mockSecureStore[key];
  }),
}));

import { secureStorage } from '../src/storage/secureStorage';
import { AppConfig } from '../src/config/appConfig';
import { apiClient, ApiError } from '../src/api/client';
import { resolveGuidanceRole } from '../src/guidance/guidanceEngine';

describe('Security, Server URL, Role Routing & API Client Tests', () => {
  beforeEach(async () => {
    Object.keys(mockAsyncStore).forEach((k) => delete mockAsyncStore[k]);
    Object.keys(mockSecureStore).forEach((k) => delete mockSecureStore[k]);
    await AppConfig.clearBaseUrl();
  });

  it('never persists passwords and deletes legacy saved-account storage on cleanup', async () => {
    // Seed legacy key from earlier build
    mockAsyncStore['smkc_rn_saved_accounts'] = JSON.stringify([
      { username: 'emp_5', password: 'emp_5' },
    ]);

    await secureStorage.purgeLegacySavedAccounts();
    expect(mockAsyncStore['smkc_rn_saved_accounts']).toBeUndefined();

    // Verify no password-saving methods exist on secureStorage
    expect((secureStorage as Record<string, unknown>).saveAccountCredential).toBeUndefined();
    expect((secureStorage as Record<string, unknown>).getSavedAccounts).toBeUndefined();

    // Save tokens and confirm they reside only in SecureStore
    await secureStorage.saveTokens('access-123', 'refresh-456');
    expect(mockSecureStore['smkc_rn_access_token']).toBe('access-123');
    expect(mockSecureStore['smkc_rn_refresh_token']).toBe('refresh-456');
    expect(Object.values(mockAsyncStore).some((v) => v.includes('access-123'))).toBe(false);
  });

  it('validates and normalizes Server URLs without shipping hardcoded LAN IP', async () => {
    expect(AppConfig.isConfigured).toBe(false);
    expect(AppConfig.isValidServerUrl('http://<MAC_WIFI_IP>:5001/api/v1')).toBe(false);
    expect(AppConfig.isValidServerUrl('ftp://example.com')).toBe(false);
    expect(AppConfig.isValidServerUrl('not-a-url')).toBe(false);

    expect(AppConfig.normalizeApiUrl('https://demo.trycloudflare.com/')).toBe(
      'https://demo.trycloudflare.com/api/v1'
    );
    expect(AppConfig.normalizeApiUrl('http://10.0.0.5:5001/api/v1')).toBe(
      'http://10.0.0.5:5001/api/v1'
    );

    const saved = await AppConfig.saveBaseUrl('https://demo.trycloudflare.com');
    expect(saved).toBe('https://demo.trycloudflare.com/api/v1');
    expect(AppConfig.isConfigured).toBe(true);
  });

  it('routes employee, supervisor, and non-field roles strictly', () => {
    expect(resolveGuidanceRole(['FIELD_EMPLOYEE'], true)).toBe('fieldEmployee');
    expect(resolveGuidanceRole(['SUPERVISOR'], true)).toBe('supervisor');
    expect(resolveGuidanceRole(['ADMIN'], false)).toBe('nonFieldRole');
    expect(resolveGuidanceRole(['SUPER_ADMIN'], true)).toBe('nonFieldRole');
    expect(resolveGuidanceRole(['DEPARTMENT_OFFICER'], false)).toBe('nonFieldRole');
  });

  it('handles mocked login success and clears tokens on unauthorized 401 refresh failure', async () => {
    await AppConfig.saveBaseUrl('https://mock.smkc.local');

    const mockFetch = jest.fn();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    // 1. Mock login success
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          accessToken: 'jwt-access-1',
          refreshToken: 'jwt-refresh-1',
          user: {
            id: 'u-emp-5',
            username: 'emp_5',
            fullName: 'Ward 5 Staff 1',
            roles: ['FIELD_EMPLOYEE'],
            employee: { id: 'e-5', employeeCode: 'SMKC-EMP-W05-1', wardNumber: 5 },
          },
        },
      }),
    });

    const loginRes = await apiClient.login('emp_5', 'emp_5');
    expect(loginRes.user.username).toBe('emp_5');
    expect(loginRes.accessToken).toBe('jwt-access-1');

    // Save tokens, then simulate 401 on /attendance/today + 401 on /auth/refresh
    await secureStorage.saveTokens(loginRes.accessToken, loginRes.refreshToken);
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: 'Token expired', code: 'UNAUTHORIZED' } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: { message: 'Refresh invalid' } }),
      });

    await expect(apiClient.getTodayAttendance()).rejects.toBeInstanceOf(ApiError);
    expect(await secureStorage.getAccessToken()).toBeNull();
    expect(await secureStorage.getRefreshToken()).toBeNull();
  });
});
