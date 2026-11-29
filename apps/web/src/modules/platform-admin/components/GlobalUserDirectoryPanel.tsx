import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  History,
  KeyRound,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  platformApi,
  type CompanySummary,
  type GlobalUserItem,
} from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

interface Props {
  companies: CompanySummary[];
}

export function GlobalUserDirectoryPanel({ companies }: Props) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['global-users', search, companyId, roleFilter, departmentFilter, statusFilter, sortBy, sortDir, page],
    queryFn: () =>
      platformApi.listGlobalUsers({
        search: search || undefined,
        companyId: companyId || undefined,
        role: roleFilter || undefined,
        department: departmentFilter || undefined,
        status: statusFilter || undefined,
        sortBy,
        sortDir,
        page,
        size: 15,
      }),
  });

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['global-user-profile', inspectedUserId],
    queryFn: () => platformApi.inspectGlobalUser(inspectedUserId!),
    enabled: Boolean(inspectedUserId),
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, status, mfa_enabled }: { userId: string; status?: string; mfa_enabled?: boolean }) =>
      platformApi.updateGlobalUserStatus(userId, { status, mfa_enabled }),
    onSuccess: () => {
      toast.success('User updated');
      void queryClient.invalidateQueries({ queryKey: ['global-users'] });
      void queryClient.invalidateQueries({ queryKey: ['global-user-profile', inspectedUserId] });
    },
    onError: (err) => toast.error('Update failed', getApiErrorMessage(err)),
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: (userId: string) => platformApi.revokeUserSessions(userId),
    onSuccess: (res) => {
      toast.success('Sessions revoked', `${res.revoked_sessions ?? 0} active session(s) terminated`);
    },
    onError: (err) => toast.error('Revocation failed', getApiErrorMessage(err)),
  });

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
    setPage(0);
  };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Global User Directory</h2>
            <p className="text-xs text-slate-500">
              All users across every registered company ({total} total)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search name, username, email, contact, company..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Filter Role (e.g. COMPANY_ADMIN)"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(0);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">All Status</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="DEACTIVATED">DEACTIVATED</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('fullName')}>
                  User {sortBy === 'fullName' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="px-4 py-3">Email & Contact</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('companyName')}>
                  Company {sortBy === 'companyName' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('primaryRole')}>
                  Assigned Roles {sortBy === 'primaryRole' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="px-4 py-3">Status & MFA</th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('lastLoginAt')}>
                  Last Login {sortBy === 'lastLoginAt' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="px-4 py-3 cursor-pointer" onClick={() => toggleSort('createdAt')}>
                  Registered {sortBy === 'createdAt' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Loading global users...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                items.map((u: GlobalUserItem) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{u.full_name}</div>
                      <div className="text-xs text-slate-500 font-mono">@{u.username}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{u.email || '—'}</div>
                      <div className="text-slate-400">{u.phone || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">{u.company_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{u.department || '—'}</div>
                      {u.branch && <div className="text-slate-400">{u.branch}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(u.assigned_roles?.length ? u.assigned_roles : [u.primary_role]).map((r) => (
                          <span
                            key={r}
                            className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.account_status}
                        </span>
                        {u.mfa_enabled && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700">
                            MFA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => setInspectedUserId(u.id)}>
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        Profile
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
          <span>
            Page {page + 1} of {totalPages} ({total} users)
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 0} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Global User Profile Inspection Modal */}
      {inspectedUserId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-blue-600" />
                <h3 className="text-lg font-semibold text-slate-900">Global User Profile</h3>
              </div>
              <button
                onClick={() => setInspectedUserId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileLoading || !profile ? (
              <div className="p-8 text-center text-slate-500">Loading user profile...</div>
            ) : (
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-xs text-slate-500">Full Name</div>
                    <div className="font-semibold text-slate-900">{profile.user.full_name}</div>
                    <div className="text-xs font-mono text-slate-500">@{profile.user.username}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Company & Department</div>
                    <div className="font-medium text-slate-900">{profile.user.company_name}</div>
                    <div className="text-xs text-slate-500">{profile.user.department || 'No department'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Security Controls</div>
                    <div className="flex flex-wrap gap-2 mt-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          statusMutation.mutate({
                            userId: profile.user.id,
                            status: profile.user.active ? 'SUSPENDED' : 'ACTIVE',
                          })
                        }
                      >
                        {profile.user.active ? (
                          <>
                            <Lock className="w-3.5 h-3.5 mr-1" /> Suspend
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5 mr-1" /> Activate
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          statusMutation.mutate({
                            userId: profile.user.id,
                            mfa_enabled: !profile.user.mfa_enabled,
                          })
                        }
                      >
                        <KeyRound className="w-3.5 h-3.5 mr-1" />
                        {profile.user.mfa_enabled ? 'Disable MFA' : 'Require MFA'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => revokeSessionsMutation.mutate(profile.user.id)}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 mr-1" /> Revoke Sessions
                      </Button>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Effective Module Permissions ({Object.keys(profile.module_matrix ?? {}).length})
                  </h4>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-3 bg-slate-50 rounded-lg border border-slate-200">
                    {Object.entries(profile.module_matrix ?? {}).map(([k, v]) => (
                      <span
                        key={k}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                          v.explicitly_denied
                            ? 'bg-rose-100 text-rose-700 line-through'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {k} ({v.data_scope})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                      <History className="w-4 h-4 text-blue-600" /> Role Assignment History
                    </h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs">
                      {(profile.role_history ?? []).length === 0 ? (
                        <div className="p-3 text-slate-400">No role changes recorded.</div>
                      ) : (
                        profile.role_history.map((h) => (
                          <div key={h.id} className="p-2.5 flex justify-between">
                            <div>
                              <span className="font-semibold text-slate-800">{h.action_type}</span>{' '}
                              <span className="font-mono text-blue-700">{h.role_code}</span>
                              {h.reason && <div className="text-slate-500">{h.reason}</div>}
                            </div>
                            <span className="text-slate-400">{new Date(h.created_at).toLocaleDateString()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-slate-600" /> User Access History
                    </h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs">
                      {(profile.access_history ?? []).length === 0 ? (
                        <div className="p-3 text-slate-400">No access events recorded.</div>
                      ) : (
                        profile.access_history.map((a) => (
                          <div key={a.id} className="p-2.5 flex justify-between">
                            <div>
                              <span className="font-medium text-slate-800">{a.event_type}</span>
                              {a.ip_address && <span className="ml-2 text-slate-400">{a.ip_address}</span>}
                            </div>
                            <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
