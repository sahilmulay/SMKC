'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';

type Language = 'en' | 'mr' | 'kn';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  Calendar,
  MessageSquareWarning,
  Building2,
} from 'lucide-react';

interface WardAvailability {
  wardId: string;
  wardNumber: number;
  wardName: string;
  status: 'ACTIVE' | 'COMPLETED' | 'NOT_ACTIVE' | 'HOLIDAY';
  activeCount: number;
  completedCount: number;
  activeDepartments: string[];
  lastUpdated: string | null;
}

interface AvailabilityPayload {
  date: string;
  dayStatus: 'WORKING_DAY' | 'WEEKLY_OFF' | 'PUBLIC_HOLIDAY';
  holidayTitle: string | null;
  summary: {
    totalWards: number;
    activeWards: number;
    completedWards: number;
    pendingWards: number;
  };
  departments: Array<{ id: string; code: string; name: string }>;
  wards: WardAvailability[];
}

const LABELS: Record<
  Language,
  {
    title: string;
    subtitle: string;
    privacyNote: string;
    wardsActive: string;
    workingDay: string;
    weeklyOff: string;
    publicHoliday: string;
    searchPlaceholder: string;
    allDepts: string;
    allStatus: string;
    activeOnly: string;
    completedOnly: string;
    pendingOnly: string;
    statusActive: string;
    statusCompleted: string;
    statusPending: string;
    statusHoliday: string;
    staffOnDuty: string;
    shiftsDone: string;
    lastUpdate: string;
    reportIssue: string;
    citizenFeedback: string;
    staffLogin: string;
    refresh: string;
    noWards: string;
  }
