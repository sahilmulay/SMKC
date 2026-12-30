function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5001/api/v1';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (
      host &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      (configured.includes('127.0.0.1') || configured.includes('localhost'))
    ) {
      return `http://${host}:5001/api/v1`;
    }
  }
  return configured;
}

const API_BASE_URL = resolveApiBaseUrl();

function cleanParams(obj?: Record<string, any>): Record<string, string> {
  if (!obj) return {};
  const cleaned: Record<string, string> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined && val !== null && val !== 'undefined' && val !== 'null' && val !== '') {
      cleaned[key] = String(val);
    }
  }
  return cleaned;
}

export function getGeofenceBadgeProps(status?: string): { label: string; className: string } {
  switch (status) {
    case 'INSIDE_WARD':
      return { label: 'Inside Ward', className: 'bg-emerald-100 text-emerald-800' };
    case 'OUTSIDE_WARD':
      return { label: 'Outside Ward', className: 'bg-rose-100 text-rose-800' };
    case 'UNCERTAIN':
      return { label: 'Uncertain GPS', className: 'bg-amber-100 text-amber-800' };
    case 'BOUNDARY_PENDING_VERIFICATION':
    default:
      return { label: 'Pending Verification (Draft)', className: 'bg-amber-100 text-amber-900' };
  }
}

export interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    timestamp: string;
    total?: number;
    activeCount?: number;
  };
}

class ApiClient {
  private getAccessToken(): string | null {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('smkc_access_token');
  }

