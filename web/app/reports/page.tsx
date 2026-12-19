'use client';

import React, { useEffect, useState } from 'react';
import { api, getGeofenceBadgeProps } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';
import { VoiceGuidanceCard } from '@/components/VoiceGuidanceCard';
import {
  FileSpreadsheet,
  FileText,
  Download,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';

export default function ReportsPage() {
  const { t } = useLanguage();
  const [wards, setWards] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err: any) {
      setError(err.message || 'Failed to load filter options.');
    }
  };

  const fetchPreview = async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (selectedWard) params.set('wardId', selectedWard);
      if (selectedDept) params.set('departmentId', selectedDept);
      const qs = params.toString();
      const res = await api.request(`/reports/attendance${qs ? `?${qs}` : ''}`);
      setPreviewData(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load attendance report preview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterData();
    fetchPreview();
  }, []);

  const currentFilters = {
    startDate,
    endDate,
    wardId: selectedWard,
    departmentId: selectedDept,
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloading('pdf');
      setError(null);
      await api.reports.downloadAttendancePdf(currentFilters);
    } catch (err: any) {
      setError(err.message || 'Failed to export attendance PDF.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadExcel = async () => {
    try {
      setDownloading('excel');
      setError(null);
      await api.reports.downloadAttendanceExcel(currentFilters);
    } catch (err: any) {
      setError(err.message || 'Failed to export Excel workbook.');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadViolationsPdf = async () => {
    try {
      setDownloading('violations');
      setError(null);
      await api.reports.downloadViolationsPdf(currentFilters);
    } catch (err: any) {
      setError(err.message || 'Failed to export violations PDF.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-white">
      {/* Draft Boundary Disclaimer */}
      <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-amber-950 text-xs">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          <strong>{t('draftBannerTitle')}:</strong> {t('draftBannerBody')}
        </span>
      </div>

      <VoiceGuidanceCard contextKey="reports" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-blue-700" />
            <span>{t('reportsTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">{t('reportsSubtitle')}</p>
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading !== null}
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold disabled:opacity-50"
          >
            <FileText className="w-4 h-4" />
            <span>{downloading === 'pdf' ? t('loading') : t('exportPdf')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={downloading !== null}
            className="flex items-center gap-2 px-3.5 py-2 bg-green-700 hover:bg-green-800 text-white rounded-lg text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{downloading === 'excel' ? t('loading') : t('exportExcel')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadViolationsPdf}
            disabled={downloading !== null}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 rounded-lg text-xs font-bold disabled:opacity-50"
          >
            <FileText className="w-4 h-4 text-red-700" />
            <span>{downloading === 'violations' ? t('loading') : t('exportViolationsPdf')}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={fetchPreview} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Filter Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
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
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg text-xs font-semibold border border-sky-200 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Apply Filters to Preview</span>
        </button>
      </div>

      {/* Preview Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-xs uppercase text-slate-700 tracking-wider">
            Report Preview ({previewData.length} Records)
          </h3>
          <span className="text-xs text-slate-500">
            Exporting will generate complete certified records matching this view
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs">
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
                previewData.map((row) => {
                  const badge = getGeofenceBadgeProps(row.check_in_status);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50 transition">
                      <td className="py-2.5 px-4 font-mono">{row.attendance_date}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{row.employee_name} ({row.employee_code})</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.department_name}</td>
                      <td className="py-2.5 px-4 font-semibold text-sky-700">Ward {row.ward_number}</td>
                      <td className="py-2.5 px-4">{row.check_in_time ? new Date(row.check_in_time).toLocaleTimeString() : '-'}</td>
                      <td className="py-2.5 px-4">{row.check_out_time ? new Date(row.check_out_time).toLocaleTimeString() : 'ACTIVE'}</td>
                      <td className="py-2.5 px-4">{row.total_duty_minutes ? `${(row.total_duty_minutes / 60).toFixed(1)} hrs` : '-'}</td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
