import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { CustomerResponse, ProjectResponse, ProductResponse, WorkCenterResponse } from '@yasrah/api-client';
import { customersApi, projectsApi, productsApi, workCentersApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { TableSkeleton } from '../../../shared/components/Loading';
import { ConfirmModal } from '../../../shared/components/ConfirmDialog';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import api from '../../../shared/api/client';
import {
  Plus,
  Building2,
  FolderKanban,
  Package,
  Cpu,
  Edit,
  Trash2,
  Search,
  X,
} from 'lucide-react';

type MasterDataType = 'customers' | 'projects' | 'products' | 'work-centers';
type MasterDataItem = {
  id: string;
  name: string;
  code?: string | null;
  customer_id?: string;
  product_type?: string;
  lites_per_unit?: number;
  stage?: string;
  active?: boolean;
};

const TABS: Array<{ id: MasterDataType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'customers', label: 'Customers', icon: Building2 },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'work-centers', label: 'Work Centers', icon: Cpu },
];

const customerSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  code: z.string().optional(),
});

const projectSchema = z.object({
  customer_id: z.string().min(1, 'Customer is required'),
  name: z.string().min(1, 'Name is required'),
  code: z.string().optional(),
});

const productSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(1, 'Name is required'),
  product_type: z.string().min(1, 'Product type is required'),
  lites_per_unit: z.coerce.number().int().min(1).default(2),
});

const workCenterSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(1, 'Name is required'),
  stage: z.string().min(1, 'Stage is required'),
  active: z.boolean().default(true),
});

