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

interface NavItem {
  label: string;
  href: string;
  icon: any;
  supervisorHidden?: boolean;
  superAdminHidden?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, hasRole } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');

  const navGroups: NavGroup[] = [
    {
      heading: 'Monitor',
      items: [
        { label: t('navOverview'), href: '/dashboard', icon: LayoutDashboard },
        { label: t('navTracking'), href: '/tracking', icon: MapPin },
        { label: t('navBreaches'), href: '/geofence-events', icon: ShieldAlert },
      ],
    },
    {
      heading: 'Operations',
      items: [
        { label: t('navEmployees'), href: '/employees', icon: Users },
        { label: t('navComplaints'), href: '/complaints', icon: MessageSquareWarning },
        { label: 'Leaves & Holidays', href: '/leaves', icon: CalendarOff },
        { label: t('navReports'), href: '/reports', icon: FileSpreadsheet },
        { label: 'Work Photos', href: '/work-photos', icon: Camera, superAdminHidden: true },
      ],
    },
    {
      heading: 'System',
      items: [
        { label: t('navWards'), href: '/wards', icon: Layers, supervisorHidden: true },
        { label: t('navDepartments'), href: '/departments', icon: Building2, supervisorHidden: true },
        { label: 'Audit Logs', href: '/audit-logs', icon: ScrollText, supervisorHidden: true },
        { label: t('navSettings'), href: '/settings', icon: Settings },
      ],
    },
  ];

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (isRestrictedSupervisor && item.supervisorHidden) return false;
        if (isSuperAdmin && item.superAdminHidden) return false;
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  if (
    pathname === '/login' ||
    pathname === '/' ||
    pathname === '/feedback' ||
    pathname === '/availability'
  )
    return null;

  const initials = (user?.fullName || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white text-slate-900 border-r border-slate-200/90 w-64">
      <div className="civic-accent-line shrink-0" />

      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/smkc-logo.png"
            alt="SMKC Logo"
            className="w-9 h-9 object-contain rounded-full shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-bold text-sm text-slate-900 leading-tight tracking-tight">
              {t('brandTitle')}
            </h1>
            <p className="text-[10px] font-medium text-slate-500 leading-tight mt-0.5 line-clamp-2">
              {t('brandSubtitle')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Main navigation">
        {visibleGroups.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              {group.heading}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors ${
                      isActive
                        ? 'bg-[#eef3f8] text-[#0f2f4f] font-semibold'
                        : 'text-slate-600 font-medium hover:bg-[#eef3f8] hover:text-[#0f2f4f]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? 'text-[#0f2f4f]' : 'text-slate-400 group-hover:text-[#0f2f4f]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Recessed Language Switcher */}
      <div className="px-3 py-3 border-t border-slate-100">
        <div className="grid grid-cols-3 gap-0.5 p-1 bg-slate-100 rounded-lg">
          {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l, user?.id)}
              className={`py-1 rounded-md text-[11px] font-semibold transition ${
                lang === l
                  ? 'bg-white text-[#0f2f4f] shadow-sm'
                  : 'text-slate-500 hover:bg-white/70 hover:text-[#0f2f4f]'
              }`}
            >
              {LANGUAGE_LABELS[l]}
            </button>
          ))}
        </div>
      </div>

      {/* User Footer */}
      {user && (
        <div className="px-3.5 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#eef3f8] text-[#0f2f4f] border border-[#d6e2ee] flex items-center justify-center text-xs font-bold shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{user.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate">{user.roles[0] || 'Official'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title={t('signOut')}
            aria-label={t('signOut')}
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-white border-b border-slate-200/90 px-4 flex items-center justify-between text-slate-900">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-700"
          >
            <Menu className="w-5 h-5" />
          </button>
          <img
            src="/smkc-logo.png"
            alt="SMKC Logo"
            className="w-7 h-7 object-contain rounded-full"
          />
          <span className="font-bold text-sm tracking-tight">{t('brandTitle')}</span>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => logout()}
            aria-label={t('signOut')}
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 min-h-screen">{sidebarContent}</aside>
    </>
  );
}
