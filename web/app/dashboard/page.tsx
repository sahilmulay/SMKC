'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getGeofenceBadgeProps } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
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
} from 'lucide-react';

type CardKey =
  | 'TOTAL'
  | 'PRESENT'
  | 'ABSENT'
  | 'TRACKING'
  | 'INSIDE'
  | 'OUTSIDE'
  | 'EVENTS';

export default function DashboardOverviewPage() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('DRAFT_POSITION_UNVERIFIED');
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [allLive, setAllLive] = useState<any[]>([]);
  const [allEvents, setAllEvents] = useState<any[]>([]);
  const [activeCard, setActiveCard] = useState<CardKey | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [employees, live, events, geojsonRes] = await Promise.all([
        api.employees.list(),
        api.tracking.getLive(),
        api.geofence.getEvents(),
        api.wards.getGeoJson().catch(() => null),
      ]);

      if (geojsonRes?.status) {
        setBoundaryStatus(geojsonRes.status);
      }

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
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const presentIds = new Set(allLive.map((p) => p.employee_id));
  const absentEmployees = allEmployees.filter((e) => !presentIds.has(e.id));
  const activeTrackingList = allLive.filter((p) => p.tracking_status === 'ACTIVE');
  const stationaryStaff = allLive.filter((p) => p.stationary_flag);
  const insideList = allLive.filter((p) => p.geofence_status === 'INSIDE_WARD');
  const outsideList = allLive.filter((p) => p.geofence_status === 'OUTSIDE_WARD');

  const liveStaff = allLive.slice(0, 5);
  const recentEvents = allEvents.slice(0, 5);

  const statCards: { key: CardKey; title: string; value: number; icon: any; accent?: string }[] = [
    { key: 'TOTAL', title: t('totalStaff'), value: allEmployees.length, icon: Users },
    { key: 'PRESENT', title: t('presentToday'), value: allLive.length, icon: UserCheck, accent: 'text-emerald-700' },
    { key: 'ABSENT', title: 'Absent Today', value: absentEmployees.length, icon: UserX, accent: 'text-rose-700' },
    { key: 'TRACKING', title: t('activelyTracking'), value: activeTrackingList.length, icon: Radio },
    { key: 'INSIDE', title: t('insideWard'), value: insideList.length, icon: ShieldCheck, accent: 'text-emerald-700' },
    { key: 'OUTSIDE', title: t('outsideWard'), value: outsideList.length, icon: ShieldAlert, accent: 'text-rose-700' },
    { key: 'EVENTS', title: t('totalEvents'), value: allEvents.length, icon: Clock },
  ];

  const badgeLabel = (status?: string) => {
    if (status === 'INSIDE_WARD') return { label: t('insideWard'), cls: 'bg-green-100 text-green-900 border-green-300' };
    if (status === 'OUTSIDE_WARD') return { label: t('outsideWard'), cls: 'bg-red-100 text-red-900 border-red-300' };
    if (status === 'UNCERTAIN') return { label: t('uncertainGps'), cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    return { label: t('pendingDraft'), cls: 'bg-amber-100 text-amber-900 border-amber-300' };
  };

  const getModalContent = () => {
    switch (activeCard) {
      case 'TOTAL':
        return { title: `${t('totalStaff')} (${allEmployees.length})`, mode: 'employees' as const, items: allEmployees };
      case 'PRESENT':
        return { title: `${t('presentToday')} (${allLive.length})`, mode: 'live' as const, items: allLive };
      case 'ABSENT':
        return { title: `Absent Today (${absentEmployees.length})`, mode: 'employees' as const, items: absentEmployees };
      case 'TRACKING':
        return { title: `${t('activelyTracking')} (${activeTrackingList.length})`, mode: 'live' as const, items: activeTrackingList };
      case 'INSIDE':
        return { title: `${t('insideWard')} (${insideList.length})`, mode: 'live' as const, items: insideList };
      case 'OUTSIDE':
        return { title: `${t('outsideWard')} (${outsideList.length})`, mode: 'live' as const, items: outsideList };
      case 'EVENTS':
        return { title: `${t('totalEvents')} (${allEvents.length})`, mode: 'events' as const, items: allEvents };
      default:
        return null;
    }
  };

  const modal = getModalContent();

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-white">
      {/* Compact Draft Safety Banner */}
      {boundaryStatus === 'DRAFT_POSITION_UNVERIFIED' && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-3 text-amber-950 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">{t('draftBannerTitle')}</p>
            <p className="text-amber-900 mt-0.5">{t('draftBannerBody')}</p>
          </div>
        </div>
      )}

      {/* Stationary Alert Banner for Supervisors */}
      {stationaryStaff.length > 0 && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-lg flex items-start gap-3 text-rose-950 text-xs">
          <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Stationary Location Flag ({stationaryStaff.length} Staff)</p>
            <p className="text-rose-900 mt-0.5">
              {stationaryStaff
                .map((s) => `${s.employee_name} (${s.stationary_minutes || 0} mins at same spot)`)
                .join(' • ')}
            </p>
          </div>
        </div>
      )}

      {/* Voice Guidance (automatically hidden for SUPER_ADMIN) */}
      <VoiceGuidanceCard contextKey="web_dashboard" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('dashboardTitle')}</h1>
          <p className="text-sm text-slate-600">{t('dashboardSubtitle')} — click any card below to view staff names</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('refresh')}</span>
          </button>
          <Link
            href="/tracking"
            className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{t('openLiveMap')}</span>
          </Link>
        </div>
      </div>

      {/* Error State Banner */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-300 rounded-lg flex items-center justify-between gap-3 text-red-900 text-xs font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchData}
            className="px-3 py-1.5 bg-white border border-red-300 hover:bg-red-100 rounded font-bold"
          >
            {t('retry')}
          </button>
        </div>
      )}

      {/* Clickable Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveCard(card.key)}
              className="text-left p-4 rounded-lg border border-slate-300 hover:border-blue-600 hover:bg-blue-50/40 bg-white flex flex-col justify-between transition cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2 gap-1">
                <span className="text-xs font-bold text-slate-700 truncate">{card.title}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accent || 'text-blue-700'}`} />
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {loading ? '...' : card.value}
              </div>
              <span className="text-[10px] font-semibold text-blue-700 mt-1">View list →</span>
            </button>
          );
        })}
      </div>

      {/* Two Column Layout: Active Personnel & Recent Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg border border-slate-300 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-bold text-slate-900">{t('activePersonnel')}</h2>
            <Link href="/tracking" className="text-xs font-bold text-blue-700 hover:underline flex items-center gap-1">
              <span>{t('viewAllMap')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-200">
            {loading ? (
              <p className="text-xs text-slate-600 py-6 text-center">{t('loading')}</p>
            ) : liveStaff.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">{t('noActiveStaff')}</p>
            ) : (
              liveStaff.map((staff) => {
                const badge = badgeLabel(staff.geofence_status);
                const fallbackProps = getGeofenceBadgeProps(staff.geofence_status);
                return (
                  <div key={staff.employee_id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{staff.employee_name}</p>
                      <p className="text-xs text-slate-600 truncate">
                        {staff.employee_code} • {staff.department_name} • Ward {staff.ward_number}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {staff.stationary_flag && (
                          <span className="inline-block px-2 py-0.5 rounded border text-[10px] font-bold bg-rose-100 text-rose-900 border-rose-300">
                            Stationary ({staff.stationary_minutes}m)
                          </span>
                        )}
                        <span
                          title={fallbackProps.label}
                          className={`inline-block px-2.5 py-0.5 rounded border text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {t('updatedAt')}: {staff.last_updated ? new Date(staff.last_updated).toLocaleTimeString() : '-'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-300 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-bold text-slate-900">{t('recentEvents')}</h2>
            <Link href="/geofence-events" className="text-xs font-bold text-blue-700 hover:underline flex items-center gap-1">
              <span>{t('reviewEvents')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-200">
            {loading ? (
              <p className="text-xs text-slate-600 py-6 text-center">{t('loading')}</p>
            ) : recentEvents.length === 0 ? (
              <p className="text-xs text-slate-600 py-6 text-center">{t('noEvents')}</p>
            ) : (
              recentEvents.map((evt) => (
                <div key={evt.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          evt.event_type === 'EXITED_WARD'
                            ? 'bg-red-100 text-red-900 border-red-300'
                            : 'bg-green-100 text-green-900 border-green-300'
                        }`}
                      >
                        {evt.event_type === 'EXITED_WARD' ? t('exited') : t('reEntered')}
                      </span>
                      <p className="text-sm font-bold text-slate-900 truncate">{evt.employee_name}</p>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      Ward {evt.ward_number} ({evt.ward_name}) • {new Date(evt.event_timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <span
                      className={`text-[11px] font-bold ${
                        evt.resolved === 1 ? 'text-green-800' : 'text-amber-800'
                      }`}
                    >
                      {evt.resolved === 1 ? t('authorized') : t('actionRequired')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Clickable KPI Details Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setActiveCard(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">{modal.title}</h3>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              {modal.items.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No records to display.</p>
              ) : modal.mode === 'employees' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px] border-b">
                      <th className="py-2.5 px-3">ID / Code</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Ward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modal.items.map((emp: any) => (
                      <tr key={emp.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{emp.employee_code}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{emp.full_name}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              emp.is_supervisor === 1
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {emp.is_supervisor === 1 ? 'Supervisor' : 'Employee'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{emp.department_name}</td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {emp.ward_number ? `Ward ${emp.ward_number}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : modal.mode === 'live' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px] border-b">
                      <th className="py-2.5 px-3">ID / Code</th>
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
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{staff.employee_code}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{staff.employee_name}</td>
                          <td className="py-2.5 px-3 text-slate-600">{staff.department_name}</td>
                          <td className="py-2.5 px-3 text-slate-700">Ward {staff.ward_number}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px] border-b">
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
                        <td className="py-2.5 px-3 font-bold text-slate-900">{evt.employee_name}</td>
                        <td className="py-2.5 px-3">Ward {evt.ward_number}</td>
                        <td className="py-2.5 px-3">{evt.event_type}</td>
                        <td className="py-2.5 px-3">{evt.resolved === 1 ? t('authorized') : t('actionRequired')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-800"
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
