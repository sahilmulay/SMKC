'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Filter,
  Calendar,
  Layers,
  Building2,
  RefreshCw,
} from 'lucide-react';

export default function ReportsPage() {
  const [wards, setWards] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [selectedDept, setSelectedDept] = useState('');

  const fetchMasterData = async () => {
    try {
      const [wardList, deptList] = await Promise.all([
        api.wards.list(),
        api.departments.list(),
      ]);
      setWards(wardList || []);
      setDepartments(deptList || []);
    } catch (err) {
      console.error('Failed to load filter options', err);
    }
  };

  const fetchPreview = async () => {
    try {
      setLoading(true);
      const res = await api.request('/reports/attendance?' + new URLSearchParams({
        startDate,
        endDate,
        wardId: selectedWard,
        departmentId: selectedDept,
      } as any).toString());
      setPreviewData(res.data || []);
    } catch (err) {
      console.error('Failed to load report preview', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterData();
    fetchPreview();
  }, []);

  const handleDownloadPdf = () => {
    const url = api.reports.getPdfDownloadUrl({
      startDate,
      endDate,
      wardId: selectedWard,
      departmentId: selectedDept,
    });
    window.open(url, '_blank');
  };

  const handleDownloadExcel = () => {
    const url = api.reports.getExcelDownloadUrl({
      startDate,
      endDate,
      wardId: selectedWard,
      departmentId: selectedDept,
    });
    window.open(url, '_blank');
  };

  const handleDownloadViolationsPdf = () => {
    const url = api.reports.getViolationsPdfUrl({
      startDate,
      endDate,
      wardId: selectedWard,
      departmentId: selectedDept,
    });
    window.open(url, '_blank');
  };

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-sky-600" />
            <span>Audited Municipal Attendance & Field Reports</span>
          </h1>
          <p className="text-xs text-slate-500">
            Export certified SMKC PDF documents and multi-worksheet Excel workbooks
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadPdf}
            className="flex items-center gap-2 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <FileText className="w-4 h-4" />
            <span>Export Attendance PDF</span>
          </button>

          <button
            onClick={handleDownloadExcel}
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel (.xlsx)</span>
          </button>

          <button
            onClick={handleDownloadViolationsPdf}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <FileText className="w-4 h-4 text-rose-400" />
            <span>Violations PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Options */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Municipal Ward</label>
          <select
            value={selectedWard}
            onChange={(e) => setSelectedWard(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                Ward {w.ward_number}: {w.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={fetchPreview}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg text-xs font-semibold border border-sky-200 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Apply Filters to Preview</span>
        </button>
      </div>

      {/* Preview Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
          <h3 className="font-bold text-xs uppercase text-slate-700 tracking-wider">
            Report Preview ({previewData.length} Records)
          </h3>
          <span className="text-xs text-slate-500">
            Exporting will generate complete certified records matching this view
          </span>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100/75 border-b text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-2.5 px-4">Date</th>
              <th className="py-2.5 px-4">Employee</th>
              <th className="py-2.5 px-4">Department</th>
              <th className="py-2.5 px-4">Ward</th>
              <th className="py-2.5 px-4">Check-In</th>
              <th className="py-2.5 px-4">Check-Out</th>
              <th className="py-2.5 px-4">Duty Hours</th>
              <th className="py-2.5 px-4">Geofence Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">Loading preview...</td>
              </tr>
            ) : previewData.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">No records match criteria.</td>
              </tr>
            ) : (
              previewData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 transition">
                  <td className="py-2.5 px-4 font-mono">{row.attendance_date}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{row.employee_name} ({row.employee_code})</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.department_name}</td>
                  <td className="py-2.5 px-4 font-semibold text-sky-700">Ward {row.ward_number}</td>
                  <td className="py-2.5 px-4">{row.check_in_time ? new Date(row.check_in_time).toLocaleTimeString() : '-'}</td>
                  <td className="py-2.5 px-4">{row.check_out_time ? new Date(row.check_out_time).toLocaleTimeString() : 'ACTIVE'}</td>
                  <td className="py-2.5 px-4">{row.total_duty_minutes ? `${(row.total_duty_minutes / 60).toFixed(1)} hrs` : '-'}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        row.check_in_status === 'INSIDE_WARD'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {row.check_in_status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
