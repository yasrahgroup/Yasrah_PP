import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield, Save, Plus } from 'lucide-react';
import {
  authzApi,
  type RbacRoleItem,
  type RolePermissionRule,
  type SaveRbacRolePayload,
} from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';

interface Props {
  title: string;
  subtitle: string;
  roles: RbacRoleItem[];
  scope: 'PLATFORM' | 'COMPANY';
  onSaveRole: (roleId: string | null, payload: SaveRbacRolePayload) => Promise<void>;
  isSaving?: boolean;
}

export function RbacMatrixEditor({ title, subtitle, roles, scope, onSaveRole, isSaving }: Props) {
  const { data: catalog } = useQuery({
    queryKey: ['authz-catalog'],
    queryFn: () => authzApi.getCatalog(),
  });

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [hierarchyLevel, setHierarchyLevel] = useState(scope === 'PLATFORM' ? 10 : 50);
  const [rules, setRules] = useState<Record<string, RolePermissionRule>>({});

  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      selectRole(roles[0]);
    }
  }, [roles, selectedRoleId]);

  const selectRole = (role: RbacRoleItem) => {
    setSelectedRoleId(role.id);
    setCode(role.code);
    setName(role.name);
    setDescription(role.description ?? '');
    setHierarchyLevel(role.hierarchy_level);
    const map: Record<string, RolePermissionRule> = {};
    (role.permissions ?? []).forEach((p) => {
      map[`${p.module_key}.${p.action}`] = p;
    });
    setRules(map);
  };

  const startNewRole = () => {
    setSelectedRoleId(null);
    setCode('');
    setName('');
    setDescription('');
    setHierarchyLevel(scope === 'PLATFORM' ? 10 : 50);
    setRules({});
  };

  const toggleRule = (moduleKey: string, action: string) => {
    const key = `${moduleKey}.${action}`;
    setRules((prev) => {
      const current = prev[key];
      const next = { ...prev };
      if (!current) {
        next[key] = { module_key: moduleKey, action, effect: 'ALLOW', data_scope: 'COMPANY' };
      } else if (current.effect === 'ALLOW') {
        next[key] = { ...current, effect: 'DENY' };
      } else {
        delete next[key];
      }
      return next;
    });
  };

  const updateDataScope = (moduleKey: string, action: string, dataScope: RolePermissionRule['data_scope']) => {
    const key = `${moduleKey}.${action}`;
    setRules((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return { ...prev, [key]: { ...current, data_scope: dataScope } };
    });
  };

  const handleSave = async () => {
    if (!code.trim() || !name.trim()) return;
    await onSaveRole(selectedRoleId, {
      code: code.trim(),
      name: name.trim(),
      description: description.trim() || undefined,
      scope,
      hierarchy_level: hierarchyLevel,
      permissions: Object.values(rules),
    });
  };

  const modules = catalog?.modules ?? [];
  const actions = catalog?.actions ?? [];
  const scopes = (catalog?.dataScopes ?? ['OWN', 'ASSIGNED', 'DEPARTMENT', 'BRANCH', 'COMPANY']) as Array<
    RolePermissionRule['data_scope']
  >;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" /> {title}
          </h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={startNewRole}>
            <Plus className="w-4 h-4 mr-1" /> New Role
          </Button>
          <Button size="sm" onClick={() => void handleSave()} disabled={isSaving || !code.trim() || !name.trim()}>
            <Save className="w-4 h-4 mr-1" /> {selectedRoleId ? 'Save Matrix' : 'Create Role'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-500 uppercase px-2">Roles ({roles.length})</div>
          {roles.length === 0 ? (
            <div className="text-xs text-slate-400 px-2 py-4">No custom RBAC roles yet. Click "New Role".</div>
          ) : (
            roles.map((r) => (
              <button
                key={r.id}
                onClick={() => selectRole(r)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                  selectedRoleId === r.id
                    ? 'bg-blue-50 text-blue-800 font-medium border border-blue-200'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div>{r.name}</div>
                <div className="text-[11px] font-mono text-slate-400">
                  {r.code} • L{r.hierarchy_level}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Role Code (e.g. SALES_LEAD)"
              value={code}
              disabled={Boolean(selectedRoleId)}
              onChange={(e) => setCode(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-50"
            />
            <input
              type="text"
              placeholder="Role Display Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              placeholder="Hierarchy Level"
              value={hierarchyLevel}
              onChange={(e) => setHierarchyLevel(Number(e.target.value) || 50)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="text-xs text-slate-500">
            Click a cell to cycle: <span className="text-slate-400 font-medium">Unset (Deny by default)</span> →{' '}
            <span className="text-emerald-700 font-semibold">ALLOW</span> →{' '}
            <span className="text-rose-700 font-semibold">DENY (Explicit override)</span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold sticky left-0 bg-slate-50">Module</th>
                  {actions.map((a) => (
                    <th key={a} className="px-2 py-2.5 text-center font-semibold">
                      {a}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modules.map((m) => (
                  <tr key={m.key} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-800 sticky left-0 bg-white">
                      <div>{m.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{m.key}</div>
                    </td>
                    {actions.map((a) => {
                      const rule = rules[`${m.key}.${a}`];
                      return (
                        <td key={a} className="px-1.5 py-1.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleRule(m.key, a)}
                              className={`px-2 py-1 rounded text-[10px] font-semibold w-14 transition ${
                                !rule
                                  ? 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                                  : rule.effect === 'ALLOW'
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                              }`}
                            >
                              {rule ? rule.effect : '—'}
                            </button>
                            {rule?.effect === 'ALLOW' && (
                              <select
                                value={rule.data_scope}
                                onChange={(e) =>
                                  updateDataScope(m.key, a, e.target.value as RolePermissionRule['data_scope'])
                                }
                                className="text-[10px] border border-slate-200 rounded px-1 py-0.5 bg-white text-slate-600"
                              >
                                {scopes.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