export function MasterDataPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as MasterDataType) || 'customers';
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [showModal, setShowModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  const [editingItem, setEditingItem] = useState<MasterDataItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const modalRef = useFocusTrap(showModal, () => setShowModal(false));

  const { data: customers, isLoading: loadingCustomers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.list(),
  });

  const { data: projects, isLoading: loadingProjects } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const { data: products, isLoading: loadingProducts } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsApi.list(),
  });

  const { data: workCenters, isLoading: loadingWorkCenters } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(),
  });

  const createCustomerMutation = useMutation({
    mutationFn: (data: { name: string; code?: string }) => customersApi.create(data),
    onSuccess: () => {
      toast.success('Customer created');
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      setShowModal(false);
      setEditingItem(null);
    },
    onError: (err) => toast.error('Could not create customer', getApiErrorMessage(err)),
  });

  const createProjectMutation = useMutation({
    mutationFn: (data: { customer_id: string; name: string; code?: string }) => projectsApi.create(data),
    onSuccess: () => {
      toast.success('Project created');
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setShowModal(false);
      setEditingItem(null);
    },
    onError: (err) => toast.error('Could not create project', getApiErrorMessage(err)),
  });

  const createProductMutation = useMutation({
    mutationFn: (data: { code: string; name: string; product_type: string; lites_per_unit?: number }) =>
      productsApi.create(data),
    onSuccess: () => {
      toast.success('Product created');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      setShowModal(false);
      setEditingItem(null);
    },
    onError: (err) => toast.error('Could not create product', getApiErrorMessage(err)),
  });

  const createWorkCenterMutation = useMutation({
    mutationFn: (data: { code: string; name: string; stage: string; active?: boolean }) =>
      workCentersApi.create(data),
    onSuccess: () => {
      toast.success('Work center created');
      void queryClient.invalidateQueries({ queryKey: ['work-centers'] });
      setShowModal(false);
      setEditingItem(null);
    },
    onError: (err) => toast.error('Could not create work center', getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, type }: { id: string; type: MasterDataType }) =>
      api.delete(`/api/v1/${type}/${id}`),
    onSuccess: (_result, { type }) => {
      const label = TABS.find((tab) => tab.id === type)?.label.replace(/s$/, '') || 'Record';
      toast.success(`${label} deleted`);
      void queryClient.invalidateQueries({ queryKey: [type] });
      setShowDeleteConfirm(null);
    },
    onError: (err, { type }) => {
      const label = TABS.find((tab) => tab.id === type)?.label.replace(/s$/, '') || 'record';
      toast.error(`Could not delete ${label.toLowerCase()}`, getApiErrorMessage(err));
    },
  });

  const isLoading = loadingCustomers || loadingProjects || loadingProducts || loadingWorkCenters;

  const filteredData = (() => {
    const q = searchQuery.toLowerCase();
    switch (activeTab) {
      case 'customers':
        return (customers || []).filter(
          (c) => c.name.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q))
        );
      case 'projects':
        return (projects || []).filter(
          (p) => p.name.toLowerCase().includes(q) || (p.code && p.code.toLowerCase().includes(q))
        );
      case 'products':
        return (products || []).filter(
          (p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
        );
      case 'work-centers':
        return (workCenters || []).filter(
          (w) => w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q)
        );
      default:
        return [];
    }
  })();

  const handleCreate = () => {
    setEditingItem(null);
    setShowModal(true);
  };

  const handleEdit = (item: MasterDataItem) => {
    setEditingItem(item);
    setShowModal(true);
  };

  const handleDelete = (id: string, name: string) => {
    setShowDeleteConfirm({ id, name });
  };

  const handleTabChange = (tabId: MasterDataType) => {
    setSearchParams({ tab: tabId });
    setSearchQuery('');
    setEditingItem(null);
    setShowModal(false);
    setShowDeleteConfirm(null);
  };

  const renderModal = () => {
    if (!showModal) return null;

    const isEdit = Boolean(editingItem);

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const formData = new FormData(e.target as HTMLFormElement);
      const data = Object.fromEntries(formData.entries());

      switch (activeTab) {
        case 'customers': {
          const result = customerSchema.safeParse(data);
          if (!result.success) {
            toast.error('Validation Error', result.error.issues[0].message);
            return;
          }
          createCustomerMutation.mutate(result.data);
          break;
        }
        case 'projects': {
          const result = projectSchema.safeParse(data);
          if (!result.success) {
            toast.error('Validation Error', result.error.issues[0].message);
            return;
          }
          createProjectMutation.mutate(result.data);
          break;
        }
        case 'products': {
          const result = productSchema.safeParse(data);
          if (!result.success) {
            toast.error('Validation Error', result.error.issues[0].message);
            return;
          }
          createProductMutation.mutate(result.data);
          break;
        }
        case 'work-centers': {
          const result = workCenterSchema.safeParse({
            ...data,
            active: data.active === 'true',
          });
          if (!result.success) {
            toast.error('Validation Error', result.error.issues[0].message);
            return;
          }
          createWorkCenterMutation.mutate(result.data);
          break;
        }
      }
    };

    const mutation =
      activeTab === 'customers'
        ? createCustomerMutation
        : activeTab === 'projects'
          ? createProjectMutation
          : activeTab === 'products'
            ? createProductMutation
            : createWorkCenterMutation;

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
              {isEdit ? 'Edit' : 'Create'} {TABS.find((t) => t.id === activeTab)?.label?.slice(0, -1)}
            </h3>
            <button
              onClick={() => setShowModal(false)}
              className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded focus-ring"
              disabled={mutation.isPending}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {activeTab === 'customers' && (
              <>
                <div>
                  <label className="label">
                    Name <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="name"
                    defaultValue={editingItem?.name || ''}
                    className="input"
                    placeholder="Customer name"
                    required
                  />
                </div>
                <div>
                  <label className="label">Code</label>
                  <input
                    name="code"
                    defaultValue={editingItem?.code || ''}
                    className="input"
                    placeholder="Customer code"
                  />
                </div>
              </>
            )}

            {activeTab === 'projects' && (
              <>
                <div>
                  <label className="label">
                    Customer <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <select name="customer_id" className="input" defaultValue={editingItem?.customer_id || ''} required>
                    <option value="">Select customer...</option>
                    {(customers || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">
                    Name <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="name"
                    defaultValue={editingItem?.name || ''}
                    className="input"
                    placeholder="Project name"
                    required
                  />
                </div>
                <div>
                  <label className="label">Code</label>
                  <input
                    name="code"
                    defaultValue={editingItem?.code || ''}
                    className="input"
                    placeholder="Project code"
                  />
                </div>
              </>
            )}

            {activeTab === 'products' && (
              <>
                <div>
                  <label className="label">
                    Code <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="code"
                    defaultValue={editingItem?.code || ''}
                    className="input"
                    placeholder="Product code"
                    required
                  />
                </div>
                <div>
                  <label className="label">
                    Name <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="name"
                    defaultValue={editingItem?.name || ''}
                    className="input"
                    placeholder="Product name"
                    required
                  />
                </div>
                <div>
                  <label className="label">
                    Product Type <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <select
                    name="product_type"
                    className="input"
                    defaultValue={editingItem?.product_type || ''}
                    required
                  >
                    <option value="">Select type...</option>
                    <option value="IGU">IGU (Insulated Glass Unit)</option>
                    <option value="DGU">DGU (Double Glazing Unit)</option>
                    <option value="MONOLITHIC">Monolithic</option>
                    <option value="LAMINATED">Laminated</option>
                    <option value="TEMPERED">Tempered</option>
                  </select>
                </div>
                <div>
                  <label className="label">Lites per Unit</label>
                  <input
                    name="lites_per_unit"
                    type="number"
                    defaultValue={editingItem?.lites_per_unit || 2}
                    className="input"
                    min={1}
                  />
                </div>
              </>
            )}

            {activeTab === 'work-centers' && (
              <>
                <div>
                  <label className="label">
                    Code <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="code"
                    defaultValue={editingItem?.code || ''}
                    className="input"
                    placeholder="WC-XXX-XX"
                    required
                  />
                </div>
                <div>
                  <label className="label">
                    Name <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <input
                    name="name"
                    defaultValue={editingItem?.name || ''}
                    className="input"
                    placeholder="Work center name"
                    required
                  />
                </div>
                <div>
                  <label className="label">
                    Stage <span className="text-[var(--color-status-danger-text)]">*</span>
                  </label>
                  <select name="stage" className="input" defaultValue={editingItem?.stage || ''} required>
                    <option value="">Select stage...</option>
                    <option value="CUTTING">Cutting</option>
                    <option value="GRINDING">Grinding</option>
                    <option value="TEMPERING">Tempering</option>
                    <option value="ASSEMBLY">Assembly</option>
                    <option value="QC">Quality Control</option>
                    <option value="PACKING">Packing</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="active"
                    id="active"
                    defaultChecked={editingItem?.active !== false}
                    className="w-4 h-4"
                  />
                  <label htmlFor="active" className="text-sm text-[var(--color-text-secondary)]">
                    Active
                  </label>
                </div>
              </>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowModal(false)}
                disabled={mutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={mutation.isPending}>
                {isEdit ? 'Update' : 'Create'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderTable = () => {
    switch (activeTab) {
      case 'customers':
        return (
          <DataTable
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (row: CustomerResponse) => (
                  <span className="font-mono font-medium">{row.code || '—'}</span>
                ),
                sortable: true,
              },
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'created_at',
                header: 'Created',
                render: (row: CustomerResponse) =>
                  new Date(row.created_at).toLocaleDateString(),
                sortable: true,
              },
              {
                key: 'actions',
                header: '',
                render: (row: CustomerResponse) => (
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(row)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(row.id, row.name)}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    </Button>
                  </div>
                ),
                align: 'right',
              },
            ]}
            data={filteredData as CustomerResponse[]}
            keyExtractor={(row) => row.id}
            emptyMessage="No customers found"
            sortable
            ariaLabel="Customers list"
          />
        );

      case 'projects':
        return (
          <DataTable
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (row: ProjectResponse) => (
                  <span className="font-mono font-medium">{row.code || '—'}</span>
                ),
                sortable: true,
              },
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'customer_name',
                header: 'Customer',
                sortable: true,
              },
              {
                key: 'created_at',
                header: 'Created',
                render: (row: ProjectResponse) =>
                  new Date(row.created_at).toLocaleDateString(),
                sortable: true,
              },
              {
                key: 'actions',
                header: '',
                render: (row: ProjectResponse) => (
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(row)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(row.id, row.name)}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    </Button>
                  </div>
                ),
                align: 'right',
              },
            ]}
            data={filteredData as ProjectResponse[]}
            keyExtractor={(row) => row.id}
            emptyMessage="No projects found"
            sortable
            ariaLabel="Projects list"
          />
        );

      case 'products':
        return (
          <DataTable
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (row: ProductResponse) => (
                  <span className="font-mono font-medium">{row.code}</span>
                ),
                sortable: true,
              },
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'product_type',
                header: 'Type',
                sortable: true,
              },
              {
                key: 'lites_per_unit',
                header: 'Lites/Unit',
                align: 'right',
                sortable: true,
              },
              {
                key: 'actions',
                header: '',
                render: (row: ProductResponse) => (
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(row)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(row.id, row.name)}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    </Button>
                  </div>
                ),
                align: 'right',
              },
            ]}
            data={filteredData as ProductResponse[]}
            keyExtractor={(row) => row.id}
            emptyMessage="No products found"
            sortable
            ariaLabel="Products list"
          />
        );

      case 'work-centers':
        return (
          <DataTable
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (row: WorkCenterResponse) => (
                  <span className="font-mono font-medium">{row.code}</span>
                ),
                sortable: true,
              },
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'stage',
                header: 'Stage',
                sortable: true,
              },
              {
                key: 'active',
                header: 'Status',
                render: (row: WorkCenterResponse) => (
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${row.active
                        ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
                        : 'bg-[var(--color-bg-primary)] text-[var(--color-text-muted)]'
                      }`}
                  >
                    {row.active ? 'Active' : 'Inactive'}
                  </span>
                ),
                sortable: true,
              },
              {
                key: 'actions',
                header: '',
                render: (row: WorkCenterResponse) => (
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => handleEdit(row)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(row.id, row.name)}
                    >
                      <Trash2 className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    </Button>
                  </div>
                ),
                align: 'right',
              },
            ]}
            data={filteredData as WorkCenterResponse[]}
            keyExtractor={(row) => row.id}
            emptyMessage="No work centers found"
            sortable
            ariaLabel="Work centers list"
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2">
            <span>Insights & Administration</span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--color-text-secondary)] font-medium">Master Data</span>
          </nav>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Master Data Management</h1>
          <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">
            Manage customers, projects, products, and work centers for the manufacturing system.
          </p>
        </div>
        <Button type="button" variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={handleCreate}>
          Create New
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-ring ${activeTab === tab.id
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
        <div className="flex items-center gap-3 mb-4">
          <Search className="w-4 h-4 text-[var(--color-text-muted)]" />
          <input
            type="search"
            placeholder={`Search ${TABS.find((t) => t.id === activeTab)?.label?.toLowerCase()}...`}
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

        {isLoading ? (
          <TableSkeleton rows={6} columns={4} />
        ) : (
          renderTable()
        )}
      </div>

      {renderModal()}

      {showDeleteConfirm && (
        <ConfirmModal
          isOpen
          onClose={() => setShowDeleteConfirm(null)}
          onConfirm={() => deleteMutation.mutate({ id: showDeleteConfirm.id, type: activeTab })}
          title={`Delete ${showDeleteConfirm.name}?`}
          message="This action cannot be undone. Are you sure you want to proceed?"
          confirmText="Delete"
          cancelText="Cancel"
          variant="danger"
          loading={deleteMutation.isPending}
        />
      )}
    </div>
  );
}
