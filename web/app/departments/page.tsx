'use client';

import React, { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/authContext';
import { useLanguage } from '@/lib/i18n';
import { Building2, Plus, X, AlertCircle, Users, ChevronRight } from 'lucide-react';

export default function DepartmentsPage() {
  const { hasRole } = useAuth();
  const { t } = useLanguage();
  const [departments, setDepartments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedDept, setSelectedDept] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [deptData, empData] = await Promise.all([
        api.departments.list(),
        api.employees.list().catch(() => []),
      ]);
      setDepartments(deptData || []);
      setEmployees(empData || []);
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load municipal departments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  const getDeptMembers = (deptId: string) =>
    employees.filter((emp) => emp.department_id === deptId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.departments.create({ code, name, description });
      setShowModal(false);
      setCode('');
      setName('');
      setDescription('');
      fetchDepartments();
    } catch (err: any) {
      setError(err.message || 'Failed to create department');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedMembers = selectedDept ? getDeptMembers(selectedDept.id) : [];
  const selectedSupervisors = selectedMembers.filter((m) => m.is_supervisor === 1);
  const selectedEmployees = selectedMembers.filter((m) => m.is_supervisor !== 1);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto bg-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-blue-700" />
            <span>{t('departmentsTitle')}</span>
          </h1>
          <p className="text-xs text-slate-600">
            {t('departmentsSubtitle')} — click any department to view supervisors and employees
          </p>
        </div>

        {hasRole('SUPER_ADMIN', 'ADMIN') && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('createDepartment')}</span>
          </button>
        )}
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button onClick={fetchDepartments} className="px-3 py-1 bg-rose-100 hover:bg-rose-200 rounded font-semibold">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs">Loading departments...</div>
        ) : departments.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400 text-xs">No municipal departments configured.</div>
        ) : (
          departments.map((dept) => {
            const members = getDeptMembers(dept.id);
            const supCount = members.filter((m) => m.is_supervisor === 1).length;
            const empCount = members.length - supCount;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDept(dept)}
                className="text-left bg-white rounded-xl border border-slate-200 hover:border-blue-500 hover:shadow-md shadow-sm p-5 space-y-3 transition cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-xs">
                    {dept.code}
                  </span>
                  <span className="text-emerald-700 font-semibold text-xs bg-emerald-50 px-2 py-0.5 rounded">
                    Active
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-base group-hover:text-blue-700 transition">
                  {dept.name}
                </h3>
                <p className="text-xs text-slate-500">{dept.description || 'No description provided.'}</p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <Users className="w-3.5 h-3.5 text-blue-700" />
                    <span>{members.length} Workers</span>
                    <span className="text-slate-400 font-normal">
                      ({supCount} Sup, {empCount} Emp)
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition" />
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Department Workers Modal */}
      {selectedDept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSelectedDept(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold text-xs">
                    {selectedDept.code}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">{selectedDept.name}</h3>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Total Workers: <strong>{selectedMembers.length}</strong> ({selectedSupervisors.length} Supervisors, {selectedEmployees.length} Field Employees)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              {selectedMembers.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No employees or supervisors assigned to this department.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px] border-b">
                      <th className="py-2.5 px-3">ID / Code</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Designation</th>
                      <th className="py-2.5 px-3">Ward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedMembers
                      .slice()
                      .sort((a, b) => (b.is_supervisor || 0) - (a.is_supervisor || 0))
                      .map((member) => (
                        <tr key={member.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                            {member.employee_code}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {member.full_name}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                member.is_supervisor === 1
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {member.is_supervisor === 1 ? 'Supervisor' : 'Employee'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{member.designation}</td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {member.ward_number ? `Ward ${member.ward_number}` : '-'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-800"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">Add Municipal Department</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <div className="p-3 bg-red-50 text-red-700 border rounded text-xs">{error}</div>}

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SWM, WSS, HEALTH"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded focus:border-sky-500 uppercase"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Department Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Solid Waste Management"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 border rounded focus:border-sky-500"
                />
              </div>

              <div className="pt-3 border-t flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
