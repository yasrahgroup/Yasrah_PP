import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { companyAdminApi, languageApi, type SaveRbacRolePayload } from '../../../shared/api/endpoints';
import { RbacMatrixEditor } from '../../platform-admin/components/RbacMatrixEditor';
import { DepartmentAccessPanel, CompanyRbacAuditPanel } from '../components/DepartmentAccessPanel';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { TableSkeleton } from '../../../shared/components/Loading';
import { ConfirmModal } from '../../../shared/components/ConfirmDialog';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';
import { useAppToast } from '../../../App';
import { useAuth } from '../../../platform/authentication/auth-context';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  Users,
  Shield,
  Settings,
  Plus,
  Edit,
  Trash2,
  Search,
  X,
  Key,
  UserCog,
  Languages,
} from 'lucide-react';
import { useFeatures } from '../../../platform/features/FeatureContext';
import { useLanguage, type SupportedLanguage } from '../../../i18n/LanguageProvider';

type SettingsTab = 'users' | 'roles' | 'departments' | 'history' | 'config' | 'language';

const TABS = [
  { id: 'users' as SettingsTab, label: 'Company Users', icon: Users },
  { id: 'roles' as SettingsTab, label: 'Roles & Module Matrix', icon: Shield },
  { id: 'departments' as SettingsTab, label: 'Department Access', icon: UserCog },
  { id: 'history' as SettingsTab, label: 'Role History & Audit', icon: Key },
  { id: 'config' as SettingsTab, label: 'System Configuration', icon: Settings },
  { id: 'language' as SettingsTab, label: 'Language', icon: Languages },
];