> = {
  en: {
    title: 'SMKC Public Service Availability',
    subtitle: 'Controlled Ward-wise Field Service Status — Sangli, Miraj & Kupwad',
    privacyNote:
      'Privacy Protected: Shows aggregated ward service status only. Employee identities, photos, and exact GPS locations are hidden.',
    wardsActive: 'Wards with Active Field Presence',
    workingDay: 'Regular Working Day',
    weeklyOff: 'Sunday Weekly Off',
    publicHoliday: 'SMKC Public Holiday',
    searchPlaceholder: 'Search ward number or area...',
    allDepts: 'All Departments',
    allStatus: 'All Statuses',
    activeOnly: 'Available / Active',
    completedOnly: 'Shift Completed',
    pendingOnly: 'Not Yet Active',
    statusActive: 'Available / Active',
    statusCompleted: 'Shift Completed',
    statusPending: 'Not Yet Active',
    statusHoliday: 'Holiday / Off',
    staffOnDuty: 'staff on duty',
    shiftsDone: 'shift(s) completed today',
    lastUpdate: 'Last update',
    reportIssue: 'Report Issue / Feedback',
    citizenFeedback: 'Citizen Complaints & Review',
    staffLogin: 'Staff Portal Sign In',
    refresh: 'Refresh',
    noWards: 'No wards match your selected filters.',
  },
  mr: {
    title: 'SMKC सार्वजनिक सेवा उपलब्धता',
    subtitle: 'प्रभागनिहाय फील्ड सेवा स्थिती — सांगली, मिरज आणि कुपवाड महानगरपालिका',
    privacyNote:
      'गोपनीयता सुरक्षित: येथे फक्त प्रभागनिहाय एकत्रित सेवा स्थिती दिसते. कर्मचाऱ्यांची नावे, फोटो आणि अचूक GPS लोकेशन गुप्त ठेवले आहेत.',
    wardsActive: 'सक्रिय फील्ड सेवा असलेले प्रभाग',
    workingDay: 'नियमित कामकाजाचा दिवस',
    weeklyOff: 'रविवार साप्ताहिक सुट्टी',
    publicHoliday: 'SMKC सार्वजनिक सुट्टी',
    searchPlaceholder: 'प्रभाग क्रमांक किंवा नाव शोधा...',
    allDepts: 'सर्व विभाग',
    allStatus: 'सर्व स्थिती',
    activeOnly: 'सेवा सुरू / उपलब्ध',
    completedOnly: 'शिफ्ट पूर्ण',
    pendingOnly: 'अद्याप सुरू नाही',
    statusActive: 'उपलब्ध / सुरू',
    statusCompleted: 'शिफ्ट पूर्ण',
    statusPending: 'अद्याप सुरू नाही',
    statusHoliday: 'सुट्टीचा दिवस',
    staffOnDuty: 'कर्मचारी ड्युटीवर',
    shiftsDone: 'शिफ्ट आज पूर्ण',
    lastUpdate: 'शेवटचे अपडेट',
    reportIssue: 'तक्रार / अभिप्राय नोंदवा',
    citizenFeedback: 'नागरिक तक्रार व अभिप्राय',
    staffLogin: 'अधिकारी / कर्मचारी लॉगिन',
    refresh: 'रिफ्रेश',
    noWards: 'निवडलेल्या फिल्टरनुसार प्रभाग आढळले नाहीत.',
  },
  kn: {
    title: 'SMKC ಸಾರ್ವಜನಿಕ ಸೇವಾ ಲಭ್ಯತೆ',
    subtitle: 'ವಾರ್ಡ್-ವಾರು ಕ್ಷೇತ್ರ ಸೇವಾ ಸ್ಥಿತಿ — ಸಾಂಗ್ಲಿ, ಮಿರಜ್ ಮತ್ತು ಕುಪ್ವಾಡ್ ಮಹಾನಗರ ಪಾಲಿಕೆ',
    privacyNote:
      'ಗೌಪ್ಯತೆ ರಕ್ಷಿತ: ವಾರ್ಡ್‌ವಾರು ಒಟ್ಟು ಸೇವಾ ಸ್ಥಿತಿಯನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗುತ್ತದೆ. ಸಿಬ್ಬಂದಿ ಹೆಸರು, ಫೋಟೋ ಮತ್ತು ನಿಖರ GPS ಸ್ಥಳವನ್ನು ಮರೆಮಾಡಲಾಗಿದೆ.',
    wardsActive: 'ಸಕ್ರಿಯ ಕ್ಷೇತ್ರ ಸೇವೆ ಇರುವ ವಾರ್ಡ್‌ಗಳು',
    workingDay: 'ನಿಯಮಿತ ಕೆಲಸದ ದಿನ',
    weeklyOff: 'ಭಾನುವಾರ ವಾರದ ರಜೆ',
    publicHoliday: 'SMKC ಸಾರ್ವಜನಿಕ ರಜೆ',
    searchPlaceholder: 'ವಾರ್ಡ್ ಸಂಖ್ಯೆ ಅಥವಾ ಹೆಸರು ಹುಡುಕಿ...',
    allDepts: 'ಎಲ್ಲಾ ವಿಭಾಗಗಳು',
    allStatus: 'ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು',
    activeOnly: 'ಲಭ್ಯ / ಸಕ್ರಿಯ',
    completedOnly: 'ಶಿಫ್ಟ್ ಪೂರ್ಣ',
    pendingOnly: 'ಇನ್ನೂ ಪ್ರಾರಂಭವಾಗಿಲ್ಲ',
    statusActive: 'ಲಭ್ಯ / ಸಕ್ರಿಯ',
    statusCompleted: 'ಶಿಫ್ಟ್ ಪೂರ್ಣ',
    statusPending: 'ಇನ್ನೂ ಪ್ರಾರಂಭವಾಗಿಲ್ಲ',
    statusHoliday: 'ರಜಾ ದಿನ',
    staffOnDuty: 'ಸಿಬ್ಬಂದಿ ಕರ್ತವ್ಯದಲ್ಲಿ',
    shiftsDone: 'ಶಿಫ್ಟ್ ಇಂದು ಪೂರ್ಣ',
    lastUpdate: 'ಕೊನೆಯ ನವೀಕರಣ',
    reportIssue: 'ಸಮಸ್ಯೆ / ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಿ',
    citizenFeedback: 'ನಾಗರಿಕ ದೂರು ಮತ್ತು ವಿಮರ್ಶೆ',
    staffLogin: 'ಸಿಬ್ಬಂದಿ ಲಾಗಿನ್',
    refresh: 'ರಿಫ್ರೆಶ್',
    noWards: 'ಆಯ್ಕೆ ಮಾಡಿದ ಫಿಲ್ಟರ್‌ಗೆ ಯಾವುದೇ ವಾರ್ಡ್ ಕಂಡುಬಂದಿಲ್ಲ.',
  },
};

