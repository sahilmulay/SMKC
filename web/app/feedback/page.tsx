'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  MessageSquareWarning,
  Star,
  CheckCircle2,
  ArrowLeft,
  MapPin,
  Search,
  Camera,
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
  const [mode, setMode] = useState<'submit' | 'track'>('submit');
  const [wards, setWards] = useState<any[]>([]);
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [wardId, setWardId] = useState('');
  const [category, setCategory] = useState('CLEANLINESS');
  const [rating, setRating] = useState<number>(5);
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectingWard, setDetectingWard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ticket tracker state
  const [ticketQuery, setTicketQuery] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedTicket, setTrackedTicket] = useState<any | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  useEffect(() => {
    api.complaints.listWardsPublic().then((list) => setWards(list || [])).catch(() => {});
  }, []);

  const handleDetectWard = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setDetectingWard(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setGpsCoords({ lat, lng });
          const res = await api.complaints.detectWardPublic(lat, lng);
          if (res.detected && res.ward) {
            setWardId(res.ward.id);
          } else {
            setError('Your GPS location is outside mapped ward boundaries. Please select your ward manually.');
          }
        } catch (err: any) {
          setError(err.message || 'Unable to detect ward from GPS.');
        } finally {
          setDetectingWard(false);
        }
      },
      () => {
        setDetectingWard(false);
        setError('Unable to read GPS location. Allow location access or select ward manually.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.complaints.create({
        citizenName,
        citizenPhone: citizenPhone || undefined,
        wardId: wardId || undefined,
        category,
        rating,
        description,
        photoFile,
        latitude: gpsCoords?.lat ?? null,
        longitude: gpsCoords?.lng ?? null,
      });
      setSubmittedTicket(created?.ticket_code || created?.id || 'SUBMITTED');
      setCitizenName('');
      setCitizenPhone('');
      setWardId('');
      setDescription('');
      setPhotoFile(null);
      setRating(5);
    } catch (err: any) {
      setError(err.message || 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketQuery.trim()) return;
    setTrackingLoading(true);
    setTrackError(null);
    setTrackedTicket(null);
    try {
      const data = await api.complaints.trackTicketPublic(ticketQuery.trim());
      setTrackedTicket(data);
    } catch (err: any) {
      setTrackError(err.message || 'Ticket not found.');
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f7f9]">
      <div className="civic-accent-line" />
      <main className="flex-1 flex items-start justify-center p-4 sm:p-8">
        <div className="max-w-2xl w-full modern-card overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <img
                src="/images/smkc-logo.jpg"
                alt="Sangli Miraj Kupwad Municipal Corporation Logo"
                className="w-11 h-11 object-contain rounded-full border border-slate-200 p-0.5 shrink-0"
              />
              <div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                  Citizen Review &amp; Complaint
                </h1>
                <p className="text-xs text-slate-500">
                  Sangli Miraj Kupwad Municipal Corporation
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="text-xs font-semibold text-[#0f2f4f] bg-[#eef3f8] hover:bg-[#dfe9f2] px-3 py-1.5 rounded-xl inline-flex items-center gap-1 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Login</span>
            </Link>
          </div>
          <div className="p-6 space-y-5">

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('submit')}
            className={`py-2 text-xs font-bold rounded-md ${
              mode === 'submit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Submit Complaint
          </button>
          <button
            type="button"
            onClick={() => setMode('track')}
            className={`py-2 text-xs font-bold rounded-md ${
              mode === 'track' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Track Ticket Status
          </button>
        </div>

        {mode === 'track' ? (
          <div className="space-y-4">
            <form onSubmit={handleTrackTicket} className="flex gap-2">
              <input
                type="text"
                value={ticketQuery}
                onChange={(e) => setTicketQuery(e.target.value)}
                placeholder="Enter Ticket ID (e.g. SMKC-20261229-A1B2)"
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{trackingLoading ? 'Checking...' : 'Track'}</span>
              </button>
            </form>

            {trackError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 font-medium">
                {trackError}
              </div>
            )}

            {trackedTicket && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900">{trackedTicket.ticket_code}</span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                    {trackedTicket.status}
                  </span>
                </div>
                <p className="text-slate-700">
                  <strong>Category:</strong> {trackedTicket.category}
                  {trackedTicket.ward_number ? ` • Ward ${trackedTicket.ward_number}` : ''}
                </p>
                {trackedTicket.resolution_notes && (
                  <p className="text-emerald-800 bg-emerald-50 p-2 rounded border border-emerald-200">
                    <strong>Official Note:</strong> {trackedTicket.resolution_notes}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : submittedTicket ? (
          <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="font-bold text-emerald-900">Thank you for your feedback!</h2>
            <p className="text-xs text-emerald-800">
              Your Ticket ID is <strong className="font-mono">{submittedTicket}</strong>. Save it to track resolution status.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTicketQuery(submittedTicket);
                  setSubmittedTicket(null);
                  setMode('track');
                }}
                className="px-4 py-2 bg-white border border-emerald-300 text-emerald-800 rounded-lg text-xs font-bold"
              >
                Track Ticket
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone (optional)</label>
                <input
                  type="tel"
                  value={citizenPhone}
                  onChange={(e) => setCitizenPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Municipal Ward</label>
                  <button
                    type="button"
                    onClick={handleDetectWard}
                    disabled={detectingWard}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{detectingWard ? 'Detecting...' : 'Auto-detect GPS'}</span>
                  </button>
                </div>
                <select
                  value={wardId}
                  onChange={(e) => setWardId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Ward (Optional)</option>
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ward {w.ward_number} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Service Rating</label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className="p-1"
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        n <= rating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Issue Description or Review *
              </label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the cleanliness, garbage, water, or service feedback..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Attach Photo (optional)
              </label>
              <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <Camera className="w-4 h-4 text-slate-500" />
                <span className="text-slate-700 truncate">
                  {photoFile ? photoFile.name : 'Choose a photo (JPEG, PNG, WebP)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white font-semibold text-sm transition shadow-sm"
            >
              {submitting ? 'Submitting...' : 'Submit Review / Complaint'}
            </button>
          </form>
        )}
          </div>
        </div>
      </main>
    </div>
  );
}