const userSchema = z.object({
  username: z.string().min(3, 'Username must be at least 3 characters'),
  full_name: z.string().min(1, 'Full name is required'),
  email: z.string().email('Invalid email address'),
  role: z.string().min(1, 'Role is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as SettingsTab) || 'users';
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { getFeatureStatus } = useFeatures();
  const { language, setTenantLanguage } = useLanguage();

  const [showModal, setShowModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  const [editingItem, setEditingItem] = useState<{ id: string; username: string; full_name: string; email?: string; role: string; created_at: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const modalRef = useFocusTrap(showModal, () => setShowModal(false));

  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => companyAdminApi.listUsers(),
  });

  const { data: rbacRoles = [] } = useQuery({
    queryKey: ['company-rbac-roles'],
    queryFn: () => companyAdminApi.listRbacRoles(),
    enabled: activeTab === 'roles',
  });

  const { data: tenantLanguage, isLoading: languageLoading } = useQuery({
    queryKey: ['tenant-language'],
    queryFn: () => languageApi.get(),
    enabled: activeTab === 'language',
  });

  const saveLanguageMutation = useMutation({
    mutationFn: (selected: SupportedLanguage) => setTenantLanguage(selected),
    onSuccess: () => {
      toast.success('Language preference saved');
      void queryClient.invalidateQueries({ queryKey: ['tenant-language'] });
    },
    onError: (error) => {
      void setTenantLanguage(language);
      toast.error('Could not save language preference', getApiErrorMessage(error));
    },
  });

  const saveCompanyRoleMutation = useMutation({
    mutationFn: ({ roleId, payload }: { roleId: string | null; payload: SaveRbacRolePayload }) =>
      roleId ? companyAdminApi.updateRbacRole(roleId, payload) : companyAdminApi.createRbacRole(payload),
    onSuccess: () => {
      toast.success('Company role saved');
      void queryClient.invalidateQueries({ queryKey: ['company-rbac-roles'] });
    },
    onError: (err) => toast.error('Could not save role', getApiErrorMessage(err)),
  });

  const createUserMutation = useMutation({
    mutationFn: (data: { username: string; full_name: string; email?: string; role: string; password?: string }) =>
      companyAdminApi.createUser({
        username: data.username,
        full_name: data.full_name,
        password: data.password || 'TempPass123!',
        role: data.role,
      }),
    onSuccess: () => {
      toast.success('User created');
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      setShowModal(false);
      setEditingItem(null);
    },
    onError: (err) => toast.error('Could not create user', getApiErrorMessage(err)),
  });

  const updateUserAccessMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      companyAdminApi.updateUser(id, { active }),
    onSuccess: (_result, { active }) => {
      toast.success(active ? 'User reactivated' : 'User deactivated');
      setShowDeleteConfirm(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error('Could not update user', getApiErrorMessage(err)),
  });

  const filteredUsers = (users || []).filter(
    (u) =>
      u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreate = () => {
    setEditingItem(null);
    setShowModal(true);
  };

  const handleEdit = (item: { id: string; username: string; full_name: string; email?: string; role: string; created_at: string }) => {
    setEditingItem(item);
    setShowModal(true);
  };

  const handleDelete = (id: string, name: string) => {
    if (id === currentUser?.id) {
      toast.error('Cannot Delete', 'You cannot delete your own account');
      return;
    }
    setShowDeleteConfirm({ id, name });
  };

  const handleTabChange = (tabId: SettingsTab) => {
    setSearchParams({ tab: tabId });
    setSearchQuery('');
    setEditingItem(null);
    setShowModal(false);
  };

  const renderModal = () => {
    if (!showModal) return null;

    const isEdit = Boolean(editingItem);

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const formData = new FormData(e.target as HTMLFormElement);
      const data = Object.fromEntries(formData.entries());

      const result = userSchema.safeParse({
        ...data,
        password: isEdit ? undefined : data.password,
      });

      if (!result.success) {
        toast.error('Validation Error', result.error.issues[0].message);
        return;
      }

      createUserMutation.mutate(result.data);
    };

    return (
      <div
        className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div ref={modalRef} className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
          <div className="p-6 border-b border-[var(--color-border-subtle)] flex items-center justify-between">
            <h3 id="modal-title" className="text-heading-md text-[var(--color-text-primary)]">
              {isEdit ? 'Edit' : 'Create'} User
            </h3>
            <button
              onClick={() => setShowModal(false)}
              className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded focus-ring"
              disabled={createUserMutation.isPending}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="label">
                Username <span className="text-[var(--color-status-danger-text)]">*</span>
              </label>
              <input
                name="username"
                defaultValue={editingItem?.username || ''}
                className="input"
                placeholder="jdoe"
                required
                disabled={isEdit}
              />
            </div>
            <div>
              <label className="label">
                Full Name <span className="text-[var(--color-status-danger-text)]">*</span>
              </label>
              <input
                name="full_name"
                defaultValue={editingItem?.full_name || ''}
                className="input"
                placeholder="John Doe"
                required
              />
            </div>
            <div>
              <label className="label">
                Email <span className="text-[var(--color-status-danger-text)]">*</span>
              </label>
              <input
                name="email"
                type="email"
                defaultValue={editingItem?.email || ''}
                className="input"
                placeholder="john@example.com"
                required
              />
            </div>
            <div>
              <label className="label">
                Role <span className="text-[var(--color-status-danger-text)]">*</span>
              </label>
              <select name="role" className="input" defaultValue={editingItem?.role || ''} required>
                <option value="">Select role...</option>
                <option value="ADMIN">Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="OPERATOR">Operator</option>
                <option value="QC">Quality Control</option>
                <option value="PACKING">Packing</option>
                <option value="AUDITOR">Auditor</option>
              </select>
            </div>
            {!isEdit && (
              <div>
                <label className="label">
                  Password <span className="text-[var(--color-status-danger-text)]">*</span>
                </label>
                <input
                  name="password"
                  type="password"
                  className="input"
                  placeholder="Min 6 characters"
                  required
                />
              </div>
            )}
            <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowModal(false)}
                disabled={createUserMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" loading={createUserMutation.isPending}>
                {isEdit ? 'Update' : 'Create'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderUsersTab = () => {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 mb-4">
          <Search className="w-4 h-4 text-[var(--color-text-muted)]" />
          <input
            type="search"
            placeholder="Search users..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input flex-1 max-w-md"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {usersLoading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : (
          <DataTable
            columns={[
              {
                key: 'username',
                header: 'Username',
                render: (row: { id: string; username: string; full_name: string; email?: string; role: string; created_at: string }) => (
                  <div className="flex items-center gap-2">
                    <UserCog className="w-4 h-4 text-[var(--color-text-muted)]" />
                    <span className="font-mono font-medium">{row.username}</span>
                  </div>
                ),
                sortable: true,
              },
              { key: 'full_name', header: 'Full Name', sortable: true },
              { key: 'email', header: 'Email', sortable: true },
              {
                key: 'role',
                header: 'Role',
                render: (row: { id: string; username: string; full_name: string; email?: string; role: string; created_at: string }) => (
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]">
                    {row.role}
                  </span>
                ),
                sortable: true,
              },
              {
                key: 'created_at',
                header: 'Created',
                render: (row: { id: string; username: string; full_name: string; email?: string; role: string; created_at: string }) => new Date(row.created_at).toLocaleDateString(),
                sortable: true,
              },
              {
                key: 'actions',
                header: '',
                render: (row: { id: string; username: string; full_name: string; email?: string; role: string; created_at: string }) => (
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(row)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(row.id, row.username)}
                      disabled={row.id === currentUser?.id}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    </Button>
                  </div>
                ),
                align: 'right',
              },
            ]}
            data={filteredUsers}
            keyExtractor={(row) => row.id}
            emptyMessage="No users found"
            sortable
            ariaLabel="Users list"
          />
        )}
      </div>
    );
  };



  const renderLanguageTab = () => {
      if (getFeatureStatus('LANGUAGE_ENABLED') !== 'ENABLED') {
        return (
          <div className="p-6">
            <h3 className="text-heading-md text-[var(--color-text-primary)] flex items-center gap-2">
              <Languages className="w-5 h-5" />
              Language
            </h3>
            <p className="mt-2 text-body-md text-[var(--color-text-secondary)]">
              Multilingual support is disabled. The application is enforced to English.
            </p>
          </div>
        );
      }

      return (
        <div className="p-6 space-y-4">
          <div>
            <h3 className="text-heading-md text-[var(--color-text-primary)] flex items-center gap-2">
              <Languages className="w-5 h-5" />
              Language
            </h3>
            <p className="mt-1 text-body-sm text-[var(--color-text-secondary)]">
              Set the tenant-wide default used by web and mobile.
            </p>
          </div>
          <label className="block max-w-sm">
            <span className="label">Tenant language</span>
            <select
              className="input"
              value={tenantLanguage?.language ?? language}
              disabled={languageLoading || saveLanguageMutation.isPending}
              onChange={(event) => saveLanguageMutation.mutate(event.target.value as SupportedLanguage)}
            >
              <option value="en">English</option>
              <option value="ar">Arabic</option>
            </select>
          </label>
        </div>
      );
    };

  const renderConfigTab = () => {
    return (
      <div className="space-y-6">
        <div className="card p-6">
          <h3 className="text-heading-md text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <Key className="w-5 h-5" />
            Security Settings
          </h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Password Policy</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">Minimum 6 characters required</p>
              </div>
              <span className="text-sm text-[var(--color-status-success-text)]">Active</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Session Timeout</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">24 hours</p>
              </div>
              <span className="text-sm text-[var(--color-status-success-text)]">Active</span>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h3 className="text-heading-md text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <Settings className="w-5 h-5" />
            System Configuration
          </h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Default Timezone</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">UTC</p>
              </div>
              <span className="text-sm text-[var(--color-text-muted)]">Default</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Date Format</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">MMM d, yyyy</p>
              </div>
              <span className="text-sm text-[var(--color-text-muted)]">Default</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Number Format</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">1,234.56</p>
              </div>
              <span className="text-sm text-[var(--color-text-muted)]">Default</span>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h3 className="text-heading-md text-[var(--color-text-primary)] mb-4">API Configuration</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">API Base URL</p>
                <p className="text-body-sm text-[var(--color-text-muted)] font-mono">/api/v1</p>
              </div>
              <span className="text-sm text-[var(--color-status-success-text)]">Connected</span>
            </div>
            <div className="flex items-center justify-between p-4 bg-[var(--color-bg-primary)] rounded-lg">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Offline Sync</p>
                <p className="text-body-sm text-[var(--color-text-secondary)]">Enabled for mobile devices</p>
              </div>
              <span className="text-sm text-[var(--color-status-success-text)]">Enabled</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2">
            <span>Insights & Administration</span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--color-text-secondary)] font-medium">Settings</span>
          </nav>
          <h1 className="text-display-md text-[var(--color-text-primary)]">System Settings</h1>
          <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">
            Manage users, roles, and system configuration.
          </p>
        </div>
        {activeTab === 'users' && (
          <Button type="button" variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={handleCreate}>
            Create User
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-ring ${
                activeTab === tab.id
                  ? 'bg-[var(--color-brand-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="card">
        {activeTab === 'users' && renderUsersTab()}
        {activeTab === 'roles' && (
          <RbacMatrixEditor
            title="Company Role Management & Module Permission Configuration"
            subtitle="Configure tenant-scoped roles and module-action permissions within your delegation limits."
            roles={rbacRoles}
            scope="COMPANY"
            isSaving={saveCompanyRoleMutation.isPending}
            onSaveRole={async (roleId, payload) => {
              await saveCompanyRoleMutation.mutateAsync({ roleId, payload });
            }}
          />
        )}
        {activeTab === 'departments' && <DepartmentAccessPanel />}
        {activeTab === 'history' && <CompanyRbacAuditPanel />}
        {activeTab === 'config' && renderConfigTab()}
        {activeTab === 'language' && renderLanguageTab()}
      </div>

      {renderModal()}

      {showDeleteConfirm && (
        <ConfirmModal
          isOpen={true}
          onClose={() => setShowDeleteConfirm(null)}
          onConfirm={() => {
            updateUserAccessMutation.mutate({ id: showDeleteConfirm.id, active: false });
          }}
          title={`Deactivate user "${showDeleteConfirm.name}"?`}
          message="The user will immediately lose access to the system. The account and its history are retained and can be reactivated later."
          confirmText="Deactivate"
          cancelText="Cancel"
          variant="danger"
        />
      )}
    </div>
  );
}
