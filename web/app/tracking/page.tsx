'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { api, getGeofenceBadgeProps } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import { useLanguage } from '@/lib/i18n';
import { useTheme } from '@/lib/themeContext';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  MapPin,
  Search,
  RefreshCw,
  Navigation,
  Clock,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';

// Dynamic import with SSR disabled for Leaflet to prevent window reference issues
const MapComponent = dynamic(() => import('@/components/MapComponent'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[550px] bg-slate-100 rounded-xl flex items-center justify-center text-slate-400">
      Loading OpenStreetMap GIS Engine...
    </div>
  ),
});

export default function TrackingPage() {
  const { hasRole } = useAuth();
  const { t } = useLanguage();
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');
  const { autoRefreshSec } = useTheme();
  const [wards, setWards] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [liveStaff, setLiveStaff] = useState<any[]>([]);
  const [geoJsonData, setGeoJsonData] = useState<any>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('DRAFT_POSITION_UNVERIFIED');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedWard, setSelectedWard] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'SUPERVISOR' | 'EMPLOYEE'>('ALL');
  const [refreshInterval, setRefreshInterval] = useState<number>(autoRefreshSec);

  useEffect(() => {
    setRefreshInterval(autoRefreshSec);
  }, [autoRefreshSec]);

  // Selected Employee & Trail
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const selectedEmpIdRef = useRef<string | null>(null);
  selectedEmpIdRef.current = selectedEmpId;
  const [trail, setTrail] = useState<any[]>([]);
  const [loadingTrail, setLoadingTrail] = useState<boolean>(false);
  const [trailLoadedForEmpId, setTrailLoadedForEmpId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState<'employee' | 'trail'>('employee');
  const [focusNonce, setFocusNonce] = useState<number>(0);

  const fetchMasterData = async () => {
    try {
      const [wardsList, deptsList, geojsonRes] = await Promise.all([
        api.wards.list(),
        api.departments.list(),
        api.wards.getGeoJson().catch(() => null),
      ]);

      if (geojsonRes) {
        let filteredGeo = geojsonRes.geojson;
        if (isRestrictedSupervisor && Array.isArray(wardsList) && wardsList.length > 0 && filteredGeo?.features) {
          const allowedWards = new Set(wardsList.map((w: any) => String(w.ward_number)));
          filteredGeo = {
            ...filteredGeo,
            features: filteredGeo.features.filter((f: any) =>
              allowedWards.has(String(f?.properties?.ward_no))
            ),
          };
        }
        setGeoJsonData(filteredGeo);
        setBoundaryStatus(geojsonRes.status);
      }

      // Fetch polygon boundary points for each ward
      const fullWards = await Promise.all(
        (wardsList || []).map(async (w: any) => {
          try {
            const detail = await api.wards.get(w.id);
            return detail;
          } catch {
            return w;
          }
        })
      );

      setWards(fullWards);
      setDepartments(deptsList || []);
    } catch (err) {
      console.error('Error loading master GIS data', err);
    }
  };

  const fetchLiveTracking = async () => {
    try {
      setError(null);
      const data = await api.tracking.getLive({
        wardId: selectedWard || undefined,
        departmentId: selectedDept || undefined,
      });
      setLiveStaff(data || []);

      const activeEmpId = selectedEmpIdRef.current;
      if (activeEmpId) {
        const breadcrumbs = await api.tracking.getTrail(activeEmpId).catch(() => null);
        if (breadcrumbs && selectedEmpIdRef.current === activeEmpId) {
          setTrail(breadcrumbs);
          setTrailLoadedForEmpId(activeEmpId);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching live field positions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterData();
  }, []);

  useEffect(() => {
    fetchLiveTracking();
    if (refreshInterval > 0) {
      const timer = setInterval(fetchLiveTracking, refreshInterval * 1000);
      return () => clearInterval(timer);
    }
  }, [selectedWard, selectedDept, refreshInterval]);

  const loadTrailForEmployee = async (empId: string, mode: 'employee' | 'trail') => {
    const switchingEmployee = selectedEmpId !== empId;
    setSelectedEmpId(empId);
    setFocusMode(mode);
    setFocusNonce((n) => n + 1);
    if (switchingEmployee) {
      setTrail([]);
      setTrailLoadedForEmpId(null);
    }
    setLoadingTrail(true);
    try {
      const breadcrumbs = await api.tracking.getTrail(empId);
      setTrail(breadcrumbs || []);
      setTrailLoadedForEmpId(empId);
      if (mode === 'trail') {
        setFocusMode('trail');
        setFocusNonce((n) => n + 1);
      }
    } catch (err) {
      console.error('Failed to load trail', err);
    } finally {
      setLoadingTrail(false);
    }
  };

  const handleSelectEmployee = (empId: string) => {
    void loadTrailForEmployee(empId, 'employee');
  };

  const handleReplayTrail = (empId: string) => {
    void loadTrailForEmployee(empId, 'trail');
  };

  const isSupervisorRow = (s: any) =>
    s.role_name === 'SUPERVISOR' ||
    (s.employee_code || '').includes('-SUP-') ||
    /supervisor/i.test(s.designation || '');

  // Filter staff by role view + search query
  const filteredStaff = liveStaff.filter((s) => {
    const isSup = isSupervisorRow(s);
    if (roleFilter === 'SUPERVISOR' && !isSup) return false;
    if (roleFilter === 'EMPLOYEE' && isSup) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.employee_name.toLowerCase().includes(q) ||
      s.employee_code.toLowerCase().includes(q)
    );
  });

  const selectedEmployeeData = liveStaff.find((s) => s.employee_id === selectedEmpId);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-transparent">
      {boundaryStatus === 'DRAFT_POSITION_UNVERIFIED' && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-amber-950 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>{t('draftBannerTitle')}:</strong> {t('draftBannerBody')}
          </span>
        </div>
      )}

      <VoiceGuidanceCard contextKey="live_tracking" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-blue-700" />
            <span>{t('liveTrackingTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">{t('liveTrackingSubtitle')}</p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 shadow-sm">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Refresh:</span>
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value={15}>15s</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
              <option value={0}>Manual</option>
            </select>
          </div>

          <button
            onClick={fetchLiveTracking}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Update Map</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={fetchLiveTracking} className="px-2.5 py-1 bg-rose-100 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search employee name or code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <select
            value={selectedWard}
            onChange={(e) => setSelectedWard(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Municipal Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                Ward {w.ward_number}: {w.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} - {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Role Map Mode Selector: All / Supervisors Only / Employees Only */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRoleFilter('ALL')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
            roleFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          All Active ({liveStaff.length})
        </button>
        <button
          type="button"
          onClick={() => setRoleFilter('SUPERVISOR')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition inline-flex items-center gap-1.5 ${
            roleFilter === 'SUPERVISOR'
              ? 'bg-violet-700 text-white border-violet-700'
              : 'bg-white text-violet-800 border-violet-300 hover:bg-violet-50'
          }`}
        >
          <span className="w-4 h-4 rounded-full bg-violet-600 text-white text-[10px] inline-flex items-center justify-center border border-white">
            S
          </span>
          Supervisors Only ({liveStaff.filter(isSupervisorRow).length})
        </button>
        <button
          type="button"
          onClick={() => setRoleFilter('EMPLOYEE')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition inline-flex items-center gap-1.5 ${
            roleFilter === 'EMPLOYEE'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
          }`}
        >
          <span className="w-4 h-4 rounded-full bg-emerald-700 text-white text-[10px] inline-flex items-center justify-center border border-white">
            E
          </span>
          Employees Only ({liveStaff.filter((s) => !isSupervisorRow(s)).length})
        </button>
      </div>

      {/* Main Map + Sidebar Area */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 min-h-[580px]">
        {/* Leaflet OpenStreetMap Container */}
        <div className="lg:col-span-3 h-[580px] rounded-xl overflow-hidden shadow-sm border border-slate-300">
          <MapComponent
            wards={wards}
            geoJsonData={geoJsonData}
            boundaryStatus={boundaryStatus}
            staff={filteredStaff}
            selectedEmpId={selectedEmpId}
            selectedTrail={trail}
            focusMode={focusMode}
            focusNonce={focusNonce}
            onSelectEmployee={handleSelectEmployee}
          />
        </div>

        {/* Selected Field Worker Details & Breadcrumbs */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 border-b pb-2 flex items-center justify-between gap-2">
              <span>Field Worker Details</span>
              {selectedEmployeeData && (() => {
                const badge = getGeofenceBadgeProps(selectedEmployeeData.geofence_status);
                return (
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.className}`}>
                    {badge.label}
                  </span>
                );
              })()}
            </h3>

            {selectedEmployeeData ? (
              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <p className="font-bold text-slate-800 text-sm">{selectedEmployeeData.employee_name}</p>
                  <p className="text-slate-500">{selectedEmployeeData.employee_code}</p>
                </div>

                <div className="space-y-1.5 border-t pt-2 text-slate-600">
                  <p><strong>Designation:</strong> {selectedEmployeeData.designation}</p>
                  <p><strong>Department:</strong> {selectedEmployeeData.department_name}</p>
                  <p><strong>Assigned Ward:</strong> Ward {selectedEmployeeData.ward_number}</p>
                  {Number.isFinite(Number(selectedEmployeeData.latitude)) &&
                    Number.isFinite(Number(selectedEmployeeData.longitude)) && (
                      <p>
                        <strong>GPS:</strong>{' '}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${Number(
                            selectedEmployeeData.latitude
                          ).toFixed(6)},${Number(selectedEmployeeData.longitude).toFixed(6)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 font-semibold underline hover:text-blue-900"
                        >
                          {Number(selectedEmployeeData.latitude).toFixed(6)},{' '}
                          {Number(selectedEmployeeData.longitude).toFixed(6)} ↗
                        </a>
                      </p>
                    )}
                  <p><strong>GPS Accuracy:</strong> &plusmn;{selectedEmployeeData.accuracy} meters</p>
                  <p><strong>Last Update:</strong> {new Date(selectedEmployeeData.last_updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                </div>

                <div className="pt-2 border-t">
                  <button
                    onClick={() => handleReplayTrail(selectedEmployeeData.employee_id)}
                    disabled={loadingTrail}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{loadingTrail ? 'Loading Trail...' : 'Replay Movement Trail'}</span>
                  </button>
                  {trailLoadedForEmpId === selectedEmployeeData.employee_id && (
                    <p className="text-[11px] text-amber-800 font-medium text-center mt-1.5">
                      {trail.length === 0
                        ? 'No GPS trail points recorded for today.'
                        : trail.length === 1
                        ? '1 GPS breadcrumb recorded (Check-In point highlighted on map). Walk/5-min points connect once synced.'
                        : `Rendered ${trail.length} GPS breadcrumb points on map.`}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs">
                <MapPin className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p>Click on any employee marker on the map to inspect details & movement trail.</p>
              </div>
            )}
          </div>

          {/* Quick Roster List */}
          <div className="border-t pt-3">
            <h4 className="text-[11px] font-bold uppercase text-slate-400 mb-2">Active Personnel ({filteredStaff.length})</h4>
            <div className="max-h-48 overflow-y-auto space-y-1 divide-y divide-slate-100">
              {filteredStaff.map((s) => {
                const isSup =
                  s.role_name === 'SUPERVISOR' ||
                  (s.employee_code || '').includes('-SUP-') ||
                  /supervisor/i.test(s.designation || '');
                return (
                  <button
                    key={s.employee_id}
                    onClick={() => handleSelectEmployee(s.employee_id)}
                    className={`w-full text-left py-1.5 px-2 rounded text-xs flex items-center justify-between hover:bg-slate-50 transition ${
                      selectedEmpId === s.employee_id ? 'bg-sky-50 font-semibold' : ''
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-full text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0 ${
                          isSup ? 'bg-violet-600' : 'bg-emerald-700'
                        }`}
                      >
                        {isSup ? 'S' : 'E'}
                      </span>
                      <span className="truncate max-w-[125px]">{s.employee_name}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 shrink-0">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
