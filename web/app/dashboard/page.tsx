'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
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
} from 'lucide-react';

export default function DashboardOverviewPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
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
      const [employees, live, events] = await Promise.all([
        api.employees.list(),
        api.tracking.getLive(),
        api.geofence.getEvents(),
      ]);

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
    } catch (err) {
      console.error('Failed to load dashboard statistics', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Auto-refresh stats every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const statCards = [
    {
      title: 'Total Field Staff',
      value: stats.totalEmployees,
      icon: Users,
      color: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    {
      title: 'Present Today',
      value: stats.presentToday,
      icon: UserCheck,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      title: 'Actively Tracking',
      value: stats.currentlyTracking,
      icon: Radio,
      color: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
      title: 'Inside Assigned Ward',
      value: stats.insideWards,
      icon: ShieldCheck,
      color: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
      title: 'Outside Assigned Ward',
      value: stats.outsideWards,
      icon: ShieldAlert,
      color: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
      title: 'Total Geofence Events',
      value: stats.totalViolations,
      icon: Clock,
      color: 'bg-amber-50 text-amber-700 border-amber-200',
    },
  ];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">SMKC Municipal Presence Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time GPS attendance and polygonal ward geofence monitoring
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/tracking"
            className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Open Live GIS Map</span>
          </Link>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className={`p-4 rounded-xl border ${card.color} bg-white shadow-sm flex flex-col justify-between`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-600 truncate">{card.title}</span>
                <Icon className="w-4 h-4 opacity-80" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900">
                {loading ? '...' : card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Column Layout: Active Personnel & Recent Breaches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Active Staff Presence */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Active Field Personnel</h2>
            <Link href="/tracking" className="text-xs font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-1">
              <span>View All on Map</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {liveStaff.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No active field personnel currently tracking.</p>
            ) : (
              liveStaff.map((staff) => (
                <div key={staff.employee_id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{staff.employee_name}</p>
                    <p className="text-xs text-slate-500">
                      {staff.employee_code} • {staff.department_name} • Ward {staff.ward_number}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        staff.geofence_status === 'INSIDE_WARD'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {staff.geofence_status === 'INSIDE_WARD' ? 'Inside Ward' : 'Outside Ward'}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Updated: {new Date(staff.last_updated).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Geofence Breach Events */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent Geofence Violations</h2>
            <Link href="/geofence-events" className="text-xs font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-1">
              <span>Review Events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {recentEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No geofence breach events recorded today.</p>
            ) : (
              recentEvents.map((evt) => (
                <div key={evt.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          evt.event_type === 'EXITED_WARD'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {evt.event_type === 'EXITED_WARD' ? 'EXITED' : 'RE-ENTERED'}
                      </span>
                      <p className="text-sm font-semibold text-slate-800">{evt.employee_name}</p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ward {evt.ward_number} ({evt.ward_name}) • {new Date(evt.event_timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                  <div>
                    <span
                      className={`text-[11px] font-semibold ${
                        evt.resolved === 1 ? 'text-emerald-600' : 'text-amber-600 font-bold'
                      }`}
                    >
                      {evt.resolved === 1 ? 'Authorized' : 'Action Required'}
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
