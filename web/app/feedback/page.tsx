'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { MessageSquareWarning, Star, CheckCircle2, ArrowLeft } from 'lucide-react';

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
  const [wards, setWards] = useState<any[]>([]);
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [wardId, setWardId] = useState('');
  const [category, setCategory] = useState('CLEANLINESS');
  const [rating, setRating] = useState<number>(5);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.complaints.listWardsPublic().then((list) => setWards(list || [])).catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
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
      setSubmitted(true);
      setCitizenName('');
      setCitizenPhone('');
      setWardId('');
      setDescription('');
      setRating(5);
    } catch (err: any) {
      setError(err.message || 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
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
              <h1 className="text-lg font-bold text-slate-900">Citizen Review &amp; Complaint</h1>
              <p className="text-xs text-slate-600">Sangli Miraj Kupwad Municipal Corporation</p>
            </div>
          </div>
          <Link href="/login" className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Login</span>
          </Link>
        </div>

        {submitted ? (
          <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="font-bold text-emerald-900">Thank you for your feedback!</h2>
            <p className="text-xs text-emerald-800">
              Your review/complaint has been submitted to SMKC officials for review.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-bold"
            >
              Submit Another
            </button>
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
              <label className="block font-bold text-slate-700 mb-1">Phone Number (optional)</label>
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
            <div>
              <label className="block font-bold text-slate-700 mb-1">Service Rating</label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} className="p-1">
                    <Star
                      className={`w-6 h-6 ${
                        n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Review / Complaint *</label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                placeholder="Describe your feedback or municipal issue..."
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Citizen Review / Complaint'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
