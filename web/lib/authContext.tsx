'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { useLanguage } from './i18n';

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: { username: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const { loadUserLang } = useLanguage();

  useEffect(() => {
    const restore = async () => {
      const token = typeof window !== 'undefined' ? sessionStorage.getItem('smkc_access_token') : null;
      const savedUser = typeof window !== 'undefined' ? sessionStorage.getItem('smkc_user') : null;
      if (!token) {
        api.clearTokens();
        setLoading(false);
        return;
      }

      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          loadUserLang(parsed?.id);
        } catch {}
      }

      try {
        const me = await api.auth.getMe();
        sessionStorage.setItem('smkc_user', JSON.stringify(me));
        setUser(me);
        loadUserLang(me?.id);
      } catch {
        if (!sessionStorage.getItem('smkc_access_token')) {
          setUser(null);
        }
      } finally {
        setLoading(false);
      }
    };
    restore();
  }, []);

  const login = async (credentials: { username: string; password: string }) => {
    const res = await api.auth.login(credentials);
    setUser(res.user);
    loadUserLang(res.user?.id);
  };

  const logout = async () => {
    await api.auth.logout();
    setUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  };

  const hasRole = (...roles: string[]) => {
    if (!user) return false;
    return user.roles.some((r) => roles.includes(r));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
