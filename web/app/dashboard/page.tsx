'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getGeofenceBadgeProps } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  Users,
  UserCheck,
  Radio,
  ShieldCheck,
  ShieldAlert,
  Clock,
  ArrowRight,
  RefreshCw,
  MapPin,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';

export default function DashboardOverviewPage() {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('DRAFT_POSITION_UNVERIFIED');
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    currentlyTracking: 0,
    insideWards: 0,
    outsideWards: 0,
    totalViolations: 0,
  });
  const [liveStaff, setLiveStaff] = useState<any[]>([]);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);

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

      const trackingList = live || [];
      const insideCount = trackingList.filter((p: any) => p.geofence_status === 'INSIDE_WARD').length;
      const outsideCount = trackingList.filter((p: any) => p.geofence_status === 'OUTSIDE_WARD').length;

      setStats({
        totalEmployees: (employees || []).length,
        presentToday: trackingList.length,
        currentlyTracking: trackingList.filter((p: any) => p.tracking_status === 'ACTIVE').length,
        insideWards: insideCount,
        outsideWards: outsideCount,
        totalViolations: (events || []).length,
      });

      setLiveStaff(trackingList.slice(0, 5));
      setRecentEvents((events || []).slice(0, 5));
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

  const statCards = [
    { title: t('totalStaff'), value: stats.totalEmployees, icon: Users },
    { title: t('presentToday'), value: stats.presentToday, icon: UserCheck },
    { title: t('activelyTracking'), value: stats.currentlyTracking, icon: Radio },
    { title: t('insideWard'), value: stats.insideWards, icon: ShieldCheck },
    { title: t('outsideWard'), value: stats.outsideWards, icon: ShieldAlert },
    { title: t('totalEvents'), value: stats.totalViolations, icon: Clock },
  ];

  const badgeLabel = (status?: string) => {
    if (status === 'INSIDE_WARD') return { label: t('insideWard'), cls: 'bg-green-100 text-green-900 border-green-300' };
    if (status === 'OUTSIDE_WARD') return { label: t('outsideWard'), cls: 'bg-red-100 text-red-900 border-red-300' };
    if (status === 'UNCERTAIN') return { label: t('uncertainGps'), cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    return { label: t('pendingDraft'), cls: 'bg-amber-100 text-amber-900 border-amber-300' };
  };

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

      {/* Voice Guidance */}
      <VoiceGuidanceCard contextKey="web_dashboard" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('dashboardTitle')}</h1>
          <p className="text-sm text-slate-600">{t('dashboardSubtitle')}</p>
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

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className="p-4 rounded-lg border border-slate-300 bg-white flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 truncate">{card.title}</span>
                <Icon className="w-4 h-4 text-blue-700 shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {loading ? '...' : card.value}
              </div>
            </div>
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
                      <span
                        title={fallbackProps.label}
                        className={`inline-block px-2.5 py-0.5 rounded border text-[11px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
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
    </div>
  );
}
