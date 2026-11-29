import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { JobCardResponse } from '@yasrah/api-client';
import { jobCardsApi } from '../../../shared/api/endpoints';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { Plus, RefreshCw, Search, Eye, Lock, QrCode } from 'lucide-react';
import { format } from 'date-fns';
import { ErrorState } from '../../../shared/components/ui';

const STATUS_OPTIONS = [
  { value: '', label: 'All Job Cards' },
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PRODUCTION', label: 'In Production' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'LOCKED', label: 'Locked' },
] as const;

export function JobCardListPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data: jobCards, isLoading, error, refetch } = useQuery({
    queryKey: ['job-cards', statusFilter, search],
    queryFn: () => jobCardsApi.list(statusFilter || undefined),
  });

  const handleGenerateJobCard = async () => {
    navigate('/orders');
  };

  const columns = useMemo(() => [
    {
      key: 'job_card_no',
      header: 'Job Card Number',
      render: (row: JobCardResponse) => (
        <span className="font-mono font-medium text-[var(--color-text-primary)] hover:text-[var(--color-brand-primary)] transition-colors cursor-pointer" onClick={() => navigate(`/job-cards/${row.id}`)}>
          {row.job_card_no}
        </span>
      ),
      sortable: true,
    },
    { key: 'status', header: 'Status', sortable: true, render: (row: JobCardResponse) => <StatusBadge status={row.status} size="sm" /> },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      render: (row: JobCardResponse) => row.created_at ? format(new Date(row.created_at), 'MMM d, yyyy HH:mm') : '—',
    },
    {
      key: 'qr_expires_at',
      header: 'QR Expires',
      render: (row: JobCardResponse) => row.qr_expires_at ? format(new Date(row.qr_expires_at), 'MMM d, yyyy HH:mm') : '—',
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      render: (row: JobCardResponse) => (
        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => navigate(`/job-cards/${row.id}`)}
            aria-label={`View job card ${row.job_card_no}`}
          >
            View
          </Button>
          {row.status !== 'CLOSED' && row.status !== 'LOCKED' && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Lock className="w-3.5 h-3.5" />}
              onClick={() => navigate(`/job-cards/${row.id}`)}
              aria-label={`Manage job card ${row.job_card_no}`}
            >
              Manage
            </Button>
          )}
        </div>
      ),
    },
  ], [navigate]);

  const data = jobCards || [];

  if (isLoading && !jobCards) {
    return (
      <div className="space-y-6" role="status" aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-display-md text-[var(--color-text-primary)]">Job Cards</h1>
            <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">Manage job card travelers and track production routing progress.</p>
          </div>
        </div>
        <TableSkeleton rows={8} columns={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Could not load job cards"
          message={getApiErrorMessage(error, 'Error communicating with manufacturing database')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const filteredData = data.filter((jc) => {
    if (statusFilter && jc.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return jc.job_card_no.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2" aria-label="Breadcrumb">
            <span>Manufacturing</span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--color-text-secondary)] font-medium">Job Cards</span>
          </nav>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Job Cards</h1>
          <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">Track job card travelers through all six production departments.</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            type="button"
            variant="secondary"
            leftIcon={<QrCode className="w-4 h-4 text-blue-600" />}
            onClick={() => navigate('/scan')}
            className="sm:w-auto"
          >
            Open Scan Station
          </Button>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleGenerateJobCard}
            className="sm:w-auto"
          >
            Create from Order
          </Button>
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setStatusFilter(option.value)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-150 focus-ring ${statusFilter === option.value
                    ? 'bg-[var(--color-brand-primary)] text-white shadow-sm'
                    : 'bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-brand-primary)]/10 hover:text-[var(--color-brand-primary)]'
                  }`}
                aria-pressed={statusFilter === option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by job card number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9"
              aria-label="Search job cards"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void refetch()}
          >
            Refresh
          </Button>
        </div>

        <DataTable
          columns={columns}
          data={filteredData}
          keyExtractor={(row) => row.id}
          emptyMessage="No job cards found"
          emptyAction={{ label: 'Create Production Order', onClick: handleGenerateJobCard }}
          sortable
          ariaLabel="Job cards list"
          pagination={{ pageSize: 10 }}
        />
      </div>
    </div>
  );
}
