import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, History, Plus, ShieldCheck } from 'lucide-react';
import { companyAdminApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

export function DepartmentAccessPanel() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ code: '', name: '', branch: '' });

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['company-departments'],
    queryFn: () => companyAdminApi.listDepartments(),
  });

  const saveMutation = useMutation({
    mutationFn: () => companyAdminApi.saveDepartment({ ...form, active: true }),
    onSuccess: () => {
      toast.success('Department saved');
      setForm({ code: '', name: '', branch: '' });
      void queryClient.invalidateQueries({ queryKey: ['company-departments'] });
    },
    onError: (err) => toast.error('Could not save department', getApiErrorMessage(err)),
  });

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-blue-600" /> Department Access Management
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder="Code (e.g. PROD)"
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
          />
          <input
            type="text"
            placeholder="Department Name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            placeholder="Branch (optional)"
            value={form.branch}
            onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={!form.code.trim() || !form.name.trim() || saveMutation.isPending}
          >
            <Plus className="w-4 h-4 mr-1" /> Save Department
          </Button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Department Name</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                  Loading departments...
                </td>
              </tr>
            ) : departments.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                  No departments configured yet.
                </td>
              </tr>
            ) : (
              departments.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{d.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                  <td className="px-4 py-3 text-slate-600">{d.branch || '—'}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-700">
                      {d.active ? 'ACTIVE' : 'INACTIVE'}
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

export function CompanyRbacAuditPanel() {
  const { data: roleHistory = [] } = useQuery({
    queryKey: ['company-role-history'],
    queryFn: () => companyAdminApi.listRoleHistory(),
  });
  const { data: auditLogs = [] } = useQuery({
    queryKey: ['company-audit-logs'],
    queryFn: () => companyAdminApi.listAuditLogs(50),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600" /> Role Assignment History
        </h3>
        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
          {roleHistory.length === 0 ? (
            <div className="py-6 text-center text-slate-400">No role assignment history yet.</div>
          ) : (
            roleHistory.map((h) => (
              <div key={h.id} className="py-2.5 flex justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-800">{h.action_type}</span>{' '}
                  <span className="font-mono text-blue-700">{h.role_code}</span>
                  {h.actor_username && <span className="text-slate-500"> by {h.actor_username}</span>}
                  {h.reason && <div className="text-slate-400">{h.reason}</div>}
                </div>
                <span className="text-slate-400 shrink-0">{new Date(h.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" /> Access Audit Logs
        </h3>
        <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <div className="py-6 text-center text-slate-400">No audit logs recorded yet.</div>
          ) : (
            auditLogs.map((a: { id: string; event_type?: string; username?: string; outcome?: string; created_at: string }) => (
              <div key={a.id} className="py-2.5 flex justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-800">{a.event_type}</span>
                  {a.username && <span className="text-slate-500"> • {a.username}</span>}
                  {a.outcome && <span className="ml-1.5 text-emerald-700 font-mono">[{a.outcome}]</span>}
                </div>
                <span className="text-slate-400 shrink-0">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
