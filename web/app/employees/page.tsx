'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import { useLanguage } from '@/lib/i18n';
import { AuthAttendancePhoto } from '@/components/AuthAttendancePhoto';
import {
  Users,
  UserPlus,
  ArrowRightLeft,
  Search,
  History,
  CheckCircle,
  XCircle,
  AlertCircle,
  X,
  Camera,
  LogOut,
} from 'lucide-react';

export default function EmployeesPage() {
  const { hasRole } = useAuth();
  const isSuperAdmin = hasRole('SUPER_ADMIN', 'ADMIN');
  const { t } = useLanguage();
  const [employees, setEmployees] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; label: string } | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<any | null>(null);
  const [assignmentHistory, setAssignmentHistory] = useState<any[]>([]);

  const handleOpenAttendance = async (emp: any) => {
    setSelectedEmployee(emp);
    setShowAttendanceModal(true);
    setLoadingAttendance(true);
    try {
      const records = await api.attendance.getHistory({ employeeId: emp.id });
      setAttendanceRecords(records || []);
    } catch {
      setAttendanceRecords([]);
    } finally {
      setLoadingAttendance(false);
    }
  };

  // Create Employee Form State
  const [createForm, setCreateForm] = useState({
    username: '',
    email: '',
    password: '',
    employeeCode: '',
    firstName: '',
    lastName: '',
    designation: '',
    departmentId: '',
    wardId: '',
    phone: '',
  });

  // Transfer Ward Form State
  const [transferWardId, setTransferWardId] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [forcingLogoutAll, setForcingLogoutAll] = useState(false);

  const handleForceLogout = async (emp: any) => {
    setUnlockNotice(null);
    setUnlockingId(emp.id);
    try {
      await api.employees.forceLogout(emp.id);
      setUnlockNotice(`Cleared active device session for ${emp.full_name} (${emp.employee_code}).`);
    } catch (err: any) {
      setUnlockNotice(err.message || 'Unable to unlock device session.');
    } finally {
      setUnlockingId(null);
    }
  };

  const handleForceLogoutAll = async () => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        'Testing Action: Log out all Supervisors and Field Employees across all devices? Your Super Admin session will remain active.'
      )
    ) {
      return;
    }
    setUnlockNotice(null);
    setForcingLogoutAll(true);
    try {
      const result = await api.employees.forceLogoutAll();
      const count = result?.revokedCount ?? 0;
      setUnlockNotice(
        `Testing: Logged out all supervisors and field employees (${count} active session${count === 1 ? '' : 's'} cleared).`
      );
    } catch (err: any) {
      setUnlockNotice(err.message || 'Unable to log out all staff sessions.');
    } finally {
      setForcingLogoutAll(false);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [empList, wardList, deptList] = await Promise.all([
        api.employees.list({
          departmentId: selectedDept || undefined,
          wardId: selectedWard || undefined,
        }),
        api.wards.list(),
        api.departments.list(),
      ]);
      setEmployees(
        isSuperAdmin
          ? (empList || []).filter((e: any) => e.is_supervisor === 1)
          : empList || []
      );
      setWards(wardList || []);
      setDepartments(deptList || []);
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load employee directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedDept, selectedWard]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await api.employees.create(createForm);
      setShowCreateModal(false);
      setCreateForm({
        username: '',
        email: '',
        password: '',
        employeeCode: '',
        firstName: '',
        lastName: '',
        designation: '',
        departmentId: '',
        wardId: '',
        phone: '',
      });
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to create employee');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await api.employees.transferWard(selectedEmployee.id, transferWardId, transferNotes);
      setShowTransferModal(false);
      setSelectedEmployee(null);
      setTransferWardId('');
      setTransferNotes('');
      fetchData();
    } catch (err: any) {
      setFormError(err.message || 'Ward transfer failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenHistory = async (emp: any) => {
    setSelectedEmployee(emp);
    setShowHistoryModal(true);
    try {
      const history = await api.employees.getHistory(emp.id);
      setAssignmentHistory(history || []);
    } catch (err) {
      console.error('Failed to fetch assignment history', err);
    }
  };

  const filteredEmployees = employees.filter((e) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.full_name?.toLowerCase().includes(q) ||
      e.employee_code?.toLowerCase().includes(q) ||
      e.designation?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-7xl mx-auto bg-white">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-700" />
            <span>{t('employeesTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">{t('employeesSubtitle')}</p>
        </div>

        {hasRole('SUPER_ADMIN') && (
          <button
            type="button"
            disabled={forcingLogoutAll}
            onClick={handleForceLogoutAll}
            title="Testing only: revokes active sessions for all supervisors and field employees"
            className="flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{forcingLogoutAll ? 'Logging Out Staff...' : 'Logout All Staff (Testing)'}</span>
          </button>
        )}

        {hasRole('DEPARTMENT_OFFICER') && !isSuperAdmin && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('addEmployee')}</span>
          </button>
        )}
      </div>

      {/* Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by name, code, designation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div>
          <select
            value={selectedWard}
            onChange={(e) => setSelectedWard(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Permanent Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                Ward {w.ward_number}: {w.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} - {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button onClick={fetchData} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      {unlockNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-medium">
          <span>{unlockNotice}</span>
          <button
            type="button"
            onClick={() => setUnlockNotice(null)}
            className="text-emerald-700 font-bold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Employee Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full min-w-[720px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Designation</th>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Permanent Ward</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  Loading employee records...
                </td>
              </tr>
            ) : filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No municipal employees matched the selected filters.
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50 transition">
                  <td className="py-3 px-4">
                    <p className="font-bold text-slate-900">{emp.full_name}</p>
                    <p className="text-[11px] text-slate-500">{emp.employee_code} • {emp.phone}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{emp.designation}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                      {emp.department_name}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-sky-700">
                      Ward {emp.ward_number || '-'}: {emp.ward_name || 'Unassigned'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        emp.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {emp.status === 'ACTIVE' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      <span>{emp.status}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      onClick={() => handleOpenAttendance(emp)}
                      title="View Attendance & Selfies"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded transition font-semibold"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Selfies</span>
                    </button>
                    <button
                      onClick={() => handleOpenHistory(emp)}
                      title="Assignment History"
                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition font-medium"
                    >
                      History
                    </button>
                    {hasRole('SUPER_ADMIN') && (
          <button
            type="button"
            disabled={forcingLogoutAll}
            onClick={handleForceLogoutAll}
            title="Testing only: revokes active sessions for all supervisors and field employees"
            className="flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{forcingLogoutAll ? 'Logging Out Staff...' : 'Logout All Staff (Testing)'}</span>
          </button>
        )}

        {hasRole('DEPARTMENT_OFFICER') && !isSuperAdmin && (
                      <button
                        onClick={() => {
                          setSelectedEmployee(emp);
                          setShowTransferModal(true);
                        }}
                        className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded border border-sky-200 transition font-medium"
                      >
                        Transfer Ward
                      </button>
                    )}
                    {hasRole('SUPER_ADMIN', 'ADMIN') && (
                      <button
                        type="button"
                        disabled={unlockingId === emp.id}
                        onClick={() => handleForceLogout(emp)}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded border border-amber-200 transition font-medium disabled:opacity-50"
                      >
                        {unlockingId === emp.id ? 'Unlocking...' : 'Unlock Device'}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Employee Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Add New Municipal Employee</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">First Name</label>
                  <input
                    type="text"
                    required
                    value={createForm.firstName}
                    onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Last Name</label>
                  <input
                    type="text"
                    required
                    value={createForm.lastName}
                    onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SMKC-SWM-0808"
                    value={createForm.employeeCode}
                    onChange={(e) => setCreateForm({ ...createForm, employeeCode: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sanitary Supervisor"
                    value={createForm.designation}
                    onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    required
                    value={createForm.departmentId}
                    onChange={(e) => setCreateForm({ ...createForm, departmentId: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500 cursor-pointer"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Permanent Ward</label>
                  <select
                    required
                    value={createForm.wardId}
                    onChange={(e) => setCreateForm({ ...createForm, wardId: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500 cursor-pointer"
                  >
                    <option value="">Select Ward</option>
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>Ward {w.ward_number}: {w.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 9822001122"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Email</label>
                  <input
                    type="email"
                    required
                    placeholder="name@smkc.gov.in"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Portal Username</label>
                  <input
                    type="text"
                    required
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Registering...' : 'Register Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Ward Modal */}
      {showTransferModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-sky-600" />
                <span>Permanent Ward Transfer</span>
              </h3>
              <button onClick={() => setShowTransferModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border rounded text-xs space-y-1">
              <p><strong>Employee:</strong> {selectedEmployee.full_name} ({selectedEmployee.employee_code})</p>
              <p><strong>Current Active Ward:</strong> Ward {selectedEmployee.ward_number}: {selectedEmployee.ward_name}</p>
            </div>

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleTransferSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Permanent Ward</label>
                <select
                  required
                  value={transferWardId}
                  onChange={(e) => setTransferWardId(e.target.value)}
                  className="w-full px-3 py-2 border rounded focus:border-sky-500 cursor-pointer"
                >
                  <option value="">Select Target Ward</option>
                  {wards
                    .filter((w) => w.id !== selectedEmployee.ward_id)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        Ward {w.ward_number}: {w.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Transfer Notes / Justification</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Administrative re-deployment order #SMKC/2026/SWM/71"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full px-3 py-2 border rounded focus:border-sky-500"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Executing Transfer...' : 'Confirm Permanent Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assignment History Modal */}
      {showHistoryModal && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <History className="w-5 h-5 text-sky-600" />
                <span>Ward Assignment History</span>
              </h3>
              <button onClick={() => setShowHistoryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 font-semibold">
              {selectedEmployee.full_name} ({selectedEmployee.employee_code})
            </p>

            <div className="divide-y max-h-64 overflow-y-auto border rounded text-xs">
              {assignmentHistory.map((h) => (
                <div key={h.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      Ward {h.ward_number}: {h.ward_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        h.is_active === 1
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {h.is_active === 1 ? 'CURRENT ACTIVE' : 'HISTORICAL'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    From: {new Date(h.effective_from).toLocaleDateString()} {h.effective_to ? `to ${new Date(h.effective_to).toLocaleDateString()}` : 'to Present'}
                  </p>
                  <p className="text-[11px] text-slate-600 italic">Notes: {h.notes || 'None'}</p>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Employee Attendance & Selfies Modal */}
      {showAttendanceModal && selectedEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setShowAttendanceModal(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Attendance &amp; Selfies — {selectedEmployee.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedEmployee.employee_code} • Ward {selectedEmployee.ward_number || '-'}: {selectedEmployee.ward_name || 'Unassigned'}
                </p>
              </div>
              <button
                onClick={() => setShowAttendanceModal(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {loadingAttendance ? (
                <p className="text-xs text-slate-500 text-center py-8">Loading attendance records...</p>
              ) : attendanceRecords.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No attendance check-ins recorded yet for this employee.
                </p>
              ) : (
                attendanceRecords.map((rec) => (
                  <div key={rec.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900">{rec.attendance_date}</span>
                        <span className="ml-2 text-slate-600">
                          Check-In: {rec.check_in_time ? new Date(rec.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '-'} • Check-Out: {rec.check_out_time ? new Date(rec.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : 'ACTIVE'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {rec.punctuality_status && (
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              rec.punctuality_status === 'LATE'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {rec.punctuality_status === 'LATE'
                              ? `LATE (${rec.late_minutes || 0}m)`
                              : 'ON TIME'}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                          {rec.check_in_status || 'PENDING'}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      GPS: {rec.check_in_lat?.toFixed?.(5) ?? rec.check_in_lat}, {rec.check_in_lng?.toFixed?.(5) ?? rec.check_in_lng} (±{Math.round(rec.check_in_accuracy || 0)}m)
                      {rec.total_duty_minutes ? ` • Duty: ${rec.total_duty_minutes} mins` : ''}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <AuthAttendancePhoto
                        fileName={rec.check_in_photo_path}
                        label="Check-In Selfie"
                        onPreview={(url, label) => setLightboxPhoto({ url, label })}
                      />
                      <AuthAttendancePhoto
                        fileName={rec.check_out_photo_path}
                        label="Check-Out Selfie"
                        onPreview={(url, label) => setLightboxPhoto({ url, label })}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowAttendanceModal(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Selfie Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="max-w-xl w-full bg-white rounded-xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-2.5 border-b flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">{lightboxPhoto.label}</span>
              <button onClick={() => setLightboxPhoto(null)} className="text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={lightboxPhoto.url} alt={lightboxPhoto.label} className="w-full max-h-[75vh] object-contain bg-slate-900" />
          </div>
        </div>
      )}
    </div>
  );
}
