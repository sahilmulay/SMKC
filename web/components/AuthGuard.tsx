'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/authContext';
import { AppLang, LANGUAGE_LABELS, useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from './VoiceGuidanceCard';
import { ShieldAlert, LogOut } from 'lucide-react';

const ALLOWED_DASHBOARD_ROLES = ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER', 'SUPERVISOR'];

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, hasRole } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();

  const isPublicRoute =
    pathname === '/login' ||
    pathname === '/' ||
    pathname === '/feedback' ||
    pathname === '/availability';
  const isSuperAdmin = hasRole('SUPER_ADMIN', 'ADMIN');
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');
  const isRoleBlockedRoute =
    (isRestrictedSupervisor &&
      (pathname.startsWith('/wards') || pathname.startsWith('/departments'))) ||
    (isSuperAdmin &&
      (pathname.startsWith('/work-photos') || pathname.startsWith('/geofence-events')));

  useEffect(() => {
    if (!loading && !isPublicRoute && !user) {
      router.replace('/login');
    } else if (!loading && user && isRoleBlockedRoute) {
      router.replace('/dashboard');
    }
  }, [loading, isPublicRoute, user, isRoleBlockedRoute, router]);

  if (isPublicRoute) {
    if (isRoleBlockedRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-700 text-sm font-medium">
        Redirecting to dashboard...
      </div>
    );
  }

  return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-700 text-sm font-medium">
        {t('verifyingSession')}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-700 text-sm font-medium">
        {t('redirectingLogin')}
      </div>
    );
  }

  if (!hasRole(...ALLOWED_DASHBOARD_ROLES)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white p-6">
        <div className="max-w-lg w-full bg-white rounded-lg border border-slate-300 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-amber-800">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900">{t('unauthorizedTitle')}</h2>
            </div>
            <div className="flex gap-1">
              {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l, user.id)}
                  className={`px-2 py-1 rounded text-xs font-semibold border ${
                    lang === l
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {LANGUAGE_LABELS[l]}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-slate-800">{t('unauthorizedBody')}</p>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 space-y-1">
            <p><strong>{user.fullName}</strong> ({user.username})</p>
            <p>{user.roles.join(', ')}</p>
          </div>

          <VoiceGuidanceCard contextKey="unauthorized" />

          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('signOut')}</span>
          </button>
        </div>
      </div>
    );
  }

  if (isRoleBlockedRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-slate-700 text-sm font-medium">
        Redirecting to dashboard...
      </div>
    );
  }

  return <>{children}</>;
}
