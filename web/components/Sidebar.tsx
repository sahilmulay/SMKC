'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  MapPin,
  Users,
  ShieldAlert,
  Building2,
  FileSpreadsheet,
  Settings,
  LogOut,
  Layers,
  Menu,
  X,
  Camera,
  MessageSquareWarning,
  CalendarOff,
  ScrollText,
} from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { AppLang, LANGUAGE_LABELS, useLanguage } from '@/lib/i18n';

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, hasRole } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');

  const allNavItems = [
    { label: t('navOverview'), href: '/dashboard', icon: LayoutDashboard, supervisorHidden: false, superAdminHidden: false },
    { label: t('navTracking'), href: '/tracking', icon: MapPin, supervisorHidden: false, superAdminHidden: false },
    { label: 'Work Photos', href: '/work-photos', icon: Camera, supervisorHidden: false, superAdminHidden: true },
    { label: t('navEmployees'), href: '/employees', icon: Users, supervisorHidden: false, superAdminHidden: false },
    { label: t('navWards'), href: '/wards', icon: Layers, supervisorHidden: true, superAdminHidden: false },
    { label: t('navBreaches'), href: '/geofence-events', icon: ShieldAlert, supervisorHidden: false, superAdminHidden: false },
    { label: t('navReports'), href: '/reports', icon: FileSpreadsheet, supervisorHidden: false, superAdminHidden: false },
    { label: t('navComplaints'), href: '/complaints', icon: MessageSquareWarning, supervisorHidden: false, superAdminHidden: false },
    { label: 'Leaves & Holidays', href: '/leaves', icon: CalendarOff, supervisorHidden: false, superAdminHidden: false },
    { label: 'Audit Logs', href: '/audit-logs', icon: ScrollText, supervisorHidden: true, superAdminHidden: false },
    { label: t('navDepartments'), href: '/departments', icon: Building2, supervisorHidden: true, superAdminHidden: false },
    { label: t('navSettings'), href: '/settings', icon: Settings, supervisorHidden: false, superAdminHidden: false },
  ];

  const navItems = allNavItems.filter((item) => {
    if (isRestrictedSupervisor && item.supervisorHidden) return false;
    if (isSuperAdmin && item.superAdminHidden) return false;
    return true;
  });

  if (pathname === '/login' || pathname === '/' || pathname === '/feedback') return null;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white text-slate-900 border-r border-slate-200 w-64">
      {/* Simple Municipal Brand Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center font-bold text-white text-sm">
            GP
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm text-slate-900 truncate">{t('brandTitle')}</h1>
            <p className="text-[11px] text-slate-600 truncate">{t('brandSubtitle')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded text-slate-600 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Language Switcher */}
      <div className="px-3 py-2.5 border-t border-slate-200 space-y-1.5">
        <p className="text-[11px] font-bold text-slate-600 uppercase">{t('languageLabel')}</p>
        <div className="grid grid-cols-3 gap-1">
          {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l, user?.id)}
              className={`py-1.5 px-1 rounded text-xs font-semibold border transition ${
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

      {/* User Footer */}
      {user && (
        <div className="p-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">{user.fullName}</p>
            <p className="text-[11px] text-slate-600 truncate">{user.roles[0] || 'Official'}</p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title={t('signOut')}
            aria-label={t('signOut')}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-md border border-red-700 bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('signOut')}</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Tablet / Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between text-slate-900">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm">{t('brandTitle')}</span>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label={t('languageLabel')}
            value={lang}
            onChange={(e) => setLang(e.target.value as AppLang, user?.id)}
            className="border border-slate-300 rounded px-2 py-1 text-xs font-semibold bg-white text-slate-900"
          >
            {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_LABELS[l]}
              </option>
            ))}
          </select>
          {user && (
            <button
              type="button"
              onClick={() => logout()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-700 bg-red-600 hover:bg-red-700 text-xs font-bold text-white transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('signOut')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tablet / Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Desktop / Laptop Static Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 min-h-screen">{sidebarContent}</aside>
    </>
  );
}
