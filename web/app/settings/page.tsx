'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/authContext';
import { AppLang, LANGUAGE_LABELS, useLanguage } from '@/lib/i18n';
import { useTheme } from '@/lib/themeContext';
import {
  Settings,
  Globe,
  Sun,
  Moon,
  User,
  Bell,
  ShieldCheck,
  Clock,
  LogOut,
  CheckCircle2,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';

export default function SettingsPage() {
  const { user, logout, hasRole } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const {
    theme,
    setTheme,
    compactView,
    setCompactView,
    autoRefreshSec,
    setAutoRefreshSec,
    notificationsEnabled,
    setNotificationsEnabled,
    voiceGuidanceEnabled,
    setVoiceGuidanceEnabled,
  } = useTheme();

  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const isSuperAdmin = hasRole('SUPER_ADMIN', 'ADMIN');
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');

  const flashSaved = (msg: string) => {
    setSavedMsg(msg);
    setTimeout(() => setSavedMsg(null), 2200);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto bg-white">
      <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-6 h-6 text-blue-700" />
            <span>
              {hasRole('SUPER_ADMIN')
                ? 'Super Admin Settings'
                : isSuperAdmin
                ? 'Admin Settings'
                : isRestrictedSupervisor
                ? 'Supervisor Settings'
                : t('settingsTitle')}
            </span>
          </h1>
          <p className="text-xs text-slate-600">
            Manage language, appearance theme, account details, and display preferences
          </p>
        </div>

        {savedMsg && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{savedMsg}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Language Selection */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
            <Globe className="w-5 h-5 text-blue-700" />
            <h3 className="text-sm">{t('languageLabel')}</h3>
          </div>
          <p className="text-xs text-slate-600">
            Choose the display language for menus, labels, and tables.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(['en', 'mr', 'kn'] as AppLang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  setLang(l, user?.id);
                  flashSaved(`Language set to ${LANGUAGE_LABELS[l]}`);
                }}
                className={`py-2.5 px-2 rounded-lg text-xs font-bold border transition ${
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

        {/* Appearance / Theme */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
            {theme === 'dark' ? (
              <Moon className="w-5 h-5 text-blue-400" />
            ) : (
              <Sun className="w-5 h-5 text-amber-500" />
            )}
            <h3 className="text-sm">Appearance &amp; Theme</h3>
          </div>
          <p className="text-xs text-slate-600">
            Switch between Light and Dark theme for the portal.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setTheme('light');
                flashSaved('Light theme enabled');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold border transition ${
                theme === 'light'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>Light Theme</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTheme('dark');
                flashSaved('Dark theme enabled');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold border transition ${
                theme === 'dark'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>Dark Theme</span>
            </button>
          </div>
        </div>

        {/* Display & Workflow Preferences */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
            <SlidersHorizontal className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm">Display &amp; Refresh Preferences</h3>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-800">Auto-Refresh Interval</p>
                <p className="text-slate-500">How often dashboard data refreshes</p>
              </div>
              <select
                value={autoRefreshSec}
                onChange={(e) => {
                  setAutoRefreshSec(Number(e.target.value));
                  flashSaved('Refresh interval saved');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value={15}>15 sec</option>
                <option value={30}>30 sec</option>
                <option value={60}>60 sec</option>
                <option value={0}>Manual only</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div>
                <p className="font-bold text-slate-800">Compact Table View</p>
                <p className="text-slate-500">Show more rows per screen</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompactView(!compactView);
                  flashSaved(!compactView ? 'Compact view enabled' : 'Standard view enabled');
                }}
                className={`px-3 py-1.5 rounded-full font-bold transition ${
                  compactView
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {compactView ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-slate-500" />
                <div>
                  <p className="font-bold text-slate-800">Complaint &amp; Alert Badges</p>
                  <p className="text-slate-500">Highlight open alerts and reviews</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotificationsEnabled(!notificationsEnabled);
                  flashSaved(!notificationsEnabled ? 'Alerts enabled' : 'Alerts muted');
                }}
                className={`px-3 py-1.5 rounded-full font-bold transition ${
                  notificationsEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {notificationsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-blue-600" />
                <div>
                  <p className="font-bold text-slate-800">Voice Assistance</p>
                  <p className="text-slate-500">Enable or disable spoken voice guidance across the website</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !voiceGuidanceEnabled;
                  setVoiceGuidanceEnabled(next);
                  flashSaved(next ? 'Voice assistance enabled' : 'Voice assistance disabled');
                }}
                className={`px-3 py-1.5 rounded-full font-bold transition cursor-pointer ${
                  voiceGuidanceEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {voiceGuidanceEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* Account Profile Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
            <User className="w-5 h-5 text-blue-700" />
            <h3 className="text-sm">Account Information</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Full Name</span>
              <span className="font-bold text-slate-900">{user?.fullName || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Username</span>
              <span className="font-mono font-bold text-slate-900">{user?.username || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Email</span>
              <span className="font-semibold text-slate-800">{user?.email || '-'}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">Assigned Role</span>
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[11px]">
                {user?.roles?.join(', ') || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Role-specific Card */}
        {isRestrictedSupervisor ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4 md:col-span-2">
            <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
              <Clock className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm">Supervisor Shift &amp; Ward Scope</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-slate-900">15-Minute Grace Period</p>
                <p className="text-slate-600">
                  Employees checking in within 15 minutes after shift start are counted On Time.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-slate-900">Ward-Only Access</p>
                <p className="text-slate-600">
                  Employees, attendance selfies, official reports, and citizen complaints are strictly scoped to your assigned ward.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <p className="font-bold text-slate-900">Quick Actions</p>
                <div className="flex flex-wrap gap-2">
                  <Link href="/employees" className="text-blue-700 font-bold hover:underline">
                    View Selfies →
                  </Link>
                  <Link href="/complaints" className="text-blue-700 font-bold hover:underline">
                    Ward Complaints →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4 md:col-span-2">
            <div className="flex items-center gap-2 text-slate-900 font-bold border-b border-slate-200 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm">Session &amp; Security</h3>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-bold text-slate-900">Tab-Isolated Session Active</p>
                <p className="text-slate-600">
                  Opening copied portal links in a new browser tab requires signing in again. Attendance grace period: <strong>15 minutes</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