  private getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('smkc_refresh_token');
  }

  private setTokens(accessToken: string, refreshToken: string): void {
    if (typeof window === 'undefined') return;
    sessionStorage.setItem('smkc_access_token', accessToken);
    sessionStorage.setItem('smkc_refresh_token', refreshToken);
    localStorage.removeItem('smkc_access_token');
    localStorage.removeItem('smkc_refresh_token');
  }

  public clearTokens(): void {
    if (typeof window === 'undefined') return;
    sessionStorage.removeItem('smkc_access_token');
    sessionStorage.removeItem('smkc_refresh_token');
    sessionStorage.removeItem('smkc_user');
    localStorage.removeItem('smkc_access_token');
    localStorage.removeItem('smkc_refresh_token');
    localStorage.removeItem('smkc_user');
  }

  private async fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
    const token = this.getAccessToken();
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response = await fetch(url, { ...options, headers });

    // Handle 401 token refresh
    if (response.status === 401 && !url.includes('/auth/login') && !url.includes('/auth/refresh')) {
      const errBody = await response.clone().json().catch(() => null);
      const isRevokedByAdmin = errBody?.error?.code === 'SESSION_REVOKED';
      const logoutNotice =
        errBody?.error?.message ||
        'You have been logged out by the Super Admin. Please sign in again.';

      const refreshToken = this.getRefreshToken();
      if (refreshToken && !isRevokedByAdmin) {
        try {
          const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            this.setTokens(refreshData.data.accessToken, refreshData.data.refreshToken);
            headers['Authorization'] = `Bearer ${refreshData.data.accessToken}`;
            response = await fetch(url, { ...options, headers });
          } else {
            this.clearTokens();
            if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
              sessionStorage.setItem('smkc_logout_notice', logoutNotice);
              window.location.href = '/login';
            }
          }
        } catch {
          this.clearTokens();
        }
      } else {
        this.clearTokens();
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
          if (isRevokedByAdmin) {
            sessionStorage.setItem('smkc_logout_notice', logoutNotice);
          }
          window.location.href = '/login';
        }
      }
    }

    return response;
  }

  async request<T = any>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = `${API_BASE_URL}${endpoint}`;
    const response = await this.fetchWithAuth(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      },
    });

    const json = await response.json();
    if (!response.ok) {
      const err: any = new Error(json.error?.message || `API request failed (${response.status})`);
      err.status = response.status;
      err.code = json.error?.code;
      throw err;
    }

    return json;
  }

  private async downloadAuthenticatedFile(endpoint: string, fallbackFileName: string): Promise<void> {
    const response = await this.fetchWithAuth(`${API_BASE_URL}${endpoint}`, { method: 'GET' });
    if (!response.ok) {
      let msg = `Download failed (${response.status})`;
      try {
        const json = await response.json();
        if (json.error?.message) msg = json.error.message;
      } catch {}
      throw new Error(msg);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  }

  // --- Auth APIs ---
  auth = {
    login: async (credentials: { username: string; password: string }) => {
      let deviceId: string | undefined;
      if (typeof window !== 'undefined') {
        deviceId = localStorage.getItem('smkc_web_device_id') || undefined;
        if (!deviceId) {
          deviceId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? `web-${crypto.randomUUID()}`
              : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          localStorage.setItem('smkc_web_device_id', deviceId);
        }
      }
      const res = await this.request<{ accessToken: string; refreshToken: string; user: any }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ ...credentials, deviceId }),
        }
      );
      this.setTokens(res.data.accessToken, res.data.refreshToken);
      sessionStorage.setItem('smkc_user', JSON.stringify(res.data.user));
      localStorage.removeItem('smkc_user');
      return res.data;
    },
    logout: async () => {
      const refreshToken = this.getRefreshToken();
      if (refreshToken) {
        try {
          await this.request('/auth/logout', {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          });
        } catch {}
      }
      this.clearTokens();
    },
    getMe: async () => {
      const res = await this.request('/auth/me');
      return res.data;
    },
  };

  // --- Employees APIs ---
  employees = {
    list: async (filters?: { departmentId?: string; wardId?: string; status?: string }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/employees${query ? `?${query}` : ''}`);
      return res.data;
    },
    get: async (id: string) => {
      const res = await this.request(`/employees/${id}`);
      return res.data;
    },
    create: async (data: any) => {
      const res = await this.request('/employees', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return res.data;
    },
    update: async (id: string, data: any) => {
      const res = await this.request(`/employees/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      return res.data;
    },
    transferWard: async (id: string, wardId: string, notes?: string) => {
      const res = await this.request(`/employees/${id}/assignment`, {
        method: 'POST',
        body: JSON.stringify({ wardId, notes }),
      });
      return res.data;
    },
    getHistory: async (id: string) => {
      const res = await this.request(`/employees/${id}/assignments`);
      return res.data;
    },
    forceLogout: async (id: string) => {
      const res = await this.request(`/employees/${id}/force-logout`, {
        method: 'POST',
      });
      return res.data;
    },
    forceLogoutAll: async () => {
      const res = await this.request('/employees/force-logout-all', {
        method: 'POST',
      });
      return res.data as { revokedCount: number };
    },
  };

  // --- Wards & Immutable Boundary Dataset APIs ---
  wards = {
    list: async () => {
      const res = await this.request('/wards');
      return res.data;
    },
    listDatasets: async () => {
      const res = await this.request('/wards/datasets');
      return res.data;
    },
    get: async (id: string) => {
      const res = await this.request(`/wards/${id}`);
      return res.data;
    },
    getGeoJson: async (): Promise<{ geojson: any; status: string; accuracy: string }> => {
      const res = await this.fetchWithAuth(`${API_BASE_URL}/wards/geojson`, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch boundary GeoJSON (${res.status})`);
      }
      const status = res.headers.get('X-Boundary-Status') || 'DRAFT_POSITION_UNVERIFIED';
      const accuracy = res.headers.get('X-Positional-Accuracy') || '1000m';
      const geojson = await res.json();
      return { geojson, status, accuracy };
    },
  };

  // --- Departments APIs ---
  departments = {
    list: async () => {
      const res = await this.request('/departments');
      return res.data;
    },
    create: async (data: any) => {
      const res = await this.request('/departments', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return res.data;
    },
  };

  // --- Tracking & Live APIs ---
  tracking = {
    getLive: async (filters?: { wardId?: string; departmentId?: string }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/tracking/live${query ? `?${query}` : ''}`);
      return res.data;
    },
    getTrail: async (employeeId: string, date?: string) => {
      const query = date ? `?date=${date}` : '';
      const res = await this.request(`/tracking/${employeeId}/trail${query}`);
      return res.data;
    },
  };

  // --- Geofence Events APIs ---
  geofence = {
    getEvents: async (filters?: { wardId?: string; employeeId?: string; resolved?: number }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/geofence/events${query ? `?${query}` : ''}`);
      return res.data;
    },
    reviewEvent: async (id: string, notes: string) => {
      const res = await this.request(`/geofence/events/${id}/review`, {
        method: 'PUT',
        body: JSON.stringify({ notes }),
      });
      return res.data;
    },
  };

  // --- Reports Download Helpers (Authenticated Blob downloads, no JWT in query string) ---
  reports = {
    downloadAttendancePdf: async (filters?: Record<string, string>) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      await this.downloadAuthenticatedFile(
        `/reports/attendance/pdf${query ? `?${query}` : ''}`,
        'SMKC_Attendance_Report.pdf'
      );
    },
    downloadAttendanceExcel: async (filters?: Record<string, string>) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      await this.downloadAuthenticatedFile(
        `/reports/attendance/excel${query ? `?${query}` : ''}`,
        'SMKC_Attendance_Report.xlsx'
      );
    },
    downloadViolationsPdf: async (filters?: Record<string, string>) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      await this.downloadAuthenticatedFile(
        `/reports/violations/pdf${query ? `?${query}` : ''}`,
        'SMKC_Geofence_Violations.pdf'
      );
    },
  };

  // --- Attendance History & Selfie Photos ---
  attendance = {
    getHistory: async (filters?: {
      employeeId?: string;
      wardId?: string;
      departmentId?: string;
      startDate?: string;
      endDate?: string;
    }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/attendance/history${query ? `?${query}` : ''}`);
      return res.data;
    },
    photoUrl: (fileName: string) => `${API_BASE_URL}/attendance/photos/${encodeURIComponent(fileName)}`,
  };

  // --- Before & After Task Work Photos ---
  tasks = {
    list: async (filters?: { wardId?: string; employeeId?: string; status?: string; date?: string }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/tasks${query ? `?${query}` : ''}`);
      return res.data;
    },
    photoUrl: (fileName: string) => `${API_BASE_URL}/tasks/photos/${encodeURIComponent(fileName)}`,
  };

  // --- Citizen Reviews & Complaints ---
  complaints = {
    list: async (filters?: { wardId?: string; status?: string }) => {
      const query = new URLSearchParams(cleanParams(filters)).toString();
      const res = await this.request(`/complaints${query ? `?${query}` : ''}`);
      return res.data;
    },
    listWardsPublic: async () => {
      const res = await fetch(`${API_BASE_URL}/complaints/wards`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to load wards');
      return json.data;
    },
    detectWardPublic: async (lat: number, lng: number) => {
      const res = await fetch(`${API_BASE_URL}/complaints/detect-ward?lat=${lat}&lng=${lng}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to detect ward');
      return json.data as { detected: boolean; ward: { id: string; ward_number: number; name: string } | null };
    },
    trackTicketPublic: async (ticketCode: string) => {
      const res = await fetch(`${API_BASE_URL}/complaints/track/${encodeURIComponent(ticketCode)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Ticket not found');
      return json.data;
    },
    photoUrl: (fileName: string) => `${API_BASE_URL}/complaints/photos/${encodeURIComponent(fileName)}`,
    create: async (data: {
      citizenName: string;
      citizenPhone?: string;
      wardId?: string;
      category: string;
      rating?: number | null;
      description: string;
      photoFile?: File | null;
      latitude?: number | null;
      longitude?: number | null;
    }) => {
      let res: Response;
      if (data.photoFile) {
        const form = new FormData();
        form.append('citizenName', data.citizenName);
        if (data.citizenPhone) form.append('citizenPhone', data.citizenPhone);
        if (data.wardId) form.append('wardId', data.wardId);
        form.append('category', data.category);
        if (data.rating != null) form.append('rating', String(data.rating));
        form.append('description', data.description);
        if (data.latitude != null) form.append('latitude', String(data.latitude));
        if (data.longitude != null) form.append('longitude', String(data.longitude));
        form.append('photo', data.photoFile);
        res = await fetch(`${API_BASE_URL}/complaints`, { method: 'POST', body: form });
      } else {
        res = await fetch(`${API_BASE_URL}/complaints`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to submit complaint');
      return json.data;
    },
    updateStatus: async (id: string, data: { status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'; resolutionNotes?: string }) => {
      const res = await this.request(`/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      return res.data;
    },
  };

  // --- Leaves & Holidays ---
  leaves = {
    getTodaySummary: async (date?: string) => {
      const q = date ? `?date=${encodeURIComponent(date)}` : '';
      const res = await this.request(`/leaves/today-summary${q}`);
      return res.data as {
        date: string;
        isWeeklyOff: boolean;
        holiday: { id: string; holiday_date: string; title: string } | null;
        onLeaveEmployeeIds: string[];
      };
    },
    list: async (date?: string) => {
      const q = date ? `?date=${encodeURIComponent(date)}` : '';
      const res = await this.request(`/leaves${q}`);
      return res.data;
    },
    create: async (data: {
      employeeId: string;
      leaveDate: string;
      leaveType: string;
      reason?: string;
      status?: 'PENDING' | 'APPROVED' | 'REJECTED';
    }) => {
      const res = await this.request('/leaves', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return res.data;
    },
    updateStatus: async (id: string, status: 'PENDING' | 'APPROVED' | 'REJECTED') => {
      const res = await this.request(`/leaves/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return res.data;
    },
    listHolidays: async () => {
      const res = await this.request('/leaves/holidays');
      return res.data;
    },
    addHoliday: async (data: { holidayDate: string; title: string }) => {
      const res = await this.request('/leaves/holidays', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return res.data;
    },
    deleteHoliday: async (id: string) => {
      const res = await this.request(`/leaves/holidays/${id}`, { method: 'DELETE' });
      return res.data;
    },
  };

  // --- Audit Logs ---
  auditLogs = {
    list: async (params?: { limit?: number; action?: string }) => {
      const query = new URLSearchParams(cleanParams(params)).toString();
      const res = await this.request(`/audit-logs${query ? `?${query}` : ''}`);
      return res.data;
    },
  };

  // --- Controlled Public Service Availability ---
  public = {
    getServiceAvailability: async (departmentId?: string) => {
      const query = new URLSearchParams(cleanParams({ departmentId })).toString();
      const res = await fetch(
        `${API_BASE_URL}/public/service-availability${query ? `?${query}` : ''}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Unable to load public service availability');
      }
      return json.data;
    },
  };
}

export const api = new ApiClient();
