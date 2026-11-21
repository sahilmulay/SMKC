'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import { Layers, Plus, MapPin, Edit3, X, AlertCircle } from 'lucide-react';

export default function WardsPage() {
  const { hasRole } = useAuth();
  const [wards, setWards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBoundaryModal, setShowBoundaryModal] = useState(false);
  const [selectedWard, setSelectedWard] = useState<any | null>(null);

  // Forms
  const [createForm, setCreateForm] = useState({
    wardNumber: 5,
    name: '',
    description: '',
    areaSqKm: 4.5,
    boundaryJson: `[
  {"lat": 16.852, "lng": 74.568},
  {"lat": 16.856, "lng": 74.575},
  {"lat": 16.848, "lng": 74.579},
  {"lat": 16.845, "lng": 74.569}
]`,
  });

  const [boundaryJsonInput, setBoundaryJsonInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchWards = async () => {
    try {
      setLoading(true);
      const list = await api.wards.list();
      setWards(list || []);
    } catch (err) {
      console.error('Failed to load wards', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWards();
  }, []);

  const handleCreateWard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      let parsedPoints;
      try {
        parsedPoints = JSON.parse(createForm.boundaryJson);
      } catch {
        throw new Error('Invalid JSON format for boundary points');
      }

      await api.wards.create({
        wardNumber: Number(createForm.wardNumber),
        name: createForm.name,
        description: createForm.description,
        areaSqKm: Number(createForm.areaSqKm),
        boundaryPoints: parsedPoints,
      });

      setShowCreateModal(false);
      fetchWards();
    } catch (err: any) {
      setFormError(err.message || 'Failed to create ward');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenBoundaryModal = async (ward: any) => {
    setSelectedWard(ward);
    setShowBoundaryModal(true);
    setFormError(null);
    try {
      const detail = await api.wards.get(ward.id);
      setBoundaryJsonInput(JSON.stringify(detail.boundaryPoints || [], null, 2));
    } catch (err) {
      console.error('Failed to fetch boundary points', err);
    }
  };

  const handleUpdateBoundary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWard) return;
    setFormError(null);
    setSubmitting(true);
    try {
      let parsedPoints;
      try {
        parsedPoints = JSON.parse(boundaryJsonInput);
      } catch {
        throw new Error('Invalid JSON format for boundary points');
      }

      await api.wards.updateBoundary(selectedWard.id, parsedPoints);
      setShowBoundaryModal(false);
      fetchWards();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update boundary');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-6 h-6 text-sky-600" />
            <span>Municipal Ward Boundaries & Geofences</span>
          </h1>
          <p className="text-xs text-slate-500">
            Polygonal geographic ward delimitations for Sangli Miraj Kupwad
          </p>
        </div>

        {hasRole('SUPER_ADMIN', 'ADMIN') && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Create Municipal Ward</span>
          </button>
        )}
      </div>

      {/* Wards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {loading ? (
          <div className="col-span-full py-12 text-center text-slate-400">Loading municipal wards...</div>
        ) : (
          wards.map((ward) => (
            <div
              key={ward.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3 flex flex-col justify-between hover:border-sky-300 transition"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2.5 py-0.5 rounded bg-sky-100 text-sky-800 text-xs font-bold">
                    Ward {ward.ward_number}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    {ward.employee_count || 0} Staff
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-base">{ward.name}</h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{ward.description || 'No description provided.'}</p>
                <div className="mt-3 pt-3 border-t text-[11px] text-slate-500 space-y-1">
                  <p><strong>Area:</strong> {ward.area_sq_km || '-'} sq. km</p>
                  <p><strong>Geofence Model:</strong> Multi-Point Polygon (Ray-Casting)</p>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => handleOpenBoundaryModal(ward)}
                  className="w-full py-1.5 bg-slate-50 hover:bg-slate-100 text-sky-700 font-semibold border border-slate-200 rounded text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Configure Polygon</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Ward Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Define New Municipal Ward</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateWard} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ward Number</label>
                  <input
                    type="number"
                    required
                    value={createForm.wardNumber}
                    onChange={(e) => setCreateForm({ ...createForm, wardNumber: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Area (sq. km)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={createForm.areaSqKm}
                    onChange={(e) => setCreateForm({ ...createForm, areaSqKm: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ward Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Miraj Shivaji Nagar"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Polygon Boundary Coordinates JSON (Ordered Vertices)
                </label>
                <textarea
                  rows={5}
                  required
                  value={createForm.boundaryJson}
                  onChange={(e) => setCreateForm({ ...createForm, boundaryJson: e.target.value })}
                  className="w-full px-3 py-1.5 font-mono text-[11px] border rounded focus:border-sky-500 bg-slate-50"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Ward & Geofence'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Boundary Modal */}
      {showBoundaryModal && selectedWard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Configure Polygon: Ward {selectedWard.ward_number} ({selectedWard.name})
              </h3>
              <button onClick={() => setShowBoundaryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleUpdateBoundary} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ordered Boundary Vertices JSON Array [ {`{"lat": ..., "lng": ...}`} ]
                </label>
                <textarea
                  rows={8}
                  required
                  value={boundaryJsonInput}
                  onChange={(e) => setBoundaryJsonInput(e.target.value)}
                  className="w-full p-3 font-mono text-[11px] border rounded focus:border-sky-500 bg-slate-50"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBoundaryModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Updating...' : 'Save Geofence Polygon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
