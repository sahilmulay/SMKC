const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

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
    return localStorage.getItem('smkc_access_token');
  }

  private getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('smkc_refresh_token');
  }

  private setTokens(accessToken: string, refreshToken: string): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem('smkc_access_token', accessToken);
    localStorage.setItem('smkc_refresh_token', refreshToken);
  }

  public clearTokens(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('smkc_access_token');
    localStorage.removeItem('smkc_refresh_token');
    localStorage.removeItem('smkc_user');
  }

  async request<T = any>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = `${API_BASE_URL}${endpoint}`;
    const token = this.getAccessToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response = await fetch(url, { ...options, headers });

    // Handle 401 token refresh
    if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
      const refreshToken = this.getRefreshToken();
      if (refreshToken) {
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
              window.location.href = '/login';
            }
          }
        } catch {
          this.clearTokens();
        }
      }
    }

    const json = await response.json();
    if (!response.ok) {
      throw new Error(json.error?.message || 'API request failed');
    }

    return json;
  }

  // --- Auth APIs ---
  auth = {
    login: async (credentials: { username: string; password: string }) => {
      const res = await this.request<{ accessToken: string; refreshToken: string; user: any }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(credentials),
        }
      );
      this.setTokens(res.data.accessToken, res.data.refreshToken);
      localStorage.setItem('smkc_user', JSON.stringify(res.data.user));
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
      const query = new URLSearchParams(filters as any).toString();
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
  };

  // --- Wards APIs ---
  wards = {
    list: async () => {
      const res = await this.request('/wards');
      return res.data;
    },
    get: async (id: string) => {
      const res = await this.request(`/wards/${id}`);
      return res.data;
    },
    create: async (data: any) => {
      const res = await this.request('/wards', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return res.data;
    },
    updateBoundary: async (id: string, boundaryPoints: Array<{ lat: number; lng: number }>) => {
      const res = await this.request(`/wards/${id}/boundary`, {
        method: 'PUT',
        body: JSON.stringify({ boundaryPoints }),
      });
      return res.data;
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
      const query = new URLSearchParams(filters as any).toString();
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
      const query = new URLSearchParams(filters as any).toString();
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

  // --- Reports Download Helpers ---
  reports = {
    getPdfDownloadUrl: (filters?: Record<string, string>) => {
      const query = new URLSearchParams(filters || {}).toString();
      const token = this.getAccessToken();
      return `${API_BASE_URL}/reports/attendance/pdf?${query}&token=${token}`;
    },
    getExcelDownloadUrl: (filters?: Record<string, string>) => {
      const query = new URLSearchParams(filters || {}).toString();
      const token = this.getAccessToken();
      return `${API_BASE_URL}/reports/attendance/excel?${query}&token=${token}`;
    },
    getViolationsPdfUrl: (filters?: Record<string, string>) => {
      const query = new URLSearchParams(filters || {}).toString();
      const token = this.getAccessToken();
      return `${API_BASE_URL}/reports/violations/pdf?${query}&token=${token}`;
    },
  };
}

export const api = new ApiClient();
