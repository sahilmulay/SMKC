import { AppConfig } from '../config/appConfig';
import { secureStorage } from '../storage/secureStorage';

export interface AuthEmployeeProfile {
  id: string;
  employeeCode: string;
  fullName?: string;
  designation?: string;
  departmentName?: string;
  wardId?: string;
  wardNumber?: number;
  wardName?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  roles: string[];
  employee?: AuthEmployeeProfile | null;
}

export interface AttendanceRecord {
  id: string;
  check_in_time: string;
  check_out_time?: string | null;
  check_in_status?: string;
  total_duty_minutes?: number;
}

export interface TodayAttendanceResponse {
  status: 'NOT_CHECKED_IN' | 'PRESENT_TRACKING' | 'CHECKED_OUT';
  attendance: AttendanceRecord | null;
}

export interface TaskWorkLog {
  id: string;
  employee_id: string;
  ward_id: string | null;
  task_title: string;
  task_notes: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  before_photo_path: string;
  before_lat: number;
  before_lng: number;
  before_accuracy: number | null;
  before_captured_at: string;
  after_photo_path: string | null;
  after_lat: number | null;
  after_lng: number | null;
  after_accuracy: number | null;
  after_captured_at: string | null;
  after_notes: string | null;
  employee_code?: string;
  employee_name?: string;
  designation?: string;
  department_name?: string;
  ward_number?: number | null;
  ward_name?: string | null;
}

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface CitizenComplaint {
  id: string;
  ticket_code: string | null;
  citizen_name: string;
  citizen_phone: string | null;
  ward_id: string | null;
  category: string;
  rating: number | null;
  description: string;
  photo_path: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ComplaintStatus;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  ward_number?: number | null;
  ward_name?: string | null;
  resolver_name?: string | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code?: string
  ) {
    super(message);
  }
}

let activeRefreshPromise: Promise<boolean> | null = null;
let onSessionExpiredCallback: ((reason?: string) => void) | null = null;

export function setOnSessionExpired(cb: ((reason?: string) => void) | null): void {
  onSessionExpiredCallback = cb;
}

async function refreshTokens(reason?: string): Promise<boolean> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const rt = await secureStorage.getRefreshToken();
    if (!rt) {
      onSessionExpiredCallback?.(reason);
      return false;
    }

    try {
      const res = await fetch(`${AppConfig.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          await secureStorage.clearSession();
          onSessionExpiredCallback?.(reason);
        }
        return false;
      }
      const json = await res.json();
      if (json?.success && json?.data?.accessToken && json?.data?.refreshToken) {
        await secureStorage.saveTokens(json.data.accessToken, json.data.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  await AppConfig.loadSavedBaseUrl();
  if (!AppConfig.isConfigured) {
    throw new ApiError('Server URL is not configured.', 0, 'SERVER_NOT_CONFIGURED');
  }
  const token = await secureStorage.getAccessToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${AppConfig.baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Network error: unable to reach SMKC server.', 0, 'NETWORK_OFFLINE');
  }

  if (res.status === 401 && retryOn401 && !path.includes('/auth/login') && !path.includes('/auth/refresh')) {
    const peekJson =
      typeof res.clone === 'function' ? await res.clone().json().catch(() => null) : null;
    const revokedReason =
      peekJson?.error?.code === 'SESSION_REVOKED'
        ? peekJson?.error?.message ||
          'You have been logged out by the Super Admin. Please sign in again.'
        : undefined;
    const refreshed = revokedReason ? false : await refreshTokens();
    if (refreshed && !(options.body instanceof FormData)) {
      return request<T>(path, options, false);
    }
    if (!refreshed) {
      await secureStorage.clearSession();
      onSessionExpiredCallback?.(revokedReason);
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const errMsg = json?.error?.message || json?.message || `Server error (${res.status})`;
    const errCode = json?.error?.code;
    throw new ApiError(errMsg, res.status, errCode);
  }

  return (json?.data ?? json) as T;
}

async function uploadMultipart<T>(
  path: string,
  form: FormData,
  retryOn401 = true
): Promise<T> {
  await AppConfig.loadSavedBaseUrl();
  if (!AppConfig.isConfigured) {
    throw new ApiError('Server URL is not configured.', 0, 'SERVER_NOT_CONFIGURED');
  }
  const token = await secureStorage.getAccessToken();

  const sendXhr = (): Promise<{ status: number; bodyText: string }> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${AppConfig.baseUrl}${path}`);
      xhr.setRequestHeader('Accept', 'application/json');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.timeout = 30000;
      xhr.onload = () => resolve({ status: xhr.status, bodyText: xhr.responseText });
      xhr.onerror = () => reject(new ApiError('Network error: unable to reach SMKC server.', 0, 'NETWORK_OFFLINE'));
      xhr.ontimeout = () => reject(new ApiError('Upload timed out. Please retry.', 0, 'NETWORK_TIMEOUT'));
      xhr.send(form);
    });

  const { status, bodyText } = await sendXhr();
  if (status === 401 && retryOn401) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      return uploadMultipart<T>(path, form, false);
    }
  }

  let json: any = null;
  try {
    json = JSON.parse(bodyText);
  } catch {
    json = null;
  }

  if (status < 200 || status >= 300) {
    const errMsg = json?.error?.message || json?.message || `Server error (${status})`;
    const errCode = json?.error?.code;
    throw new ApiError(errMsg, status, errCode);
  }

  return (json?.data ?? json) as T;
}

