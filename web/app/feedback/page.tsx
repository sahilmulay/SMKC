'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  MessageSquareWarning,
  CheckCircle2,
  ArrowLeft,
  Search,
  Copy,
  Clock,
  AlertTriangle,
  Camera,
  Upload,
  X,
} from 'lucide-react';

const CATEGORIES = [
  { value: 'CLEANLINESS', label: 'Cleanliness' },
  { value: 'GARBAGE', label: 'Garbage Collection' },
  { value: 'WATER_SUPPLY', label: 'Water Supply' },
  { value: 'ROAD_MAINTENANCE', label: 'Road Maintenance' },
  { value: 'STREET_LIGHT', label: 'Street Lighting' },
  { value: 'STAFF_BEHAVIOR', label: 'Staff Behavior' },
  { value: 'OTHER', label: 'Other' },
];

export default function CitizenFeedbackPage() {
  const [tab, setTab] = useState<'submit' | 'track'>('submit');
  const [wards, setWards] = useState<any[]>([]);
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [wardId, setWardId] = useState('');
  const [citizenAddress, setCitizenAddress] = useState('');
  const [category, setCategory] = useState('CLEANLINESS');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{ ticket: string; dueAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Track complaint state
  const [trackQuery, setTrackQuery] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackResults, setTrackResults] = useState<any[] | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  useEffect(() => {
    api.complaints.listWardsPublic().then((list) => setWards(list || [])).catch(() => {});
    return () => {
      stopCamera();
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setCameraError(null);
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = stream;
        setCameraOpen(true);
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        }, 50);
        return;
      } catch {
        setCameraError('Unable to access live camera in browser. Opening device camera picker...');
      }
    }
    mobileCameraInputRef.current?.click();
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `complaint_live_${Date.now()}.jpg`, { type: 'image/jpeg' });
        handleSelectFile(file);
        stopCamera();
      },
      'image/jpeg',
      0.85
    );
  };

  const handleSelectFile = (file: File | null) => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('citizenName', citizenName);
      if (citizenPhone) form.append('citizenPhone', citizenPhone);
      if (citizenAddress) form.append('citizenAddress', citizenAddress);
      if (wardId) form.append('wardId', wardId);
      form.append('category', category);
      form.append('description', description);
      if (photoFile) form.append('photo', photoFile);

      const created = await api.complaints.create(form);
      setSubmittedTicket({
        ticket: created.ticket_number || created.id,
        dueAt: created.due_at,
      });
      setCitizenName('');
      setCitizenPhone('');
      setCitizenAddress('');
      setWardId('');
      setDescription('');
      handleSelectFile(null);
    } catch (err: any) {
      setError(err.message || 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackQuery.trim()) return;
    setTracking(true);
    setTrackError(null);
    try {
      const data = await api.complaints.track(trackQuery.trim());
      setTrackResults(data || []);
    } catch (err: any) {
      setTrackError(err.message || 'Unable to look up complaint status.');
    } finally {
      setTracking(false);
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'RESOLVED') return 'bg-emerald-100 text-emerald-800';
    if (status === 'IN_PROGRESS') return 'bg-amber-100 text-amber-800';
    return 'bg-rose-100 text-rose-800';
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-lg w-full bg-white rounded-xl border border-slate-300 p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-blue-700 text-white flex items-center justify-center">
              <MessageSquareWarning className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Citizen Complaint Portal</h1>
              <p className="text-xs text-slate-600">Sangli Miraj Kupwad Municipal Corporation</p>
            </div>
          </div>
          <Link href="/login" className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Login</span>
          </Link>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`py-2 rounded-md transition ${
              tab === 'submit' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Submit Complaint
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`py-2 rounded-md transition ${
              tab === 'track' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Track Complaint Status
          </button>
        </div>

        {tab === 'submit' ? (
          submittedTicket ? (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h2 className="font-bold text-emerald-900">Complaint Submitted Successfully!</h2>
              <div className="p-3 bg-white border border-emerald-300 rounded-lg space-y-1">
                <p className="text-[11px] text-slate-500 font-semibold">YOUR TRACKING TICKET NUMBER</p>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-base font-mono font-extrabold text-blue-700">
                    {submittedTicket.ticket}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(submittedTicket.ticket)}
                    className="p-1 rounded hover:bg-slate-100 text-slate-600"
                    title="Copy ticket number"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                {submittedTicket.dueAt && (
                  <p className="text-[11px] text-slate-600">
                    Expected resolution by: {new Date(submittedTicket.dueAt).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTrackQuery(submittedTicket.ticket);
                    setTab('track');
                  }}
                  className="px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold"
                >
                  Track This Ticket
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-bold"
                >
                  Submit Another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 font-medium">
                  {error}
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="Enter your full name"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Phone Number (used for tracking)</label>
                <input
                  type="text"
                  value={citizenPhone}
                  onChange={(e) => setCitizenPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="98XXXXXXXX"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Municipal Ward</label>
                  <select
                    value={wardId}
                    onChange={(e) => setWardId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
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
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Citizen Address (directly below Ward section) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Address / Exact Location</label>
                <input
                  type="text"
                  value={citizenAddress}
                  onChange={(e) => setCitizenAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="House/Lane, Landmark, Area name"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Complaint Details *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="Describe the issue..."
                />
              </div>

              {/* Photo Evidence: Live Camera Capture OR Upload */}
              <div className="space-y-2">
                <label className="block font-bold text-slate-700">Photo of Work / Area (optional)</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={openCamera}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold transition"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture Live Photo</span>
                  </button>
                  <label className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold transition cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                {/* Hidden mobile camera fallback input */}
                <input
                  ref={mobileCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                />

                {cameraError && (
                  <p className="text-[11px] text-amber-700">{cameraError}</p>
                )}

                {photoPreview && (
                  <div className="relative rounded-lg overflow-hidden border border-slate-300">
                    <img src={photoPreview} alt="Complaint preview" className="w-full max-h-48 object-cover" />
                    <button
                      type="button"
                      onClick={() => handleSelectFile(null)}
                      className="absolute top-2 right-2 p-1 rounded-full bg-red-600 text-white hover:bg-red-700"
                      title="Remove photo"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Citizen Complaint'}
              </button>
            </form>
          )
        ) : (
          <div className="space-y-4 text-xs">
            <form onSubmit={handleTrack} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="Enter Ticket # (e.g. SMKC-2026-1234) or Phone"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={tracking}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold disabled:opacity-50"
              >
                {tracking ? '...' : 'Track'}
              </button>
            </form>

            {trackError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 font-medium">
                {trackError}
              </div>
            )}

            {trackResults && (
              trackResults.length === 0 ? (
                <p className="text-center text-slate-500 py-6">
                  No complaints found matching &ldquo;{trackQuery}&rdquo;.
                </p>
              ) : (
                <div className="space-y-3">
                  {trackResults.map((item) => (
                    <div key={item.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-blue-700">
                          {item.ticket_number || item.id.slice(0, 8)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.is_escalated && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px] inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Escalated
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadge(item.status)}`}>
                            {item.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <p className="font-bold text-slate-900">
                        {item.category.replace(/_/g, ' ')}
                        {item.ward_number ? ` • Ward ${item.ward_number} (${item.ward_name || ''})` : ''}
                      </p>
                      {item.citizen_address && (
                        <p className="text-slate-600"><strong>Address:</strong> {item.citizen_address}</p>
                      )}
                      <p className="text-slate-700">{item.description}</p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Submitted: {new Date(item.created_at).toLocaleString()}
                        </span>
                        {item.due_at && item.status !== 'RESOLVED' && (
                          <span>SLA Due: {new Date(item.due_at).toLocaleString()}</span>
                        )}
                      </div>
                      {item.resolution_notes && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900">
                          <strong>Official Update:</strong> {item.resolution_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Live Browser Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Capture Live Photo</span>
              <button type="button" onClick={stopCamera} className="text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <video ref={videoRef} autoPlay playsInline className="w-full bg-black aspect-video object-cover" />
            <div className="p-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={captureFromVideo}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 rounded-lg text-xs font-bold text-white flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>Capture</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
