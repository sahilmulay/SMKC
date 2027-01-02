'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import {
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Star,
  X,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Phone,
  MapPin,
  Camera,
} from 'lucide-react';

function AuthComplaintImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const token =
      typeof window !== 'undefined' ? sessionStorage.getItem('smkc_access_token') : null;

    fetch(src, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load image');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
        Photo unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return <div className="w-full h-full animate-pulse bg-slate-200" />;
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}

const CATEGORIES = [
  { value: 'CLEANLINESS', label: 'Cleanliness' },
  { value: 'GARBAGE', label: 'Garbage Collection' },
  { value: 'WATER_SUPPLY', label: 'Water Supply' },
  { value: 'ROAD_MAINTENANCE', label: 'Road Maintenance' },
  { value: 'STREET_LIGHT', label: 'Street Lighting' },
  { value: 'STAFF_BEHAVIOR', label: 'Staff Behavior' },
  { value: 'OTHER', label: 'Other' },
];

type CardFilterKey = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export default function ComplaintsPage() {
  const { hasRole } = useAuth();
  const isSuperAdmin = hasRole('SUPER_ADMIN', 'ADMIN');
  const isRestrictedSupervisor =
    hasRole('SUPERVISOR') &&
    !hasRole('SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_OFFICER');

  const [allComplaints, setAllComplaints] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoLightbox, setPhotoLightbox] = useState<{ url: string; title: string } | null>(null);

  // Clickable summary card modal
  const [activeCardModal, setActiveCardModal] = useState<CardFilterKey | null>(null);

  // Add complaint modal
  const [showAdd, setShowAdd] = useState(false);
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [wardId, setWardId] = useState('');
  const [category, setCategory] = useState('CLEANLINESS');
  const [rating, setRating] = useState<number>(5);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Update status modal
  const [editing, setEditing] = useState<any | null>(null);
  const [newStatus, setNewStatus] = useState<'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('IN_PROGRESS');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  const fetchAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const [list, wardList] = await Promise.all([
        api.complaints.list({
          wardId: isRestrictedSupervisor ? undefined : wardFilter || undefined,
        }),
        api.complaints.listWardsPublic().catch(() => []),
      ]);
      setAllComplaints(list || []);
      setWards(wardList || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load citizen reviews and complaints.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [wardFilter, isRestrictedSupervisor]);

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.complaints.create({
        citizenName,
        citizenPhone: citizenPhone || undefined,
        wardId: wardId || undefined,
        category,
        rating,
        description,
      });
      setShowAdd(false);
      setCitizenName('');
      setCitizenPhone('');
      setWardId('');
      setCategory('CLEANLINESS');
      setRating(5);
      setDescription('');
      await fetchAll();
    } catch (err: any) {
      setError(err.message || 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setUpdating(true);
    setError(null);
    try {
      await api.complaints.updateStatus(editing.id, {
        status: newStatus,
        resolutionNotes: resolutionNotes || undefined,
      });
      setEditing(null);
      setResolutionNotes('');
      await fetchAll();
    } catch (err: any) {
      setError(err.message || 'Failed to update complaint.');
    } finally {
      setUpdating(false);
    }
  };

  const openList = allComplaints.filter((c) => c.status === 'OPEN');
  const inProgressList = allComplaints.filter((c) => c.status === 'IN_PROGRESS');
  const resolvedList = allComplaints.filter((c) => c.status === 'RESOLVED');
  const rated = allComplaints.filter((c) => typeof c.rating === 'number');
  const avgRating = rated.length
    ? (rated.reduce((sum, c) => sum + c.rating, 0) / rated.length).toFixed(1)
    : '-';

  const displayedComplaints = statusFilter
    ? allComplaints.filter((c) => c.status === statusFilter)
    : allComplaints;

  const modalItems =
    activeCardModal === 'ALL'
      ? allComplaints
      : activeCardModal === 'OPEN'
      ? openList
      : activeCardModal === 'IN_PROGRESS'
      ? inProgressList
      : activeCardModal === 'RESOLVED'
      ? resolvedList
      : [];

  const modalTitle =
    activeCardModal === 'ALL'
      ? `All Citizen Complaints (${allComplaints.length})`
      : activeCardModal === 'OPEN'
      ? `Open Complaints (${openList.length})`
      : activeCardModal === 'IN_PROGRESS'
      ? `In Progress Complaints (${inProgressList.length})`
      : `Resolved Complaints (${resolvedList.length})`;

  const statusBadge = (status: string) => {
    if (status === 'RESOLVED') return 'bg-emerald-100 text-emerald-800';
    if (status === 'IN_PROGRESS') return 'bg-amber-100 text-amber-800';
    return 'bg-rose-100 text-rose-800';
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto bg-white">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-6 h-6 text-blue-700" />
            <span>Citizen Reviews &amp; Complaints</span>
          </h1>
          <p className="text-xs text-slate-600">
            {isRestrictedSupervisor
              ? 'Click any summary card to inspect citizen details for your assigned ward'
              : 'Track, review, and resolve citizen service feedback across SMKC wards'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isSuperAdmin && (
            <Link
              href="/feedback"
              target="_blank"
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Public Form</span>
            </Link>
          )}
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {!isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>Add Review / Complaint</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Clickable Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveCardModal('ALL')}
          className="text-left p-4 rounded-lg border border-slate-200 hover:border-blue-600 bg-white transition cursor-pointer"
        >
          <p className="text-xs font-bold text-slate-600">Total</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{allComplaints.length}</p>
          <span className="text-[10px] font-semibold text-blue-700">View details →</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveCardModal('OPEN')}
          className="text-left p-4 rounded-lg border border-rose-200 hover:border-rose-500 bg-rose-50/40 transition cursor-pointer"
        >
          <p className="text-xs font-bold text-rose-700">Open</p>
          <p className="text-2xl font-extrabold text-rose-900 mt-1">{openList.length}</p>
          <span className="text-[10px] font-semibold text-rose-700">View details →</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveCardModal('IN_PROGRESS')}
          className="text-left p-4 rounded-lg border border-amber-200 hover:border-amber-500 bg-amber-50/40 transition cursor-pointer"
        >
          <p className="text-xs font-bold text-amber-700">In Progress</p>
          <p className="text-2xl font-extrabold text-amber-900 mt-1">{inProgressList.length}</p>
          <span className="text-[10px] font-semibold text-amber-700">View details →</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveCardModal('RESOLVED')}
          className="text-left p-4 rounded-lg border border-emerald-200 hover:border-emerald-500 bg-emerald-50/40 transition cursor-pointer"
        >
          <p className="text-xs font-bold text-emerald-700">Resolved</p>
          <p className="text-2xl font-extrabold text-emerald-900 mt-1">{resolvedList.length}</p>
          <span className="text-[10px] font-semibold text-emerald-700">View details →</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
        </select>

        {!isRestrictedSupervisor && (
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
          >
            <option value="">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                Ward {w.ward_number}: {w.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* List */}
      <div className="space-y-3">
        {loading ? (
          <p className="text-xs text-slate-500 text-center py-10">Loading complaints...</p>
        ) : displayedComplaints.length === 0 ? (
          <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700">
              {isRestrictedSupervisor
                ? 'No citizen reviews or complaints found for your assigned ward.'
                : 'No citizen reviews or complaints recorded yet.'}
            </p>
            {isRestrictedSupervisor && (
              <p>Complaints submitted for other wards are only visible to that ward&apos;s supervisor and admin.</p>
            )}
          </div>
        ) : (
          displayedComplaints.map((c) => (
            <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{c.citizen_name}</span>
                    {c.citizen_phone && <span className="text-xs text-slate-500">({c.citizen_phone})</span>}
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {c.category.replace(/_/g, ' ')}
                    </span>
                    {c.ward_number && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 text-[10px] font-bold">
                        Ward {c.ward_number}: {c.ward_name || ''}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadge(c.status)}`}>
                      {c.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Submitted {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {typeof c.rating === 'number' && (
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= c.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  {!isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(c);
                        setNewStatus(c.status === 'OPEN' ? 'IN_PROGRESS' : c.status);
                        setResolutionNotes(c.resolution_notes || '');
                      }}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded text-xs font-bold text-slate-800"
                    >
                      Update Status
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-800 leading-relaxed">{c.description}</p>

              {c.photo_path && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoLightbox({
                        url: api.complaints.photoUrl(c.photo_path),
                        title: `${c.ticket_code || 'Complaint'} — ${c.citizen_name}`,
                      })
                    }
                    className="group inline-flex flex-col items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 hover:border-blue-400 transition cursor-pointer"
                  >
                    <div className="w-40 h-28 rounded overflow-hidden bg-slate-200">
                      <AuthComplaintImage
                        src={api.complaints.photoUrl(c.photo_path)}
                        alt={`Photo from ${c.citizen_name}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition"
                      />
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700">
                      <Camera className="w-3.5 h-3.5" />
                      View Citizen Photo
                    </span>
                  </button>
                </div>
              )}

              {c.resolution_notes && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  <div>
                    <span className="font-bold">Resolution Note: </span>
                    {c.resolution_notes}
                    {c.resolver_name && <span className="text-emerald-700"> — {c.resolver_name}</span>}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Clickable Summary Card Details Modal */}
      {photoLightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setPhotoLightbox(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{photoLightbox.title}</h3>
              <button
                type="button"
                onClick={() => setPhotoLightbox(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh]">
              <AuthComplaintImage
                src={photoLightbox.url}
                alt={photoLightbox.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {activeCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setActiveCardModal(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{modalTitle}</h3>
              <button
                type="button"
                onClick={() => setActiveCardModal(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-3">
              {modalItems.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No citizen complaints in this category.
                </p>
              ) : (
                modalItems.map((c) => (
                  <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-900">{c.citizen_name}</p>
                        <div className="flex flex-wrap items-center gap-3 text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5" />
                            <span>{c.citizen_phone || 'Not provided'}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-blue-700" />
                            <span>
                              {c.ward_number ? `Ward ${c.ward_number}: ${c.ward_name || ''}` : 'Ward not specified'}
                            </span>
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadge(c.status)}`}>
                          {c.status.replace(/_/g, ' ')}
                        </span>
                        {!isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCardModal(null);
                              setEditing(c);
                              setNewStatus(c.status === 'OPEN' ? 'IN_PROGRESS' : c.status);
                              setResolutionNotes(c.resolution_notes || '');
                            }}
                            className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-bold"
                          >
                            Update
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span><strong>Category:</strong> {c.category.replace(/_/g, ' ')}</span>
                      <span><strong>Rating:</strong> {typeof c.rating === 'number' ? `${c.rating}/5 ★` : '-'}</span>
                      <span><strong>Submitted:</strong> {new Date(c.created_at).toLocaleString()}</span>
                    </div>

                    <p className="text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5">
                      {c.description}
                    </p>

                    {c.resolution_notes && (
                      <p className="text-emerald-800 text-[11px]">
                        <strong>Resolution:</strong> {c.resolution_notes}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveCardModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Complaint Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Citizen Review / Complaint</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitNew} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Citizen Name</label>
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone (optional)</label>
                <input
                  type="text"
                  value={citizenPhone}
                  onChange={(e) => setCitizenPhone(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ward</label>
                  <select
                    value={wardId}
                    onChange={(e) => setWardId(e.target.value)}
                    className="w-full px-3 py-1.5 border rounded"
                  >
                    <option value="">Select Ward</option>
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        Ward {w.ward_number}: {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-1.5 border rounded"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rating</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRating(n)} className="p-1">
                      <Star
                        className={`w-5 h-5 ${
                          n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Review / Complaint Details</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-3 py-1.5 bg-slate-100 rounded font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-blue-700 text-white rounded font-bold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Status Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Update Complaint Status</h3>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateStatus} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED')}
                  className="w-full px-3 py-1.5 border rounded"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Resolution / Action Notes</label>
                <textarea
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded"
                  placeholder="Add update or resolution remarks..."
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3 py-1.5 bg-slate-100 rounded font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-4 py-1.5 bg-blue-700 text-white rounded font-bold disabled:opacity-50"
                >
                  {updating ? 'Saving...' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