export default function PublicAvailabilityPage() {
  const { lang, setLang } = useLanguage();
  const L = LABELS[lang] || LABELS.en;

  const [data, setData] = useState<AvailabilityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'NOT_ACTIVE'>(
    'ALL'
  );
  const [search, setSearch] = useState('');

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.public.getServiceAvailability(departmentId || undefined);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load service availability.');
    } finally {
      setLoading(false);
    }
  }, [departmentId]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  const filteredWards = (data?.wards || []).filter((w) => {
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'NOT_ACTIVE') {
        if (w.status !== 'NOT_ACTIVE' && w.status !== 'HOLIDAY') return false;
      } else if (w.status !== statusFilter) {
        return false;
      }
    }
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(w.wardNumber).includes(q) ||
      `ward ${w.wardNumber}`.includes(q) ||
      w.wardName.toLowerCase().includes(q)
    );
  });

  const dayBadgeText =
    data?.dayStatus === 'PUBLIC_HOLIDAY'
      ? `${L.publicHoliday}${data.holidayTitle ? `: ${data.holidayTitle}` : ''}`
      : data?.dayStatus === 'WEEKLY_OFF'
      ? L.weeklyOff
      : L.workingDay;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/smkc-logo.png"
              alt="SMKC Logo"
              className="w-10 h-10 rounded-full object-contain shrink-0"
            />
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">{L.title}</h1>
              <p className="text-[11px] text-slate-600">{L.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs">
              {(['en', 'mr', 'kn'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    lang === code ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {code === 'en' ? 'English' : code === 'mr' ? 'मराठी' : 'ಕನ್ನಡ'}
                </button>
              ))}
            </div>
            <Link
              href="/feedback"
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageSquareWarning className="w-3.5 h-3.5" />
              <span>{L.citizenFeedback}</span>
            </Link>
            <Link
              href="/login"
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold"
            >
              {L.staffLogin}
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {/* Controlled Privacy Notice */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-blue-900">
          <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <span>{L.privacyNote}</span>
        </div>

        {/* Today's Municipal Status Banner */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Calendar className="w-4 h-4 text-slate-500" />
              <span className="font-bold text-slate-800">{data?.date || '--'}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  data?.dayStatus === 'WORKING_DAY'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {dayBadgeText}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-700">{L.wardsActive}</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-2xl font-extrabold text-emerald-700">
                {data ? `${data.summary.activeWards} / ${data.summary.totalWards}` : '-- / 20'}
              </p>
              <p className="text-[11px] text-slate-500">
                {data ? `${data.summary.completedWards} ${L.statusCompleted}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={loadAvailability}
              disabled={loading}
              className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{L.refresh}</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={L.searchPlaceholder}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-600"
            />
          </div>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800"
          >
            <option value="">{L.allDepts}</option>
            {(data?.departments || []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} - {d.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800"
          >
            <option value="ALL">{L.allStatus}</option>
            <option value="ACTIVE">{L.activeOnly}</option>
            <option value="COMPLETED">{L.completedOnly}</option>
            <option value="NOT_ACTIVE">{L.pendingOnly}</option>
          </select>
        </div>

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
            {error}
          </div>
        )}

        {/* Ward-wise Availability Grid */}
        {!loading && filteredWards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
            {L.noWards}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWards.map((w) => {
              const badge =
                w.status === 'ACTIVE'
                  ? { label: L.statusActive, cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
                  : w.status === 'COMPLETED'
                  ? { label: L.statusCompleted, cls: 'bg-blue-100 text-blue-800 border-blue-200' }
                  : w.status === 'HOLIDAY'
                  ? { label: L.statusHoliday, cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                  : { label: L.statusPending, cls: 'bg-amber-100 text-amber-800 border-amber-200' };

              return (
                <div
                  key={w.wardId}
                  className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900">
                        Ward {w.wardNumber}: {w.wardName}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5 font-medium text-slate-800">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${
                            w.activeCount > 0 ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        <span>
                          {w.activeCount} {L.staffOnDuty}
                          {w.completedCount > 0 ? ` • ${w.completedCount} ${L.shiftsDone}` : ''}
                        </span>
                      </p>

                      {w.activeDepartments.length > 0 && (
                        <p className="flex items-start gap-1.5 text-[11px] text-slate-600">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{w.activeDepartments.join(', ')}</span>
                        </p>
                      )}

                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {L.lastUpdate}:{' '}
                          {w.lastUpdated
                            ? new Date(w.lastUpdated).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })
                            : '--:--'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex justify-end">
                    <Link
                      href="/feedback"
                      className="text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      {L.reportIssue} →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
