'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import { useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  Filter,
  X,
  AlertTriangle,
} from 'lucide-react';

export default function GeofenceEventsPage() {
  const { hasRole } = useAuth();
  const { t } = useLanguage();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filter
  const [resolvedFilter, setResolvedFilter] = useState<string>('');

  // Review Modal State
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await api.geofence.getEvents({
        resolved: resolvedFilter !== '' ? Number(resolvedFilter) : undefined,
      });
      setEvents(data || []);
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load geofence events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [resolvedFilter]);

  const handleOpenReview = (evt: any) => {
    setSelectedEvent(evt);
    setReviewNotes('');
    setError(null);
    setShowReviewModal(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.geofence.reviewEvent(selectedEvent.id, reviewNotes);
      setShowReviewModal(false);
      fetchEvents();
    } catch (err: any) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-white">
      {/* Draft Boundary Disclaimer */}
      <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-amber-950 text-xs">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          <strong>{t('draftBannerTitle')}:</strong> {t('draftBannerBody')}
        </span>
      </div>

      <VoiceGuidanceCard contextKey="geofence_events" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-red-700" />
            <span>{t('breachesTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">{t('breachesSubtitle')}</p>
        </div>

        {/* Filter Dropdown */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-500" />
          <select
            value={resolvedFilter}
            onChange={(e) => setResolvedFilter(e.target.value)}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer"
          >
            <option value="">{t('allEventsFilter')}</option>
            <option value="0">{t('unresolvedFilter')}</option>
            <option value="1">{t('resolvedFilter')}</option>
          </select>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <span>{loadError}</span>
          <button onClick={fetchEvents} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Events Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full min-w-[720px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-3 px-4">Event Timestamp</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Ward</th>
              <th className="py-3 px-4">Event Type</th>
              <th className="py-3 px-4">Status & Review</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">Loading events...</td>
              </tr>
            ) : events.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No geofence violation events found.
                </td>
              </tr>
            ) : (
              events.map((evt) => (
                <tr key={evt.id} className="hover:bg-slate-50 transition">
                  <td className="py-3 px-4 font-mono text-slate-600">
                    {new Date(evt.event_timestamp).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-bold text-slate-900">{evt.employee_name}</p>
                    <p className="text-[11px] text-slate-500">{evt.employee_code}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-700">
                      Ward {evt.ward_number}: {evt.ward_name}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                        evt.event_type === 'EXITED_WARD'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {evt.event_type === 'EXITED_WARD' ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
                      <span>{evt.event_type === 'EXITED_WARD' ? 'LEFT ASSIGNED WARD' : 'RE-ENTERED WARD'}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {evt.resolved === 1 ? (
                      <div>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          AUTHORIZED BY SUPERVISOR
                        </span>
                        <p className="text-[11px] text-slate-600 mt-0.5 italic max-w-xs truncate">
                          "{evt.review_notes || 'Authorized'}"
                        </p>
                      </div>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-bold">
                        PENDING SUPERVISOR REVIEW
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {evt.resolved === 0 && hasRole('SUPER_ADMIN', 'ADMIN', 'SUPERVISOR') ? (
                      <button
                        onClick={() => handleOpenReview(evt)}
                        className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold text-xs transition"
                      >
                        Authorize
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenReview(evt)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium text-xs transition"
                      >
                        Details
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Review / Authorization Modal */}
      {showReviewModal && selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-sky-600" />
                <span>Geofence Exception Review</span>
              </h3>
              <button onClick={() => setShowReviewModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border rounded text-xs space-y-1.5">
              <p><strong>Employee:</strong> {selectedEvent.employee_name} ({selectedEvent.employee_code})</p>
              <p><strong>Assigned Ward:</strong> Ward {selectedEvent.ward_number} ({selectedEvent.ward_name})</p>
              <p><strong>Incident Timestamp:</strong> {new Date(selectedEvent.event_timestamp).toLocaleString()}</p>
              <p><strong>GPS Coordinates:</strong> {selectedEvent.latitude}, {selectedEvent.longitude} (&plusmn;{selectedEvent.accuracy}m)</p>
            </div>

            {error && <div className="p-3 bg-red-50 text-red-700 border rounded text-xs">{error}</div>}

            <form onSubmit={handleReviewSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supervisor Authorization Notes / Justification
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="e.g. Employee authorized to collect spare drainage piping from central SMKC warehouse in Kupwad."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 border rounded focus:border-sky-500"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Sign Off & Authorize'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
