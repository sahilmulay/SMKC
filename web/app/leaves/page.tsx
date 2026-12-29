'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { CalendarOff, Plus, Trash2 } from 'lucide-react';

export default function LeavesAndHolidaysPage() {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [holidayDate, setHolidayDate] = useState('');
  const [holidayTitle, setHolidayTitle] = useState('');

  const [employeeId, setEmployeeId] = useState('');
  const [leaveDate, setLeaveDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveType, setLeaveType] = useState('CASUAL');
  const [reason, setReason] = useState('');

  const loadAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const [h, l, e] = await Promise.all([
        api.leaves.listHolidays(),
        api.leaves.list(),
        api.employees.list(),
      ]);
      setHolidays(h || []);
      setLeaves(l || []);
      setEmployees(e || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load leave and holiday records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayDate || !holidayTitle.trim()) return;
    try {
      await api.leaves.addHoliday({ holidayDate, title: holidayTitle.trim() });
      setHolidayDate('');
      setHolidayTitle('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to add holiday');
    }
  };

  const handleAddLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !leaveDate) return;
    try {
      await api.leaves.create({
        employeeId,
        leaveDate,
        leaveType,
        reason: reason.trim() || undefined,
        status: 'APPROVED',
      });
      setReason('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to record leave');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CalendarOff className="w-5 h-5 text-blue-700" />
            <span>Leaves &amp; Public Holidays</span>
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Staff on approved leave, public holidays, or Sunday weekly offs are excluded from Absent Today.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Public Holidays */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Public Holidays</h2>
          <form onSubmit={handleAddHoliday} className="flex flex-wrap gap-2 text-xs">
            <input
              type="date"
              required
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              required
              value={holidayTitle}
              onChange={(e) => setHolidayTitle(e.target.value)}
              placeholder="Holiday title (e.g. Republic Day)"
              className="flex-1 min-w-[160px] px-3 py-2 border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-blue-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          {loading ? (
            <p className="text-xs text-slate-500">Loading...</p>
          ) : holidays.length === 0 ? (
            <p className="text-xs text-slate-500">No public holidays configured.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {holidays.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-900 mr-2">{h.holiday_date}</span>
                    <span className="text-slate-700">{h.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => api.leaves.deleteHoliday(h.id).then(loadAll)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Employee Leaves */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Record Approved Leave</h2>
          <form onSubmit={handleAddLeave} className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Select Employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={leaveDate}
              onChange={(e) => setLeaveDate(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="CASUAL">Casual Leave</option>
              <option value="SICK">Sick Leave</option>
              <option value="EARNED">Earned Leave</option>
              <option value="DUTY_OFF">Duty Off</option>
            </select>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (optional)"
              className="px-3 py-2 border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2 bg-blue-700 text-white rounded-lg font-bold"
            >
              Save Leave Record
            </button>
          </form>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {leaves.map((l) => (
              <div key={l.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {l.employee_name} ({l.employee_code})
                  </p>
                  <p className="text-slate-600">
                    {l.leave_date} • {l.leave_type}
                    {l.reason ? ` • ${l.reason}` : ''}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                  {l.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
