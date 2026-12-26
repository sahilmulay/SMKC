'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Camera, RefreshCw, Search, MapPin, Clock, CheckCircle2, Hourglass, X } from 'lucide-react';
import { api } from '@/lib/api';

interface TaskWorkLog {
  id: string;
  employee_id: string;
  ward_id: string | null;
  task_title: string;
  task_notes: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  before_photo_path: string;
  before_lat: number;
  before_lng: number;
  before_accuracy: number | null;
  before_captured_at: string;
  after_photo_path: string | null;
  after_lat: number | null;
  after_lng: number | null;
  after_accuracy: number | null;
  after_captured_at: string | null;
  after_notes: string | null;
  employee_code?: string;
  employee_name?: string;
  designation?: string;
  department_name?: string;
  ward_number?: number | null;
  ward_name?: string | null;
}

function AuthTaskImage({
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
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('smkc_access_token') : null;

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
        Image unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return <div className="w-full h-full animate-pulse bg-slate-200" />;
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}

export default function WorkPhotosPage() {
  const [tasks, setTasks] = useState<TaskWorkLog[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lightbox, setLightbox] = useState<{ title: string; url: string; meta: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [tasksData, wardsData] = await Promise.all([
        api.tasks.list({
          wardId: selectedWard || undefined,
          status: statusFilter || undefined,
        }),
        api.wards.list().catch(() => []),
      ]);
      setTasks(Array.isArray(tasksData) ? tasksData : []);
      if (Array.isArray(wardsData)) setWards(wardsData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load Before & After task photos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedWard, statusFilter]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => {
      return (
        (t.task_title || '').toLowerCase().includes(q) ||
        (t.employee_name || '').toLowerCase().includes(q) ||
        (t.employee_code || '').toLowerCase().includes(q) ||
        (t.ward_name || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, searchQuery]);

  const formatTime = (iso?: string | null) => {
    if (!iso) return '--';
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Camera className="w-6 h-6 text-blue-700" />
            Before &amp; After Work Photos
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live camera cleaning and field task photographs — visible only to the assigned Ward Supervisor, Admin, and Super Admin.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Gallery
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search task, employee, code..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={selectedWard}
          onChange={(e) => setSelectedWard(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
        >
          <option value="">All Wards</option>
          {wards.map((w) => (
            <option key={w.id} value={w.id}>
              Ward {w.ward_number} — {w.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
        >
          <option value="">All Statuses</option>
          <option value="IN_PROGRESS">In Progress (Before Only)</option>
          <option value="COMPLETED">Completed (Before &amp; After)</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium">
          {error}
        </div>
      )}

      {!loading && filteredTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Camera className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-700 font-semibold">No task photos found</p>
          <p className="text-slate-500 text-sm mt-1">
            When field staff capture Before &amp; After cleaning photos on the mobile app, they appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredTasks.map((task) => {
            const isCompleted = task.status === 'COMPLETED';
            const beforeUrl = api.tasks.photoUrl(task.before_photo_path);
            const afterUrl = task.after_photo_path ? api.tasks.photoUrl(task.after_photo_path) : null;

            return (
              <div
                key={task.id}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{task.task_title}</h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <span className="font-semibold text-slate-800">{task.employee_name || 'Employee'}</span>{' '}
                      ({task.employee_code || '-'})
                      {task.ward_number ? ` • Ward ${task.ward_number} (${task.ward_name || ''})` : ''}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                      isCompleted
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isCompleted ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                      </>
                    ) : (
                      <>
                        <Hourglass className="w-3.5 h-3.5" /> In Progress
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* BEFORE PHOTO */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          title: `BEFORE — ${task.task_title}`,
                          url: beforeUrl,
                          meta: `${task.employee_name || ''} • ${formatTime(task.before_captured_at)}`,
                        })
                      }
                      className="relative block w-full h-48 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 group"
                    >
                      <AuthTaskImage
                        src={beforeUrl}
                        alt={`Before ${task.task_title}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-blue-700 text-white text-[10px] font-bold">
                        BEFORE
                      </span>
                    </button>
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <p className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {formatTime(task.before_captured_at)}
                      </p>
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {Number(task.before_lat).toFixed(5)},{' '}
                        {Number(task.before_lng).toFixed(5)}
                      </p>
                    </div>
                  </div>

                  {/* AFTER PHOTO */}
                  <div className="space-y-1.5">
                    {afterUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            title: `AFTER — ${task.task_title}`,
                            url: afterUrl,
                            meta: `${task.employee_name || ''} • ${formatTime(task.after_captured_at)}`,
                          })
                        }
                        className="relative block w-full h-48 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 group"
                      >
                        <AuthTaskImage
                          src={afterUrl}
                          alt={`After ${task.task_title}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold">
                          AFTER
                        </span>
                      </button>
                    ) : (
                      <div className="relative flex flex-col items-center justify-center w-full h-48 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-500 text-xs p-3 text-center">
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-500 text-white text-[10px] font-bold">
                          AFTER
                        </span>
                        <Hourglass className="w-6 h-6 text-slate-400 mb-1.5" />
                        Waiting for After-cleaning photo
                      </div>
                    )}
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <p className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />{' '}
                        {task.after_captured_at ? formatTime(task.after_captured_at) : 'Pending'}
                      </p>
                      {task.after_lat != null && task.after_lng != null && (
                        <p className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {Number(task.after_lat).toFixed(5)},{' '}
                          {Number(task.after_lng).toFixed(5)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {(task.task_notes || task.after_notes) && (
                  <div className="pt-2 border-t border-slate-100 text-xs text-slate-700 space-y-1">
                    {task.task_notes && (
                      <p>
                        <span className="font-semibold">Before Note:</span> {task.task_notes}
                      </p>
                    )}
                    {task.after_notes && (
                      <p className="text-emerald-800">
                        <span className="font-semibold">After Note:</span> {task.after_notes}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="bg-slate-900 rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 text-white">
              <div>
                <p className="font-bold text-sm">{lightbox.title}</p>
                <p className="text-xs text-slate-300">{lightbox.meta}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[78vh]">
              <AuthTaskImage
                src={lightbox.url}
                alt={lightbox.title}
                className="max-h-[78vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
