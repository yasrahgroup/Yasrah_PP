import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cog,
  CreditCard,
  Database,
  Download,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  platformApi,
  subscriptionsApi,
  type CompanySummary,
  type EffectiveFeatureItem,
  type SaveRbacRolePayload,
} from '../../../shared/api/endpoints';
import { GlobalUserDirectoryPanel } from '../components/GlobalUserDirectoryPanel';
import { RbacMatrixEditor } from '../components/RbacMatrixEditor';
import { SubscriptionsPanel } from '../components/SubscriptionsPanel';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  generateTemplatedDownload,
  parseCsvToStructuredData,
  TemplateUnavailableError,
} from '../../../shared/templates';

export type TabId =
  | 'overview'
  | 'companies'
  | 'subscriptions'
  | 'onboarding'
  | 'features'
  | 'registry'
  | 'users'
  | 'roles'
  | 'audit'
  | 'health';

export function PlatformAdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as TabId) || 'overview';
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [pendingToggles, setPendingToggles] = useState<Record<string, boolean>>({});
  const [invoiceTrigger, setInvoiceTrigger] = useState<string>('SALES_ORDER');
  const [changeReason, setChangeReason] = useState<string>('');
  const [featureSearchQuery, setFeatureSearchQuery] = useState<string>('');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('ALL');
  const [showPublishPreview, setShowPublishPreview] = useState(false);
  const [dependencyError, setDependencyError] = useState<{
    message: string;
    missingDependencies: string[];
  } | null>(null);

  // Company management search & filters
  const [companySearch, setCompanySearch] = useState('');
  const [companyStatusFilter, setCompanyStatusFilter] = useState('ALL');
  const [companyTierFilter, setCompanyTierFilter] = useState('ALL');
  const [editingDomainCompany, setEditingDomainCompany] = useState<{
    id: string;
    name: string;
    status: string;
    custom_domain: string;
    deployment_url: string;
  } | null>(null);

  // Registry search & filter
  const [registrySearch, setRegistrySearch] = useState('');
  const [registryStatusFilter, setRegistryStatusFilter] = useState<'ALL' | 'ENABLED' | 'DISABLED'>('ALL');

  // Audit log filters
  const [auditFilters, setAuditFilters] = useState({
    companyId: '',
    eventType: '',
    outcome: '',
  });

  // New Company Onboarding form state
  const [newCompany, setNewCompany] = useState({
    slug: '',
    name: '',
    subscription_tier: 'ENTERPRISE',
    plan_code: '',
    is_demo: false,
    contact_email: '',
    custom_domain: '',
    deployment_url: '',
    initial_preset: 'FULL_DEMO',
    admin_username: '',
    admin_full_name: '',
    admin_password: '',
  });

  const [grantForm, setGrantForm] = useState({
    target_tenant_id: '',
    reason: '',
    duration_minutes: 30,
  });

  // Queries
  const { data: dashboard } = useQuery({
    queryKey: ['platform-dashboard'],
    queryFn: () => platformApi.getDashboard(),
  });

  const { data: companies = [], isLoading: companiesLoading } = useQuery({
    queryKey: ['platform-companies'],
    queryFn: () => platformApi.listCompanies(),
  });

  const { data: featureRegistry = [], isLoading: registryLoading } = useQuery({
    queryKey: ['platform-feature-registry'],
    queryFn: () => platformApi.listFeatureRegistry(),
    enabled: activeTab === 'registry' || activeTab === 'overview',
  });

  const { data: subscriptionPlans = [] } = useQuery({
    queryKey: ['platform-subscription-plans'],
    queryFn: () => subscriptionsApi.listPlans(),
    enabled: activeTab === 'onboarding',
  });

  const { data: systemHealth, isLoading: healthLoading, refetch: refetchHealth } = useQuery({
    queryKey: ['platform-system-health'],
    queryFn: () => platformApi.getSystemHealth(),
    enabled: activeTab === 'health' || activeTab === 'overview',
  });

  useEffect(() => {
    if (!selectedCompanyId && companies.length > 0) {
      setSelectedCompanyId(companies[0].id);
    }
  }, [companies, selectedCompanyId]);

  const { data: companyHealth } = useQuery({
    queryKey: ['platform-company-health', selectedCompanyId],
    queryFn: () => platformApi.getCompanyHealth(selectedCompanyId),
    enabled: Boolean(selectedCompanyId) && activeTab === 'health',
  });

  const { data: companyFeatures, isLoading: featuresLoading } = useQuery({
    queryKey: ['platform-company-features', selectedCompanyId],
    queryFn: () => platformApi.getCompanyFeatures(selectedCompanyId),
    enabled: Boolean(selectedCompanyId),
  });

  const { data: featureHistory = [] } = useQuery({
    queryKey: ['platform-company-feature-history', selectedCompanyId],
    queryFn: () => platformApi.getCompanyFeatureHistory(selectedCompanyId),
    enabled: Boolean(selectedCompanyId) && (activeTab === 'features' || activeTab === 'overview'),
  });

  const { data: auditLogs = [], isLoading: auditLoading } = useQuery({
    queryKey: ['platform-audit-logs', auditFilters],
    queryFn: () =>
      platformApi.listAuditLogs({
        companyId: auditFilters.companyId || undefined,
        eventType: auditFilters.eventType || undefined,
        outcome: auditFilters.outcome || undefined,
        limit: 100,
      }),
    enabled: activeTab === 'audit' || activeTab === 'overview',
  });

  const { data: crossGrants = [] } = useQuery({
    queryKey: ['platform-cross-grants'],
    queryFn: () => platformApi.listCrossCompanyGrants(),
    enabled: activeTab === 'audit',
  });

  const { data: platformRoles = [] } = useQuery({
    queryKey: ['platform-rbac-roles'],
    queryFn: () => platformApi.listPlatformRoles(),
    enabled: activeTab === 'roles',
  });

  const savePlatformRoleMutation = useMutation({
    mutationFn: ({ roleId, payload }: { roleId: string | null; payload: SaveRbacRolePayload }) =>
      roleId ? platformApi.updatePlatformRole(roleId, payload) : platformApi.createPlatformRole(payload),
    onSuccess: () => {
      toast.success('Platform role updated');
      void queryClient.invalidateQueries({ queryKey: ['platform-rbac-roles'] });
    },
    onError: (err) => toast.error('Could not save role', getApiErrorMessage(err)),
  });

  useEffect(() => {
    if (companyFeatures) {
      const next: Record<string, boolean> = {};
      companyFeatures.details.forEach((d) => {
        next[d.feature_key] = d.tenant_enabled;
      });
      setPendingToggles(next);
      const trigger = companyFeatures.company_capabilities?.invoiceTrigger;
      setInvoiceTrigger(typeof trigger === 'string' ? trigger : 'SALES_ORDER');
      setDependencyError(null);
    }
  }, [companyFeatures]);

  const createCompanyMutation = useMutation({
    mutationFn: () =>
      platformApi.createCompany({
        slug: newCompany.slug,
        name: newCompany.name,
        subscription_tier: newCompany.subscription_tier,
        plan_code: newCompany.plan_code || newCompany.subscription_tier,
        is_demo: newCompany.is_demo,
        contact_email: newCompany.contact_email,
        custom_domain: newCompany.custom_domain,
        deployment_url: newCompany.deployment_url,
        admin_username: newCompany.admin_username,
        admin_full_name: newCompany.admin_full_name,
        admin_password: newCompany.admin_password,
      }),
    onSuccess: (created) => {
      toast.success(`Company "${created.name}" onboarded successfully`);
      setSelectedCompanyId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['platform-companies'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-dashboard'] });
      setTab('features');
    },
    onError: (err) => toast.error('Onboarding failed', getApiErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      reason,
      customDomain,
      deploymentUrl,
    }: {
      id: string;
      status: string;
      reason?: string;
      customDomain?: string;
      deploymentUrl?: string;
    }) =>
      platformApi.updateCompanyStatus(
        id,
        status,
        reason ?? `Platform Admin updated status to ${status}`,
        customDomain,
        deploymentUrl
      ),
    onSuccess: (updated) => {
      toast.success(`${updated.name} updated (${updated.status})`);
      setEditingDomainCompany(null);
      void queryClient.invalidateQueries({ queryKey: ['platform-companies'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-dashboard'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const toggleGlobalFeatureMutation = useMutation({
    mutationFn: ({ featureKey, enabled }: { featureKey: string; enabled: boolean }) =>
      platformApi.toggleGlobalFeature(
        featureKey,
        enabled,
        enabled ? 'Enabled globally from Feature Registry' : 'Disabled globally from Feature Registry'
      ),
    onSuccess: (_, vars) => {
      toast.success(`${vars.featureKey} ${vars.enabled ? 'enabled' : 'disabled'} globally`);
      void queryClient.invalidateQueries({ queryKey: ['platform-feature-registry'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-company-features'] });
    },
    onError: (err) => toast.error('Global toggle failed', getApiErrorMessage(err)),
  });

  const revokeGrantMutation = useMutation({
    mutationFn: (grantId: string) => platformApi.revokeCrossCompanyGrant(grantId),
    onSuccess: () => {
      toast.success('Cross-company access grant revoked');
      void queryClient.invalidateQueries({ queryKey: ['platform-cross-grants'] });
    },
    onError: (err) => toast.error('Failed to revoke grant', getApiErrorMessage(err)),
  });

  const exportAuditCsvMutation = useMutation({
    mutationFn: () =>
      platformApi.exportAuditLogsCsv({
        companyId: auditFilters.companyId || undefined,
        eventType: auditFilters.eventType || undefined,
        outcome: auditFilters.outcome || undefined,
        limit: 500,
      }),
    onSuccess: (csvText) => {
      try {
        const raw = typeof csvText === 'string' ? csvText : String(csvText);
        const { columns, rows } = parseCsvToStructuredData(raw);
        const { template, filename } = generateTemplatedDownload({
          category: 'AUDIT_LOG',
          format: 'CSV',
          payload: {
            filenameBase: 'platform-audit-logs',
            title: 'Platform Governance & Security Audit Log',
            subtitle: 'Immutable Platform Super-Admin & Cross-Tenant Audit Register',
            metadata: [
              { label: 'Company Filter', value: auditFilters.companyId || 'All Companies' },
              { label: 'Event Filter', value: auditFilters.eventType || 'All Events' },
              { label: 'Outcome Filter', value: auditFilters.outcome || 'All Outcomes' },
              { label: 'Rows', value: String(rows.length) },
            ],
            columns,
            rows,
          },
        });
        toast.success('Audit log CSV exported', `${filename} (${template.name})`);
      } catch (err) {
        if (err instanceof TemplateUnavailableError) {
          toast.error('Template Unavailable', err.reason);
        } else {
          toast.error('CSV export failed', getApiErrorMessage(err));
        }
      }
    },
    onError: (err) => toast.error('CSV export failed', getApiErrorMessage(err)),
  });

  const saveFeaturesMutation = useMutation({
    mutationFn: () => {
      const entries = Object.entries(pendingToggles).map(([feature_key, enabled]) => ({
        feature_key,
        enabled,
      }));
      return platformApi.updateCompanyFeatures(selectedCompanyId, {
        features: entries,
        company_capabilities: { invoiceTrigger },
        reason: changeReason || 'Platform Super Admin configuration update',
      });
    },
    onSuccess: (res) => {
      setDependencyError(null);
      setChangeReason('');
      setShowPublishPreview(false);
      toast.success(`Applied feature configuration (v${res.config_version})`);
      void queryClient.invalidateQueries({ queryKey: ['platform-company-features', selectedCompanyId] });
      void queryClient.invalidateQueries({ queryKey: ['platform-company-feature-history', selectedCompanyId] });
      void queryClient.invalidateQueries({ queryKey: ['platform-companies'] });
      void queryClient.invalidateQueries({ queryKey: ['effective-features'] });
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { detail?: string; missingDependencies?: string[] } } };
      const data = axiosErr?.response?.data;
      if (data?.missingDependencies) {
        setDependencyError({
          message: data.detail || 'Feature dependency validation failed',
          missingDependencies: data.missingDependencies,
        });
      }
      toast.error(data?.detail || getApiErrorMessage(err));
    },
  });

  const demoPresetMutation = useMutation({
    mutationFn: (preset: string) => platformApi.applyDemoPreset(selectedCompanyId, preset),
    onSuccess: (res) => {
      toast.success(`Demo preset applied (v${res.config_version})`);
      void queryClient.invalidateQueries({ queryKey: ['platform-company-features', selectedCompanyId] });
      void queryClient.invalidateQueries({ queryKey: ['platform-company-feature-history', selectedCompanyId] });
      void queryClient.invalidateQueries({ queryKey: ['platform-companies'] });
      void queryClient.invalidateQueries({ queryKey: ['effective-features'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const grantAccessMutation = useMutation({
    mutationFn: () => platformApi.grantCrossCompanyAccess(grantForm),
    onSuccess: () => {
      toast.success('Audited cross-company access grant created');
      setGrantForm({ target_tenant_id: '', reason: '', duration_minutes: 30 });
      void queryClient.invalidateQueries({ queryKey: ['platform-cross-grants'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  // Group features by module and sub-features
  const groupedByModule = useMemo(() => {
    const details = companyFeatures?.details ?? [];
    const modules = details.filter((d) => d.is_module);
    return modules.map((mod) => ({
      module: mod,
      children: details.filter((d) => !d.is_module && d.parent_module === mod.feature_key),
    }));
  }, [companyFeatures]);

  // Compute live changes for publish preview
  const liveChanges = useMemo(() => {
    if (!companyFeatures) return { newlyEnabled: [], newlyDisabled: [], changedCount: 0 };
    const newlyEnabled: EffectiveFeatureItem[] = [];
    const newlyDisabled: EffectiveFeatureItem[] = [];

    companyFeatures.details.forEach((item) => {
      const current = item.tenant_enabled;
      const pending = Boolean(pendingToggles[item.feature_key]);
      if (!current && pending) newlyEnabled.push(item);
      if (current && !pending) newlyDisabled.push(item);
    });

    return {
      newlyEnabled,
      newlyDisabled,
      changedCount: newlyEnabled.length + newlyDisabled.length,
    };
  }, [companyFeatures, pendingToggles]);

  // Selected company summary
  const selectedCompany: CompanySummary | undefined = companies.find((c) => c.id === selectedCompanyId);

  // Tab switcher
  const setTab = (tab: TabId) => {
    setSearchParams(tab === 'overview' ? {} : { tab });
  };

  // Filtered companies
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (companySearch) {
        const q = companySearch.toLowerCase();
        const matchName = c.name.toLowerCase().includes(q);
        const matchSlug = c.slug.toLowerCase().includes(q);
        const matchDomain = (c.custom_domain || '').toLowerCase().includes(q);
        if (!matchName && !matchSlug && !matchDomain) return false;
      }
      if (companyStatusFilter !== 'ALL' && c.status !== companyStatusFilter) return false;
      if (companyTierFilter !== 'ALL' && c.subscription_tier !== companyTierFilter) return false;
      return true;
    });
  }, [companies, companySearch, companyStatusFilter, companyTierFilter]);

  // Toggle master module
  const handleToggleModule = (moduleKey: string, enabled: boolean) => {
    setPendingToggles((prev) => {
      const updated = { ...prev, [moduleKey]: enabled };
      if (!enabled) {
        companyFeatures?.details
          .filter((d) => d.parent_module === moduleKey)
          .forEach((d) => {
            updated[d.feature_key] = false;
          });
      }
      return updated;
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Platform Administration Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[11px] font-mono font-bold uppercase tracking-wider">
              Control Center
            </span>
            <span className="text-xs text-slate-500">Yasrah Enterprise Multi-Tenant Platform</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Platform Administration</h1>
          <p className="text-sm text-slate-500">
            Enterprise governance, multi-company lifecycle, feature registry, and audited access controls.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant={activeTab === 'onboarding' ? 'primary' : 'secondary'}
            onClick={() => setTab('onboarding')}
          >
            <Plus className="w-4 h-4 mr-1.5" /> Onboard Company
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void queryClient.invalidateQueries();
              toast.info('Refreshed', 'Telemetry and registry re-synchronized');
            }}
            title="Refresh platform telemetry"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Modern Sub-Screen Navigation Bar (8 Enterprise Screens) */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
        {[
          { id: 'overview' as TabId, label: 'Platform Overview', icon: LayoutDashboard },
          { id: 'companies' as TabId, label: 'Company Management', icon: Building2 },
          { id: 'subscriptions' as TabId, label: 'Subscriptions & Billing', icon: CreditCard },
          { id: 'onboarding' as TabId, label: 'Company Onboarding', icon: Plus },
          { id: 'features' as TabId, label: 'Feature Management', icon: Cog },
          { id: 'registry' as TabId, label: 'Feature Registry', icon: Database },
          { id: 'users' as TabId, label: 'Platform User Management', icon: Users },
          { id: 'roles' as TabId, label: 'Global Roles & Matrix', icon: KeyRound },
          { id: 'audit' as TabId, label: 'Audit Logs', icon: ShieldCheck },
          { id: 'health' as TabId, label: 'System Health', icon: Activity },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${active
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60 font-bold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ======================================================== */}
      {/* 1. PLATFORM OVERVIEW                                     */}
      {/* ======================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Companies</span>
                <Building2 className="w-5 h-5 text-blue-600" />
              </div>
              <div className="text-3xl font-bold text-slate-900 mt-2">
                {dashboard?.total_companies ?? companies.length}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {dashboard?.active_companies ?? companies.filter((c) => c.status === 'ACTIVE').length} active tenants
                {dashboard?.suspended_companies ? ` · ${dashboard.suspended_companies} suspended` : ''}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Registered Features</span>
                <Cog className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="text-3xl font-bold text-slate-900 mt-2">
                {dashboard?.registered_features ?? featureRegistry.length}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {dashboard?.total_users ?? 0} total platform & tenant users
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Audit Events</span>
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="text-3xl font-bold text-slate-900 mt-2">
                {dashboard?.recent_audit_count ?? auditLogs.length}
              </div>
              <p className="text-xs text-slate-500 mt-1">Immutable security & configuration trail</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">System Health</span>
                <Activity className="w-5 h-5 text-teal-600" />
              </div>
              <div
                className={`text-3xl font-bold mt-2 ${
                  systemHealth?.status === 'DEGRADED' ? 'text-amber-600' : 'text-emerald-600'
                }`}
              >
                {systemHealth?.status ?? 'Checking...'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {systemHealth?.database?.latency_ms != null
                  ? `DB latency ${systemHealth.database.latency_ms}ms`
                  : 'Live backend health probe'}
              </p>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Fast Provisioning & Company Setup</h2>
              <p className="text-xs text-slate-300 mt-1">
                Onboard new fabrication factories with dedicated database isolation and customized module access in under 2 minutes.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="primary" onClick={() => setTab('onboarding')}>
                <Plus className="w-4 h-4 mr-1.5" /> Onboard Company
              </Button>
              <Button variant="secondary" onClick={() => setTab('features')}>
                <Cog className="w-4 h-4 mr-1.5" /> Feature Governance
              </Button>
            </div>
          </div>

          {/* Recent Tenants Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Provisioned Manufacturing Tenants</h3>
              <Button variant="ghost" size="sm" onClick={() => setTab('companies')}>
                View All Companies &rarr;
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Company Name</th>
                    <th className="p-3">Tenant Slug</th>
                    <th className="p-3">Subscription</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Version</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {companies.slice(0, 5).map((comp) => (
                    <tr key={comp.id} className="hover:bg-slate-50/80">
                      <td className="p-3 font-bold text-slate-900">{comp.name}</td>
                      <td className="p-3 font-mono text-slate-500">{comp.slug}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {comp.subscription_tier}
                        </span>
                      </td>
                      <td className="p-3">
                        <StatusBadge status={comp.status} size="sm" />
                      </td>
                      <td className="p-3 font-semibold text-slate-700">
                        v{comp.config_version}
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedCompanyId(comp.id);
                            setTab('features');
                          }}
                        >
                          Configure
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. COMPANY MANAGEMENT                                    */}
      {/* ======================================================== */}
      {activeTab === 'companies' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 border border-slate-200 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 flex-1 min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search companies by name, slug, or custom domain..."
                value={companySearch}
                onChange={(e) => setCompanySearch(e.target.value)}
                className="w-full text-xs border-0 focus:ring-0 p-0 text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-3">
              <select
                value={companyStatusFilter}
                onChange={(e) => setCompanyStatusFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="DEACTIVATED">Deactivated</option>
              </select>

              <select
                value={companyTierFilter}
                onChange={(e) => setCompanyTierFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
              >
                <option value="ALL">All Tiers</option>
                <option value="ENTERPRISE">Enterprise</option>
                <option value="PROFESSIONAL">Professional</option>
                <option value="STARTER">Starter</option>
              </select>

              <Button variant="primary" size="sm" onClick={() => setTab('onboarding')}>
                <Plus className="w-3.5 h-3.5 mr-1" /> New Company
              </Button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            {companiesLoading ? (
              <div className="p-8 text-center text-slate-400 text-xs">Loading companies...</div>
            ) : filteredCompanies.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">No companies match the search criteria.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Company Name</th>
                    <th className="p-3">Tenant Slug</th>
                    <th className="p-3">Subscription</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Custom Domain</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCompanies.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="p-3 font-bold text-slate-900">{c.name}</td>
                      <td className="p-3 font-mono text-slate-500">{c.slug}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {c.subscription_tier}
                        </span>
                      </td>
                      <td className="p-3">
                        <StatusBadge status={c.status} size="sm" />
                      </td>
                      <td className="p-3 font-mono text-slate-500">{c.custom_domain || '-'}</td>
                      <td className="p-3 text-right space-x-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditingDomainCompany({
                              id: c.id,
                              name: c.name,
                              status: c.status,
                              custom_domain: c.custom_domain || '',
                              deployment_url: c.deployment_url || '',
                            })
                          }
                        >
                          <Globe className="w-3.5 h-3.5 mr-1" />
                          Domain
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedCompanyId(c.id);
                            setTab('features');
                          }}
                        >
                          Features
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const newStatus = c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                            statusMutation.mutate({ id: c.id, status: newStatus });
                          }}
                          disabled={statusMutation.isPending}
                        >
                          {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {editingDomainCompany && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-slate-900 text-base">
                    Domain & Routing — {editingDomainCompany.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingDomainCompany(null)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Custom Domain</label>
                    <input
                      type="text"
                      placeholder="erp.company.ae"
                      value={editingDomainCompany.custom_domain}
                      onChange={(e) =>
                        setEditingDomainCompany((prev) =>
                          prev ? { ...prev, custom_domain: e.target.value } : null
                        )
                      }
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Deployment URL</label>
                    <input
                      type="text"
                      placeholder="https://erp.company.ae"
                      value={editingDomainCompany.deployment_url}
                      onChange={(e) =>
                        setEditingDomainCompany((prev) =>
                          prev ? { ...prev, deployment_url: e.target.value } : null
                        )
                      }
                      className="w-full border border-slate-300 rounded-xl px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button variant="secondary" size="sm" onClick={() => setEditingDomainCompany(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        id: editingDomainCompany.id,
                        status: editingDomainCompany.status,
                        reason: 'Updated company domain routing',
                        customDomain: editingDomainCompany.custom_domain,
                        deploymentUrl: editingDomainCompany.deployment_url,
                      })
                    }
                  >
                    Save Domain
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. COMPANY ONBOARDING WIZARD                             */}
      {/* ======================================================== */}
      {activeTab === 'subscriptions' && (
        <SubscriptionsPanel companies={companies} />
      )}

      {activeTab === 'onboarding' && (
        <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-bold text-slate-900">Company Onboarding Wizard</h2>
            <p className="text-xs text-slate-500 mt-1">
              Provision a new manufacturing tenant with dedicated security partitioning, domain routing, and feature configuration.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Company Legal Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Yasrah Glass Industries LLC"
                  value={newCompany.name}
                  onChange={(e) => setNewCompany((p) => ({ ...p, name: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Company Tenant Slug *</label>
                <input
                  type="text"
                  placeholder="e.g. yasrah-glass"
                  value={newCompany.slug}
                  onChange={(e) => setNewCompany((p) => ({ ...p, slug: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subscription Plan</label>
                <select
                  value={newCompany.plan_code || newCompany.subscription_tier}
                  onChange={(e) =>
                    setNewCompany((p) => ({
                      ...p,
                      plan_code: e.target.value,
                      subscription_tier: e.target.value,
                    }))
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  {subscriptionPlans.length > 0 ? (
                    subscriptionPlans.map((plan) => (
                      <option key={plan.id} value={plan.plan_code}>
                        {plan.name} ({plan.plan_code}) — {plan.currency} {plan.price}/{plan.billing_cycle}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="ENTERPRISE">Enterprise (Full ERP + Optimization + Finance)</option>
                      <option value="PROFESSIONAL">Professional (Manufacturing + Inventory + Quality)</option>
                      <option value="STARTER">Starter (Job Cards + Work Center Scanning)</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Primary Contact Email</label>
                <input
                  type="email"
                  placeholder="admin@yasrahglass.ae"
                  value={newCompany.contact_email}
                  onChange={(e) => setNewCompany((p) => ({ ...p, contact_email: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Custom Domain (Optional)</label>
                <input
                  type="text"
                  placeholder="erp.yasrahglass.ae"
                  value={newCompany.custom_domain}
                  onChange={(e) => setNewCompany((p) => ({ ...p, custom_domain: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Deployment URL (Optional)</label>
                <input
                  type="text"
                  placeholder="https://erp.yasrahglass.ae"
                  value={newCompany.deployment_url}
                  onChange={(e) => setNewCompany((p) => ({ ...p, deployment_url: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCompany.is_demo}
                  onChange={(e) => setNewCompany((p) => ({ ...p, is_demo: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
                <span>Provision as Demo / Sandbox Environment (Simulated Glass Fabrication Data)</span>
              </label>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Initial Company Super Admin Account (Optional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Admin Username"
                  value={newCompany.admin_username}
                  onChange={(e) => setNewCompany((p) => ({ ...p, admin_username: e.target.value }))}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="Admin Full Name"
                  value={newCompany.admin_full_name}
                  onChange={(e) => setNewCompany((p) => ({ ...p, admin_full_name: e.target.value }))}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
                />
                <input
                  type="password"
                  placeholder="Initial Password"
                  value={newCompany.admin_password}
                  onChange={(e) => setNewCompany((p) => ({ ...p, admin_password: e.target.value }))}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setTab('companies')}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => createCompanyMutation.mutate()}
              disabled={!newCompany.name || !newCompany.slug || createCompanyMutation.isPending}
            >
              {createCompanyMutation.isPending ? (
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-2" />
              )}
              Complete Onboarding & Provision
            </Button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. FEATURE MANAGEMENT                                    */}
      {/* ======================================================== */}
      {activeTab === 'features' && (
        <div className="space-y-6">
          {/* Company Selector Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 border border-slate-200 rounded-2xl shadow-sm">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Selected Company</span>
              <div className="flex items-center gap-3 mt-1">
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 bg-white"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.slug}) — {c.subscription_tier}
                    </option>
                  ))}
                </select>

                {selectedCompany && (
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                    Config v{companyFeatures?.config_version ?? 1}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-semibold mr-1">Demo Presets:</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => demoPresetMutation.mutate('MINIMAL_STARTER')}
                disabled={demoPresetMutation.isPending}
              >
                Starter
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => demoPresetMutation.mutate('PRODUCTION_ONLY')}
                disabled={demoPresetMutation.isPending}
              >
                Production Only
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => demoPresetMutation.mutate('FULL_DEMO')}
                disabled={demoPresetMutation.isPending}
              >
                Full Suite
              </Button>
            </div>
          </div>

          {/* Dependency Error Banner */}
          {dependencyError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-900 text-xs">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">Dependency Requirement Violation</strong>
                <span>{dependencyError.message}</span>
                {dependencyError.missingDependencies.length > 0 && (
                  <div className="mt-1 font-mono text-[11px] text-rose-700">
                    Required modules: {dependencyError.missingDependencies.join(', ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Module List & Hierarchy */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Module & Feature Hierarchy</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enable or disable modules to automatically generate client menus, sidebars, and API scopes.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="text"
                  placeholder="Filter features..."
                  value={featureSearchQuery}
                  onChange={(e) => setFeatureSearchQuery(e.target.value)}
                  className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50"
                />
                <select
                  value={selectedModuleFilter}
                  onChange={(e) => setSelectedModuleFilter(e.target.value)}
                  className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50"
                >
                  <option value="ALL">All Modules</option>
                  {groupedByModule.map(({ module }) => (
                    <option key={module.feature_key} value={module.feature_key}>
                      {module.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {featuresLoading ? (
              <div className="p-8 text-center text-slate-400 text-xs">Loading feature tree...</div>
            ) : (
              <div className="space-y-4">
                {groupedByModule
                  .filter(({ module }) => {
                    if (selectedModuleFilter !== 'ALL' && module.feature_key !== selectedModuleFilter) return false;
                    if (featureSearchQuery) {
                      const q = featureSearchQuery.toLowerCase();
                      const matchName = module.name.toLowerCase().includes(q);
                      const matchKey = module.feature_key.toLowerCase().includes(q);
                      return matchName || matchKey;
                    }
                    return true;
                  })
                  .map(({ module, children }) => {
                    const isModEnabled = Boolean(pendingToggles[module.feature_key]);
                    return (
                      <div
                        key={module.feature_key}
                        className={`border rounded-2xl p-4 transition ${isModEnabled ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50/60 opacity-80'
                          }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isModEnabled}
                              onChange={(e) => handleToggleModule(module.feature_key, e.target.checked)}
                              className="w-5 h-5 accent-blue-600 rounded cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-slate-900">{module.name}</span>
                                <span className="font-mono text-[10px] text-slate-400">({module.feature_key})</span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">{module.description}</p>
                            </div>
                          </div>

                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${isModEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                              }`}
                          >
                            {isModEnabled ? 'ENABLED' : 'DISABLED'}
                          </span>
                        </div>

                        {/* Sub-features */}
                        {children.length > 0 && isModEnabled && (
                          <div className="mt-4 pl-8 border-l-2 border-slate-200 space-y-2">
                            {children.map((sub) => {
                              const isSubEnabled = Boolean(pendingToggles[sub.feature_key]);
                              return (
                                <div
                                  key={sub.feature_key}
                                  className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50"
                                >
                                  <label className="flex items-center gap-2.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isSubEnabled}
                                      onChange={(e) =>
                                        setPendingToggles((prev) => ({
                                          ...prev,
                                          [sub.feature_key]: e.target.checked,
                                        }))
                                      }
                                      className="w-4 h-4 accent-blue-600 rounded"
                                    />
                                    <div>
                                      <span className="text-xs font-semibold text-slate-800">
                                        {sub.name}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400 ml-1.5">
                                        ({sub.feature_key})
                                      </span>
                                      <p className="text-[11px] text-slate-500">{sub.description}</p>
                                    </div>
                                  </label>

                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isSubEnabled ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-500'
                                      }`}
                                  >
                                    {isSubEnabled ? 'Active' : 'Off'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Save & Publish Action Bar */}
            <div className="border-t border-slate-100 pt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex-1 max-w-md">
                <input
                  type="text"
                  placeholder="Reason for change (audited)..."
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white"
                />
              </div>

              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setShowPublishPreview(true)}
                  disabled={liveChanges.changedCount === 0}
                >
                  Preview Changes ({liveChanges.changedCount})
                </Button>
                <Button
                  variant="primary"
                  onClick={() => saveFeaturesMutation.mutate()}
                  disabled={saveFeaturesMutation.isPending || liveChanges.changedCount === 0}
                >
                  {saveFeaturesMutation.isPending ? (
                    <RefreshCw className="w-4 h-4 mr-1.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  )}
                  Publish Configuration
                </Button>
              </div>
            </div>
          </div>

          {/* Change History Drawer */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <h4 className="font-bold text-sm text-slate-900">Configuration Change History</h4>
            </div>

            {featureHistory.length === 0 ? (
              <p className="text-xs text-slate-400">No previous changes recorded for this company.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Version</th>
                      <th className="p-2.5">Date & Time</th>
                      <th className="p-2.5">Changed By</th>
                      <th className="p-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {featureHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="p-2.5 font-mono font-bold text-blue-600">v{h.config_version}</td>
                        <td className="p-2.5 text-slate-500">{new Date(h.created_at).toLocaleString()}</td>
                        <td className="p-2.5 font-semibold text-slate-800">{h.changed_by_username || 'System Admin'}</td>
                        <td className="p-2.5 text-slate-600">{h.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Live Preview Modal */}
          {showPublishPreview && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
              <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-slate-900 text-base">Confirm Feature Changes</h3>
                  <button
                    type="button"
                    onClick={() => setShowPublishPreview(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="font-bold text-emerald-700 block mb-1">
                      Enabling ({liveChanges.newlyEnabled.length}):
                    </span>
                    {liveChanges.newlyEnabled.length === 0 ? (
                      <span className="text-slate-400 italic">None</span>
                    ) : (
                      <ul className="list-disc list-inside text-slate-700 space-y-0.5">
                        {liveChanges.newlyEnabled.map((item) => (
                          <li key={item.feature_key}>
                            {item.name} <span className="font-mono text-slate-400">({item.feature_key})</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <span className="font-bold text-rose-700 block mb-1">
                      Disabling ({liveChanges.newlyDisabled.length}):
                    </span>
                    {liveChanges.newlyDisabled.length === 0 ? (
                      <span className="text-slate-400 italic">None</span>
                    ) : (
                      <ul className="list-disc list-inside text-slate-700 space-y-0.5">
                        {liveChanges.newlyDisabled.map((item) => (
                          <li key={item.feature_key}>
                            {item.name} <span className="font-mono text-slate-400">({item.feature_key})</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                  <Button variant="secondary" onClick={() => setShowPublishPreview(false)}>
                    Back to Edit
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => saveFeaturesMutation.mutate()}
                    disabled={saveFeaturesMutation.isPending}
                  >
                    Confirm & Publish
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. FEATURE REGISTRY (LIVE SERVER CATALOG)                */}
      {/* ======================================================== */}
      {activeTab === 'registry' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Global Enterprise Feature Registry</h3>
              <p className="text-xs text-slate-500 mt-1">
                Live server-side catalog of ERP modules, sub-features, dependency rules, and global kill-switches.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search feature key or name..."
                value={registrySearch}
                onChange={(e) => setRegistrySearch(e.target.value)}
                className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50"
              />
              <select
                value={registryStatusFilter}
                onChange={(e) => setRegistryStatusFilter(e.target.value as 'ALL' | 'ENABLED' | 'DISABLED')}
                className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50"
              >
                <option value="ALL">All States</option>
                <option value="ENABLED">Globally Enabled</option>
                <option value="DISABLED">Globally Disabled</option>
              </select>
            </div>
          </div>

          {registryLoading ? (
            <div className="p-8 text-center text-slate-400 text-xs">Loading live feature registry...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Feature Key</th>
                    <th className="p-3">Display Name</th>
                    <th className="p-3">Scope / Parent</th>
                    <th className="p-3">Dependencies</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Global Switch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {featureRegistry
                    .filter((f) => {
                      if (registryStatusFilter === 'ENABLED' && !f.globally_enabled) return false;
                      if (registryStatusFilter === 'DISABLED' && f.globally_enabled) return false;
                      if (registrySearch) {
                        const q = registrySearch.toLowerCase();
                        return (
                          f.feature_key.toLowerCase().includes(q) ||
                          f.name.toLowerCase().includes(q) ||
                          (f.description || '').toLowerCase().includes(q)
                        );
                      }
                      return true;
                    })
                    .map((f) => (
                      <tr key={f.feature_key} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono font-bold text-blue-600">{f.feature_key}</td>
                        <td className="p-3 font-semibold text-slate-900">{f.name}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                            {f.is_module ? 'MODULE' : f.parent_module || 'FEATURE'}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-slate-500">
                          {f.dependencies && f.dependencies.length > 0 ? f.dependencies.join(', ') : 'None'}
                        </td>
                        <td className="p-3 text-slate-600">{f.description || '—'}</td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant={f.globally_enabled ? 'secondary' : 'primary'}
                            disabled={toggleGlobalFeatureMutation.isPending}
                            onClick={() =>
                              toggleGlobalFeatureMutation.mutate({
                                featureKey: f.feature_key,
                                enabled: !f.globally_enabled,
                              })
                            }
                          >
                            {f.globally_enabled ? 'Disable Globally' : 'Enable Globally'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 6. PLATFORM USER MANAGEMENT                              */}
      {/* ======================================================== */}
      {activeTab === 'users' && (
        <GlobalUserDirectoryPanel companies={companies} />
      )}

      {/* ======================================================== */}
      {/* 7. GLOBAL ROLES & MATRIX                                 */}
      {/* ======================================================== */}
      {activeTab === 'roles' && (
        <RbacMatrixEditor
          title="Global Role Management & Permission Matrix"
          subtitle="Configure platform-level roles and default module-action permission rules across all 13 ERP modules."
          roles={platformRoles}
          scope="PLATFORM"
          isSaving={savePlatformRoleMutation.isPending}
          onSaveRole={async (roleId, payload) => {
            await savePlatformRoleMutation.mutateAsync({ roleId, payload });
          }}
        />
      )}

      {/* ======================================================== */}
      {/* 8. AUDIT LOGS & ACCESS GRANTS                            */}
      {/* ======================================================== */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          {/* Audited Cross-Company Access Grant Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h4 className="font-bold text-slate-900 text-sm">Emergency Cross-Company Support Access</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Time-limited, cryptographically audited administrative access to customer tenants for troubleshooting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={grantForm.target_tenant_id}
                onChange={(e) => setGrantForm((p) => ({ ...p, target_tenant_id: e.target.value }))}
                className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
              >
                <option value="">Select Target Company...</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.slug})
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Support ticket # or reason..."
                value={grantForm.reason}
                onChange={(e) => setGrantForm((p) => ({ ...p, reason: e.target.value }))}
                className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
              />

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={grantForm.duration_minutes}
                  onChange={(e) => setGrantForm((p) => ({ ...p, duration_minutes: Number(e.target.value) }))}
                  className="w-24 border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white"
                />
                <span className="text-xs text-slate-500">mins</span>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => grantAccessMutation.mutate()}
                  disabled={!grantForm.target_tenant_id || !grantForm.reason || grantAccessMutation.isPending}
                >
                  Grant Access
                </Button>
              </div>
            </div>

            {crossGrants.length > 0 && (
              <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <span className="font-bold text-xs text-amber-900 block mb-1">Active Time-Limited Grants:</span>
                <ul className="text-xs text-amber-800 space-y-1.5">
                  {crossGrants.map((g) => (
                    <li key={g.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Target: <strong>{companies.find((c) => c.id === g.target_tenant_id)?.name ?? g.target_tenant_id}</strong> &mdash; Reason: {g.reason}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px]">
                          Expires: {new Date(g.expires_at).toLocaleTimeString()}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={revokeGrantMutation.isPending}
                          onClick={() => revokeGrantMutation.mutate(g.id)}
                        >
                          <Trash2 className="w-3 h-3 mr-1" />
                          Revoke
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Audit Logs Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Platform Security & Audit Log Stream</h3>
                <span className="text-xs text-slate-500">
                  Showing {auditLogs.length} immutable security events
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={auditFilters.companyId}
                  onChange={(e) => setAuditFilters((p) => ({ ...p, companyId: e.target.value }))}
                  aria-label="Filter audit logs by company"
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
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
                  placeholder="Event type..."
                  value={auditFilters.eventType}
                  onChange={(e) => setAuditFilters((p) => ({ ...p, eventType: e.target.value }))}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 w-36"
                />
                <select
                  value={auditFilters.outcome}
                  onChange={(e) => setAuditFilters((p) => ({ ...p, outcome: e.target.value }))}
                  aria-label="Filter audit logs by outcome"
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50"
                >
                  <option value="">All Outcomes</option>
                  <option value="SUCCESS">Success</option>
                  <option value="DENIED">Denied</option>
                  <option value="FAILURE">Failure</option>
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={exportAuditCsvMutation.isPending}
                  onClick={() => exportAuditCsvMutation.mutate()}
                >
                  <Download className="w-3.5 h-3.5 mr-1" />
                  Export CSV
                </Button>
              </div>
            </div>

            {auditLoading ? (
              <div className="p-8 text-center text-slate-400 text-xs">Loading audit events...</div>
            ) : auditLogs.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">No audit events match the active filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Timestamp</th>
                      <th className="p-3">Actor</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">Tenant</th>
                      <th className="p-3">Source</th>
                      <th className="p-3">Reason / Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-500">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="p-3 font-sans font-bold text-slate-900">{log.username || 'System'}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold">
                            {log.feature_key || log.module_name || 'CONFIG_CHANGE'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">{log.company_id || '-'}</td>
                        <td className="p-3 text-slate-500">{log.action_source || 'WEB_UI'}</td>
                        <td className="p-3 font-sans text-slate-600 truncate max-w-xs">
                          {log.reason || (log.new_value ? String(log.new_value) : '-')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 9. LIVE SYSTEM HEALTH                                    */}
      {/* ======================================================== */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              {systemHealth?.checked_at
                ? `Last probe: ${new Date(systemHealth.checked_at).toLocaleString()}`
                : 'Awaiting live probe response...'}
            </p>
            <Button size="sm" variant="secondary" onClick={() => void refetchHealth()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Run Health Probe
            </Button>
          </div>

          {healthLoading ? (
            <div className="p-8 text-center text-slate-400 text-xs bg-white border border-slate-200 rounded-2xl">
              Probing backend database, cache, and runtime health...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-800">PostgreSQL Primary</span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      systemHealth?.database?.status === 'UP' ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </div>
                <div className="text-2xl font-bold text-slate-900">
                  {systemHealth?.database?.status ?? 'UNKNOWN'}
                </div>
                <p className="text-xs text-slate-500">
                  {systemHealth?.database?.active_connections != null
                    ? `Pool ${systemHealth.database.active_connections}/${systemHealth.database.max_connections ?? '?'} · Latency ${systemHealth.database.latency_ms ?? '-'}ms`
                    : `Latency ${systemHealth?.database?.latency_ms ?? '-'}ms`}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-800">Redis Cache</span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      systemHealth?.redis?.status === 'UP'
                        ? 'bg-emerald-500'
                        : systemHealth?.redis?.status === 'NOT_CONFIGURED'
                          ? 'bg-slate-400'
                          : 'bg-amber-500'
                    }`}
                  />
                </div>
                <div className="text-2xl font-bold text-slate-900">
                  {systemHealth?.redis?.status ?? 'UNKNOWN'}
                </div>
                <p className="text-xs text-slate-500">
                  {systemHealth?.redis?.latency_ms != null
                    ? `PING latency ${systemHealth.redis.latency_ms}ms`
                    : systemHealth?.redis?.error || 'Optional distributed cache'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-800">JVM Runtime</span>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                </div>
                <div className="text-2xl font-bold text-slate-900">
                  {systemHealth?.jvm?.heap_usage_pct != null
                    ? `${systemHealth.jvm.heap_usage_pct}% Heap`
                    : systemHealth?.status ?? 'UNKNOWN'}
                </div>
                <p className="text-xs text-slate-500">
                  {systemHealth?.jvm
                    ? `${systemHealth.jvm.heap_used_mb ?? 0}/${systemHealth.jvm.heap_max_mb ?? 0} MB · ${systemHealth.jvm.active_threads ?? 0} threads · ${systemHealth.jvm.available_processors ?? 0} vCPUs`
                    : 'No runtime metrics returned'}
                </p>
              </div>
            </div>
          )}

          {/* Per-Company Live Diagnostic Probe */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="font-bold text-slate-900 text-sm">Tenant Health Diagnostic</h4>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                aria-label="Select company for health check"
                className="text-xs border border-slate-300 rounded-xl px-3 py-1.5 bg-white"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.slug})
                  </option>
                ))}
              </select>
            </div>

            {companyHealth ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                  <span className="text-slate-500">Tenant Status:</span>
                  <div className="font-bold text-slate-900">{companyHealth.status}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                  <span className="text-slate-500">Active Users:</span>
                  <div className="font-mono font-bold text-slate-900">{companyHealth.active_users}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                  <span className="text-slate-500">Enabled Features:</span>
                  <div className="font-mono font-bold text-slate-900">{companyHealth.enabled_feature_count}</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                  <span className="text-slate-500">Config Version:</span>
                  <div className="font-mono font-bold text-slate-900">
                    v{companyHealth.config_version} ({companyHealth.healthy ? 'Healthy' : 'Attention'})
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Select a company to inspect its live tenant status.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