export const apiClient = {
  async login(username: string, password: string): Promise<{
    accessToken: string;
    refreshToken: string;
    user: AuthUser;
  }> {
    const deviceId = await secureStorage.getOrCreateDeviceId();
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, deviceId }),
    });
  },

  async logout(refreshToken: string | null): Promise<void> {
    if (!refreshToken) return;
    await request('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }, false).catch(() => undefined);
  },

  async getMe(): Promise<AuthUser> {
    return request('/auth/me');
  },

  async getTodayAttendance(): Promise<TodayAttendanceResponse> {
    return request('/attendance/today');
  },

  async submitAttendancePhoto(params: {
    isCheckIn: boolean;
    photoUri: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    isMock?: boolean;
    deviceTimestamp?: string;
  }): Promise<AttendanceRecord> {
    const normalizedUri = params.photoUri.startsWith('file://')
      ? params.photoUri
      : `file://${params.photoUri}`;

    const form = new FormData();
    form.append('latitude', String(params.latitude));
    form.append('longitude', String(params.longitude));
    form.append('accuracy', String(params.accuracy));
    form.append('isMock', String(Boolean(params.isMock)));
    form.append('deviceTimestamp', params.deviceTimestamp || new Date().toISOString());
    form.append('photo', {
      uri: normalizedUri,
      name: params.isCheckIn ? 'checkin.jpg' : 'checkout.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);

    const endpoint = params.isCheckIn ? '/attendance/check-in' : '/attendance/check-out';
    return uploadMultipart<AttendanceRecord>(endpoint, form);
  },

  async syncLocationBatch(
    locations: Array<{
      latitude: number;
      longitude: number;
      accuracy: number;
      isMock?: boolean;
      timestamp: string;
    }>
  ): Promise<{ ingestedCount: number }> {
    return request('/tracking/locations/batch', {
      method: 'POST',
      body: JSON.stringify({ locations }),
    });
  },

  async getWardEmployees(): Promise<Record<string, unknown>[]> {
    return request('/employees');
  },

  async getLiveTracking(): Promise<Record<string, unknown>[]> {
    return request('/tracking/live');
  },

  async getWardGeoJson(): Promise<Record<string, unknown>> {
    return request('/wards/geojson');
  },

  async getEmployeeTrail(
    employeeId: string
  ): Promise<Array<{ latitude: number; longitude: number; accuracy: number; device_timestamp: string }>> {
    return request(`/tracking/${encodeURIComponent(employeeId)}/trail`);
  },

  async sendLocationBatch(
    locations: Array<{
      id?: string;
      latitude: number;
      longitude: number;
      accuracy: number;
      isMock?: boolean;
      timestamp: string;
    }>
  ): Promise<{ ingestedCount?: number }> {
    return request('/tracking/locations/batch', {
      method: 'POST',
      body: JSON.stringify({ locations }),
    });
  },

  async getMyTasks(): Promise<TaskWorkLog[]> {
    return request<TaskWorkLog[]>('/tasks/my');
  },

  async getWardTasks(filters?: { status?: string }): Promise<TaskWorkLog[]> {
    const query = filters?.status ? `?status=${encodeURIComponent(filters.status)}` : '';
    return request<TaskWorkLog[]>(`/tasks${query}`);
  },

  getTaskPhotoUrl(fileName: string): string {
    return `${AppConfig.baseUrl}/tasks/photos/${encodeURIComponent(fileName)}`;
  },

  async submitBeforeTaskPhoto(params: {
    photoUri: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    taskTitle: string;
    taskNotes?: string;
    deviceTimestamp?: string;
  }): Promise<TaskWorkLog> {
    const normalizedUri = params.photoUri.startsWith('file://')
      ? params.photoUri
      : `file://${params.photoUri}`;

    const form = new FormData();
    form.append('latitude', String(params.latitude));
    form.append('longitude', String(params.longitude));
    form.append('accuracy', String(params.accuracy));
    form.append('taskTitle', params.taskTitle);
    if (params.taskNotes) form.append('taskNotes', params.taskNotes);
    form.append('deviceTimestamp', params.deviceTimestamp || new Date().toISOString());
    form.append('photo', {
      uri: normalizedUri,
      name: 'before-work.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);

    return uploadMultipart<TaskWorkLog>('/tasks/before', form);
  },

  async submitAfterTaskPhoto(params: {
    taskId: string;
    photoUri: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    afterNotes?: string;
    deviceTimestamp?: string;
  }): Promise<TaskWorkLog> {
    const normalizedUri = params.photoUri.startsWith('file://')
      ? params.photoUri
      : `file://${params.photoUri}`;

    const form = new FormData();
    form.append('latitude', String(params.latitude));
    form.append('longitude', String(params.longitude));
    form.append('accuracy', String(params.accuracy));
    if (params.afterNotes) form.append('afterNotes', params.afterNotes);
    form.append('deviceTimestamp', params.deviceTimestamp || new Date().toISOString());
    form.append('photo', {
      uri: normalizedUri,
      name: 'after-work.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);

    return uploadMultipart<TaskWorkLog>(`/tasks/${encodeURIComponent(params.taskId)}/after`, form);
  },

  async getComplaints(filters?: { status?: string }): Promise<CitizenComplaint[]> {
    const query = filters?.status ? `?status=${encodeURIComponent(filters.status)}` : '';
    return request<CitizenComplaint[]>(`/complaints${query}`);
  },

  getComplaintPhotoUrl(fileName: string): string {
    return `${AppConfig.baseUrl}/complaints/photos/${encodeURIComponent(fileName)}`;
  },

  async updateComplaintStatus(
    id: string,
    payload: { status: ComplaintStatus; resolutionNotes?: string | null }
  ): Promise<CitizenComplaint> {
    return request<CitizenComplaint>(`/complaints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
