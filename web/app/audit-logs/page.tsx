'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { ScrollText, RefreshCw } from 'lucide-react';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.auditLogs.list({
        limit: 100,
        action: actionFilter || undefined,
      });
      setLogs(data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-blue-700" />
            <span>Audit Log Viewer</span>
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Security, attendance, geofence, and anti-spoofing audit trail.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
          >
            <option value="">All Actions</option>
            <option value="ATTENDANCE_CHECK_IN">ATTENDANCE_CHECK_IN</option>
            <option value="ATTENDANCE_CHECK_OUT">ATTENDANCE_CHECK_OUT</option>
            <option value="SPOOFING_MOCK_GPS_DETECTED">SPOOFING_MOCK_GPS_DETECTED</option>
            <option value="GEOFENCE_EVENT_REVIEWED">GEOFENCE_EVENT_REVIEWED</option>
          </select>
          <button
            type="button"
            onClick={loadLogs}
            className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 font-medium">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-bold">Time</th>
                <th className="px-4 py-3 font-bold">Action</th>
                <th className="px-4 py-3 font-bold">User</th>
                <th className="px-4 py-3 font-bold">Entity</th>
                <th className="px-4 py-3 font-bold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Loading audit logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No audit log entries found.
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          row.action === 'SPOOFING_MOCK_GPS_DETECTED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-blue-50 text-blue-800'
                        }`}
                      >
                        {row.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">
                      {row.full_name || row.username || row.user_id || 'System'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {row.entity_type}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 max-w-md truncate">
                      {row.new_values || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
