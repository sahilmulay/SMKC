'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import { Layers, X, AlertCircle, Lock, ShieldAlert, AlertTriangle, RefreshCw } from 'lucide-react';

const MapComponent = dynamic(() => import('@/components/MapComponent'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[360px] bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">
      Loading 20-Ward OpenStreetMap GIS Layer...
    </div>
  ),
});

export default function WardsPage() {
  const { t } = useLanguage();
  const [wards, setWards] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [datasets, setDatasets] = useState<any[]>([]);
  const [geoJsonData, setGeoJsonData] = useState<any>(null);
  const [boundaryStatus, setBoundaryStatus] = useState<string>('DRAFT_POSITION_UNVERIFIED');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Immutable Geometry Inspection Modal
  const [showBoundaryModal, setShowBoundaryModal] = useState(false);
  const [selectedWard, setSelectedWard] = useState<any | null>(null);
  const [boundaryJsonInput, setBoundaryJsonInput] = useState('');
  const [loadingGeometry, setLoadingGeometry] = useState(false);

  const fetchWards = async () => {
    try {
      setLoading(true);
      setError(null);
      const [list, datasetList, geojsonRes, empList] = await Promise.all([
        api.wards.list(),
        api.wards.listDatasets().catch(() => []),
        api.wards.getGeoJson().catch(() => null),
        api.employees.list().catch(() => []),
      ]);
      setWards(list || []);
      setAllEmployees(empList || []);
      setSupervisors((empList || []).filter((e: any) => e.is_supervisor === 1));
      setDatasets(datasetList || []);
      if (geojsonRes) {
        setGeoJsonData(geojsonRes.geojson);
        setBoundaryStatus(geojsonRes.status);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load municipal wards.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWards();
  }, []);

  const handleOpenBoundaryModal = async (ward: any) => {
    setSelectedWard(ward);
    setShowBoundaryModal(true);
    setLoadingGeometry(true);
    setBoundaryJsonInput('');
    try {
      const detail = await api.wards.get(ward.id);
      setBoundaryJsonInput(JSON.stringify(detail.boundaryPoints || [], null, 2));
    } catch (err: any) {
      setBoundaryJsonInput(`Failed to load boundary vertices: ${err.message || 'Unknown error'}`);
    } finally {
      setLoadingGeometry(false);
    }
  };

  const activeOrDraftDataset = datasets.find((d) => d.status === 'ACTIVE') ||
    datasets.find((d) => d.id === 'bd-smkc-approx-2025') ||
    datasets[0];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-white">
      {/* Draft Boundary Regulatory Warning */}
      <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-3 text-amber-950">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold">{t('draftBannerTitle')}</p>
          <p className="text-amber-900">
            Dataset <strong>{activeOrDraftDataset?.id || 'bd-smkc-approx-2025'}</strong> ({boundaryStatus}, CRS: {activeOrDraftDataset?.crs || 'EPSG:4326'}, Buffer: ±{activeOrDraftDataset?.positional_accuracy_meters || 1000}m) is strictly read-only. {t('draftBannerBody')}
          </p>
        </div>
      </div>

      <VoiceGuidanceCard contextKey="wards" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-6 h-6 text-blue-700" />
            <span>{t('wardsTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">{t('wardsSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={fetchWards}
          disabled={loading}
          className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('refresh')}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-rose-800 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={fetchWards} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* 20-Ward GeoJSON Map Preview */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800">
            Official 20-Ward Spatial Layer ({geoJsonData?.features?.length || wards.length} Features)
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[11px]">
            Status: {boundaryStatus}
          </span>
        </div>
        <div className="h-[360px] rounded-xl overflow-hidden border border-slate-200">
          <MapComponent
            wards={wards}
            geoJsonData={geoJsonData}
            boundaryStatus={boundaryStatus}
            staff={[]}
          />
        </div>
      </div>

      {/* Wards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {loading ? (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs">Loading municipal wards...</div>
        ) : wards.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs">No municipal wards found.</div>
        ) : (
          wards.map((ward) => {
            const wardSupCount = supervisors.filter((s) => s.ward_id === ward.id).length;
            const wardEmpCount = allEmployees.filter((e) => e.ward_id === ward.id && e.is_supervisor !== 1).length;
            return (
              <div
                key={ward.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenBoundaryModal(ward)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenBoundaryModal(ward);
                  }
                }}
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3 flex flex-col justify-between hover:border-blue-500 hover:shadow-md transition cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded bg-sky-100 text-sky-800 text-xs font-bold">
                      Ward {ward.ward_number}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {ward.employee_count || wardSupCount + wardEmpCount} Staff
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">{ward.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{ward.description || 'No description provided.'}</p>
                  <div className="mt-3 pt-3 border-t text-[11px] text-slate-500 space-y-1">
                    <p><strong>Area:</strong> {ward.area_sq_km || '-'} sq. km</p>
                    <p><strong>Supervisors:</strong> {wardSupCount} • <strong>Employees:</strong> {wardEmpCount}</p>
                  </div>
                </div>

                <div className="pt-2">
                  <span className="w-full py-1.5 bg-slate-50 text-blue-700 font-semibold border border-slate-200 rounded text-xs flex items-center justify-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>View Supervisor &amp; Employees →</span>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* View Boundary Modal (Immutable Versioned Protection) */}
      {showBoundaryModal && selectedWard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setShowBoundaryModal(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Ward {selectedWard.ward_number}: {selectedWard.name} Boundary Geometry
                </h3>
              </div>
              <button onClick={() => setShowBoundaryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-blue-50 text-blue-900 border border-blue-200 rounded text-xs space-y-1.5">
              <p className="font-bold">Assigned Ward Supervisor</p>
              {supervisors.filter((s) => s.ward_id === selectedWard.id).length === 0 ? (
                <p className="text-[11px] text-blue-800">No supervisor assigned to this ward.</p>
              ) : (
                supervisors
                  .filter((s) => s.ward_id === selectedWard.id)
                  .map((sup) => (
                    <div key={sup.id} className="p-2 bg-white border border-blue-200 rounded text-[11px] space-y-0.5">
                      <p className="font-bold text-slate-900">{sup.full_name} ({sup.employee_code})</p>
                      <p className="text-slate-600">{sup.designation} • {sup.department_name}</p>
                      <p className="text-slate-600">Phone: {sup.phone || '-'}</p>
                    </div>
                  ))
              )}
            </div>

            <div className="p-3 bg-slate-50 text-slate-900 border border-slate-200 rounded text-xs space-y-2">
              {(() => {
                const wardEmployees = allEmployees.filter(
                  (e) => e.ward_id === selectedWard.id && e.is_supervisor !== 1
                );
                return (
                  <>
                    <p className="font-bold">
                      Employees Under Ward {selectedWard.ward_number} ({wardEmployees.length})
                    </p>
                    {wardEmployees.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No field employees assigned to this ward.</p>
                    ) : (
                      <div className="overflow-x-auto bg-white border border-slate-200 rounded">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 font-bold border-b">
                              <th className="py-1.5 px-2.5">ID</th>
                              <th className="py-1.5 px-2.5">Name</th>
                              <th className="py-1.5 px-2.5">Designation</th>
                              <th className="py-1.5 px-2.5">Department</th>
                              <th className="py-1.5 px-2.5">Phone</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {wardEmployees.map((emp) => (
                              <tr key={emp.id}>
                                <td className="py-1.5 px-2.5 font-mono font-semibold">{emp.employee_code}</td>
                                <td className="py-1.5 px-2.5 font-bold text-slate-900">{emp.full_name}</td>
                                <td className="py-1.5 px-2.5 text-slate-600">{emp.designation}</td>
                                <td className="py-1.5 px-2.5 text-slate-600">{emp.department_name}</td>
                                <td className="py-1.5 px-2.5 text-slate-600">{emp.phone || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded text-xs flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Immutable Versioned Boundary Layer</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Direct mutation of boundary points is prohibited by SMKC audit regulations to preserve historical presence verification integrity. Layer updates require importing a new verified dataset version.
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700">
                  Ring Vertices (Read-Only WGS84 GeoJSON Coordinates)
                </label>
                <button
                  type="button"
                  disabled={loadingGeometry}
                  onClick={() => {
                    navigator.clipboard.writeText(boundaryJsonInput);
                  }}
                  className="text-xs text-sky-600 hover:underline font-semibold disabled:opacity-50"
                >
                  Copy JSON
                </button>
              </div>
              <textarea
                rows={10}
                readOnly
                value={loadingGeometry ? 'Loading immutable polygon vertices...' : boundaryJsonInput}
                className="w-full p-3 font-mono text-[11px] border rounded bg-slate-100 text-slate-700 cursor-default focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBoundaryModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded font-semibold text-slate-700 text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
