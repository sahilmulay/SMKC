'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function AuthAttendancePhoto({
  fileName,
  label,
  onPreview,
}: {
  fileName?: string | null;
  label: string;
  onPreview?: (url: string, label: string) => void;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!fileName) {
      setObjectUrl(null);
      setFailed(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('smkc_access_token') : null;

    fetch(api.attendance.photoUrl(fileName), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Photo unavailable');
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
  }, [fileName]);

  if (!fileName) {
    return (
      <div className="h-28 w-full rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-[11px] text-slate-400">
        No {label} photo
      </div>
    );
  }

  if (failed) {
    return (
      <div className="h-28 w-full rounded-lg border border-rose-200 bg-rose-50 flex items-center justify-center text-[11px] text-rose-700">
        Photo unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className="h-28 w-full rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-[11px] text-slate-500">
        Loading {label}...
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onPreview?.(objectUrl, label)}
      className="block w-full rounded-lg overflow-hidden border border-slate-200 hover:border-blue-600 transition text-left"
    >
      <img
        src={objectUrl}
        alt={label}
        className="h-28 w-full object-cover"
      />
      <div className="px-2 py-1 text-[10px] font-bold text-slate-700 bg-slate-50 text-center">
        {label} (click to enlarge)
      </div>
    </button>
  );
}
