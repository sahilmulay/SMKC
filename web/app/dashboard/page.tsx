'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getGeofenceBadgeProps } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { useTheme } from '@/lib/themeContext';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  Users,
  UserCheck,
  UserX,
  Radio,
  ShieldCheck,
  ShieldAlert,
  Clock,
  ArrowRight,
  RefreshCw,
  MapPin,
  AlertTriangle,
  AlertCircle,
  X,
  FileSpreadsheet,
  MessageSquareWarning,
  CalendarOff,
  ScrollText,
} from 'lucide-react';

type CardKey =
  | 'TOTAL'
  | 'PRESENT'
  | 'ABSENT'
  | 'TRACKING'
  | 'INSIDE'
  | 'OUTSIDE'
  | 'EVENTS';

function getInitials(name?: string) {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function DashboardOverviewPage() {
  const { t } = useLanguage();
  const { autoRefreshSec } = useTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('DRAFT_POSITION_UNVERIFIED');
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [allLive, setAllLive] = useState<any[]>([]);
  const [allEvents, setAllEvents] = useState<any[]>([]);
  const [leaveSummary, setLeaveSummary] = useState<{
    isWeeklyOff: boolean;
    holiday: { title: string } | null;
    onLeaveEmployeeIds: string[];
  }>({ isWeeklyOff: false, holiday: null, onLeaveEmployeeIds: [] });
  const [activeCard, setActiveCard] = useState<CardKey | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [employees, live, events, geojsonRes, todayLeave] = await Promise.all([
        api.employees.list(),
        api.tracking.getLive(),
        api.geofence.getEvents(),
        api.wards.getGeoJson().catch(() => null),
        api.leaves.getTodaySummary().catch(() => null),
      ]);

      if (geojsonRes?.status) setBoundaryStatus(geojsonRes.status);
      if (todayLeave) setLeaveSummary(todayLeave);

      setAllEmployees(employees || []);
      setAllLive(live || []);
      setAllEvents(events || []);
    } catch (err: any) {
      setError(err.message || t('errNETWORK'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (autoRefreshSec <= 0) return;
    const interval = setInterval(fetchData, autoRefreshSec * 1000);
    return () => clearInterval(interval);
  }, [autoRefreshSec]);

  const presentIds = new Set(allLive.map((p) => p.employee_id));
  const onLeaveSet = new Set(leaveSummary.onLeaveEmployeeIds || []);
  const isNonWorkingDay = leaveSummary.isWeeklyOff || Boolean(leaveSummary.holiday);
  const absentEmployees = isNonWorkingDay
    ? []
    : allEmployees.filter((e) => !presentIds.has(e.id) && !onLeaveSet.has(e.id));
  const activeTrackingList = allLive.filter((p) => p.tracking_status === 'ACTIVE');
  const insideList = allLive.filter((p) => p.geofence_status === 'INSIDE_WARD');
  const outsideList = allLive.filter((p) => p.geofence_status === 'OUTSIDE_WARD');
  const attendanceRate =
    allEmployees.length > 0 ? Math.round((allLive.length / allEmployees.length) * 100) : 0;
  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const liveStaff = allLive.slice(0, 5);
  const recentEvents = allEvents.slice(0, 5);

  const primaryStats: { key: CardKey; title: string; value: number; icon: any; tone: string }[] = [
    { key: 'TOTAL', title: t('totalStaff'), value: allEmployees.length, icon: Users, tone: 'bg-[#eef3f8] text-[#0f2f4f]' },
    { key: 'PRESENT', title: t('presentToday'), value: allLive.length, icon: UserCheck, tone: 'bg-emerald-50 text-emerald-700' },
    { key: 'ABSENT', title: 'Absent Today', value: absentEmployees.length, icon: UserX, tone: 'bg-rose-50 text-rose-700' },
    { key: 'TRACKING', title: t('activelyTracking'), value: activeTrackingList.length, icon: Radio, tone: 'bg-sky-50 text-sky-700' },
  ];

  const secondaryStats: { key: CardKey; title: string; value: number; icon: any; color: string }[] = [
    { key: 'INSIDE', title: t('insideWard'), value: insideList.length, icon: ShieldCheck, color: 'text-emerald-700' },
    { key: 'OUTSIDE', title: t('outsideWard'), value: outsideList.length, icon: ShieldAlert, color: 'text-rose-700' },
    { key: 'EVENTS', title: t('totalEvents'), value: allEvents.length, icon: Clock, color: 'text-slate-700' },
  ];

  const quickLinks = [
    { href: '/tracking', label: 'Live Map', icon: MapPin },
    { href: '/complaints', label: 'Complaints', icon: MessageSquareWarning },
    { href: '/leaves', label: 'Leaves & Holidays', icon: CalendarOff },
    { href: '/reports', label: 'Reports', icon: FileSpreadsheet },
    { href: '/audit-logs', label: 'Audit Logs', icon: ScrollText },
  ];

  const badgeLabel = (status?: string) => {
    if (status === 'INSIDE_WARD') return { label: t('insideWard'), cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    if (status === 'OUTSIDE_WARD') return { label: t('outsideWard'), cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (status === 'UNCERTAIN') return { label: t('uncertainGps'), cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    return { label: t('pendingDraft'), cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  };

  const getModalContent = () => {
    switch (activeCard) {
      case 'TOTAL': return { title: `${t('totalStaff')} (${allEmployees.length})`, mode: 'employees' as const, items: allEmployees };
      case 'PRESENT': return { title: `${t('presentToday')} (${allLive.length})`, mode: 'live' as const, items: allLive };
      case 'ABSENT': return { title: `Absent Today (${absentEmployees.length})`, mode: 'employees' as const, items: absentEmployees };
      case 'TRACKING': return { title: `${t('activelyTracking')} (${activeTrackingList.length})`, mode: 'live' as const, items: activeTrackingList };
      case 'INSIDE': return { title: `${t('insideWard')} (${insideList.length})`, mode: 'live' as const, items: insideList };
      case 'OUTSIDE': return { title: `${t('outsideWard')} (${outsideList.length})`, mode: 'live' as const, items: outsideList };
      case 'EVENTS': return { title: `${t('totalEvents')} (${allEvents.length})`, mode: 'events' as const, items: allEvents };
      default: return null;
    }
  };

  const modal = getModalContent();

  return (
    <div className="min-h-screen bg-[#f6f7f9] p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Clean Modern Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/images/smkc-logo.jpg"
              alt="Sangli Miraj Kupwad Municipal Corporation"
              className="w-11 h-11 rounded-full object-contain bg-white border border-slate-200 p-0.5 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {t('dashboardTitle')}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Sangli Miraj Kupwad Municipal Corporation • {todayFormatted} • Auto-refresh: {autoRefreshSec > 0 ? `${autoRefreshSec}s` : 'Off'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-[#eef3f8] hover:border-[#93b4d4] hover:text-[#0f2f4f] transition shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('refresh')}</span>
            </button>
            <Link
              href="/tracking"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f2f4f] hover:bg-[#0a223a] text-white text-xs font-semibold transition shadow-sm"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{t('openLiveMap')}</span>
            </Link>
          </div>
        </header>

        {/* Compact Notice Bar */}
        {(boundaryStatus === 'DRAFT_POSITION_UNVERIFIED' || isNonWorkingDay) && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            {boundaryStatus === 'DRAFT_POSITION_UNVERIFIED' && (
              <span>
                <strong className="font-semibold">{t('draftBannerTitle')}:</strong> {t('draftBannerBody')}
              </span>
            )}
            {isNonWorkingDay && (
              <span className="font-semibold text-[#0f2f4f]">
                {leaveSummary.holiday
                  ? `Public Holiday: ${leaveSummary.holiday.title}`
                  : 'Sunday Weekly Off — staff excluded from Absent Today.'}
              </span>
            )}
          </div>
        )}

        <VoiceGuidanceCard contextKey="web_dashboard" />

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-800 text-xs font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchData}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 font-semibold"
            >
              {t('retry')}
            </button>
          </div>
        )}

        {/* Primary 4-Column KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {primaryStats.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => setActiveCard(card.key)}
                className="modern-card modern-card-interactive p-5 text-left flex flex-col gap-4 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">{card.title}</span>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {loading ? '—' : card.value}
                  </span>
                  <span className="text-[11px] font-medium text-[#0f2f4f]">View ›</span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Secondary Geofence & Attendance Rate Strip */}
        <section className="modern-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Today&apos;s Field Presence Rate</span>
              <span className="text-xs font-bold text-[#0f2f4f] tabular-nums">{attendanceRate}%</span>
            </div>
            <div className="w-full sm:w-64 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, attendanceRate)}%` }}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            {secondaryStats.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setActiveCard(card.key)}
                  className="px-5 py-4 flex items-center justify-between hover:bg-[#eef3f8]/80 transition text-left"
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${card.color}`} />
                    <span className="text-xs font-semibold text-slate-600">{card.title}</span>
                  </div>
                  <span className={`text-lg font-bold tabular-nums ${card.color}`}>
                    {loading ? '—' : card.value}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quick Links Pills */}
        <section className="flex flex-wrap gap-2">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 hover:bg-[#eef3f8] hover:border-[#93b4d4] hover:text-[#0f2f4f] transition shadow-sm"
              >
                <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0f2f4f] transition-colors" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </section>

        {/* Two-Column Activity Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="modern-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{t('activePersonnel')}</h2>
              <Link href="/tracking" className="text-xs font-semibold text-[#0f2f4f] hover:underline inline-flex items-center gap-1">
                <span>{t('viewAllMap')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {loading ? (
                <p className="text-xs text-slate-500 py-8 text-center">{t('loading')}</p>
              ) : liveStaff.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">{t('noActiveStaff')}</p>
              ) : (
                liveStaff.map((staff) => {
                  const badge = badgeLabel(staff.geofence_status);
                  const fallbackProps = getGeofenceBadgeProps(staff.geofence_status);
                  return (
                    <div key={staff.employee_id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#eef3f8] text-[#0f2f4f] text-xs font-bold flex items-center justify-center shrink-0">
                          {getInitials(staff.employee_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{staff.employee_name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {staff.employee_code} • Ward {staff.ward_number}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          title={fallbackProps.label}
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                          {staff.last_updated ? new Date(staff.last_updated).toLocaleTimeString() : '-'}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="modern-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{t('recentEvents')}</h2>
              <Link href="/geofence-events" className="text-xs font-semibold text-[#0f2f4f] hover:underline inline-flex items-center gap-1">
                <span>{t('reviewEvents')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {loading ? (
                <p className="text-xs text-slate-500 py-8 text-center">{t('loading')}</p>
              ) : recentEvents.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">{t('noEvents')}</p>
              ) : (
                recentEvents.map((evt) => (
                  <div key={evt.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            evt.event_type === 'EXITED_WARD'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {evt.event_type === 'EXITED_WARD' ? t('exited') : t('reEntered')}
                        </span>
                        <p className="text-sm font-semibold text-slate-900 truncate">{evt.employee_name}</p>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 truncate tabular-nums">
                        Ward {evt.ward_number} • {new Date(evt.event_timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        evt.resolved === 1 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {evt.resolved === 1 ? t('authorized') : t('actionRequired')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <footer className="pt-2 text-center text-[11px] text-slate-400">
          SMKC GeoPresence • Sangli Miraj Kupwad Municipal Corporation
        </footer>
      </div>

      {/* KPI Details Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
          onClick={() => setActiveCard(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">{modal.title}</h3>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              {modal.items.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No records to display.</p>
              ) : modal.mode === 'employees' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Ward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modal.items.map((emp: any) => (
                      <tr key={emp.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-slate-600">{emp.employee_code}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{emp.full_name}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${emp.is_supervisor === 1 ? 'bg-[#eef3f8] text-[#0f2f4f]' : 'bg-slate-100 text-slate-600'}`}>
                            {emp.is_supervisor === 1 ? 'Supervisor' : 'Employee'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{emp.department_name}</td>
                        <td className="py-2.5 px-3 text-slate-700">{emp.ward_number ? `Ward ${emp.ward_number}` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : modal.mode === 'live' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Ward</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modal.items.map((staff: any) => {
                      const badge = badgeLabel(staff.geofence_status);
                      return (
                        <tr key={staff.employee_id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono text-slate-600">{staff.employee_code}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{staff.employee_name}</td>
                          <td className="py-2.5 px-3 text-slate-600">{staff.department_name}</td>
                          <td className="py-2.5 px-3 text-slate-700">Ward {staff.ward_number}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="text-slate-500 font-semibold uppercase text-[10px] tracking-wider border-b border-slate-200">
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Staff</th>
                      <th className="py-2.5 px-3">Ward</th>
                      <th className="py-2.5 px-3">Event</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modal.items.map((evt: any) => (
                      <tr key={evt.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono">{new Date(evt.event_timestamp).toLocaleString()}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{evt.employee_name}</td>
                        <td className="py-2.5 px-3">Ward {evt.ward_number}</td>
                        <td className="py-2.5 px-3">{evt.event_type}</td>
                        <td className="py-2.5 px-3">{evt.resolved === 1 ? t('authorized') : t('actionRequired')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-100 flex justify-end bg-slate-50/70">
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-800"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
