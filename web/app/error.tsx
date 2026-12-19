'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 bg-white">
      <div className="max-w-md w-full border border-red-300 bg-red-50 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2 text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <h2 className="text-base font-bold">Unable to load page</h2>
        </div>
        <p className="text-xs text-red-900">{error?.message || 'Unexpected error'}</p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    </div>
  );
}
