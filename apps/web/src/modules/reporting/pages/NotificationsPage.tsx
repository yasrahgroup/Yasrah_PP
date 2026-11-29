import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { notificationsApi, type NotificationItem } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { Bell, BellRing, Check, CheckCheck, Filter, X, RefreshCw, Archive } from 'lucide-react';

type FilterType = 'all' | 'unread' | 'read';

export function NotificationsPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterType>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data: notifications, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list(),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification marked as read');
    },
    onError: () => {
      toast.error('Failed to mark as read');
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const unread = notifications?.items.filter(n => !n.is_read) || [];
      await Promise.all(unread.map(n => notificationsApi.markRead(n.id)));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
      setSelectedIds(new Set());
    },
    onError: () => {
      toast.error('Failed to mark all as read');
    },
  });

  const filteredNotifications = notifications?.items.filter(n => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'read') return n.is_read;
    return true;
  }) || [];

  const unreadCount = notifications?.unread_count || 0;

  const handleMarkAsRead = (id: string) => {
    markReadMutation.mutate(id);
  };

  const handleMarkAllAsRead = () => {
    markAllReadMutation.mutate();
  };

  const handleToggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const getCategoryIcon = (category?: string) => {
    switch (category?.toLowerCase()) {
      case 'order':
        return '📋';
      case 'job_card':
        return '🔧';
      case 'qc':
        return '✅';
      case 'packing':
        return '📦';
      case 'inventory':
        return '📊';
      case 'system':
        return '⚙️';
      default:
        return '🔔';
    }
  };

  const columns = [
    {
      key: 'select',
      header: '',
      render: (row: NotificationItem) => (
        <input
          type="checkbox"
          checked={selectedIds.has(row.id)}
          onChange={() => handleToggleSelection(row.id)}
          className="w-4 h-4 rounded border-gray-300"
          aria-label={`Select notification ${row.id}`}
        />
      ),
      className: 'w-10',
    },
    {
      key: 'status',
      header: '',
      render: (row: NotificationItem) => (
        <div className="w-2 h-2 rounded-full">
          {row.is_read ? (
            <div className="w-2 h-2 rounded-full bg-[var(--color-text-muted)]" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-[var(--color-brand-primary)] animate-pulse" />
          )}
        </div>
      ),
      className: 'w-8',
    },
    {
      key: 'category',
      header: '',
      render: (row: NotificationItem) => (
        <span className="text-xl" role="img" aria-label={row.category || 'notification'}>
          {getCategoryIcon(row.category)}
        </span>
      ),
      className: 'w-12',
    },
    {
      key: 'title',
      header: 'Title',
      render: (row: NotificationItem) => (
        <div className="space-y-1">
          <p className={`font-medium ${!row.is_read ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)]'}`}>
            {row.title}
          </p>
          <p className="text-sm text-[var(--color-text-muted)] line-clamp-2">
            {row.body}
          </p>
        </div>
      ),
      sortable: true,
    },
    {
      key: 'category_text',
      header: 'Category',
      render: (row: NotificationItem) => (
        <span className="px-2 py-1 rounded-full text-xs font-medium bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)]">
          {row.category || 'General'}
        </span>
      ),
      sortable: true,
    },
    {
      key: 'created_at',
      header: 'Time',
      render: (row: NotificationItem) => (
        <div className="text-sm text-[var(--color-text-muted)]">
          <p>{format(new Date(row.created_at), 'MMM d, yyyy')}</p>
          <p className="text-xs">{formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}</p>
        </div>
      ),
      sortable: true,
    },
    {
      key: 'actions',
      header: '',
      render: (row: NotificationItem) => (
        <div className="flex gap-2 justify-end">
          {!row.is_read && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleMarkAsRead(row.id)}
              disabled={markReadMutation.isPending}
              aria-label="Mark as read"
            >
              <Check className="w-4 h-4" />
            </Button>
          )}
          {row.deep_link && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => window.location.href = row.deep_link!}
              aria-label="View related item"
            >
              <Archive className="w-4 h-4" />
            </Button>
          )}
        </div>
      ),
      align: 'right' as const,
    },
  ];

  if (isLoading) {
    return <TableSkeleton rows={8} columns={6} />;
  }

  if (error) {
    return (
      <div className="card text-center py-12 space-y-3" role="alert">
        <Bell className="w-12 h-12 text-[var(--color-text-muted)] mx-auto mb-4" />
        <p className="text-[var(--color-status-danger-text)]">Could not load notifications</p>
        <Button type="button" variant="secondary" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2">
            <span>System</span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--color-text-secondary)] font-medium">Notifications</span>
          </nav>
          <h1 className="text-display-md text-[var(--color-text-primary)] flex items-center gap-2">
            <BellRing className="w-7 h-7 text-[var(--color-brand-primary)]" />
            Notification Inbox
          </h1>
          <p className="mt-1 text-body-md text-[var(--color-text-muted)]">
            Stay updated with system alerts, order updates, and production notifications
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => void refetch()}
          >
            Refresh
          </Button>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<CheckCheck className="w-4 h-4" />}
              onClick={handleMarkAllAsRead}
              disabled={markAllReadMutation.isPending}
            >
              Mark All Read
            </Button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-[var(--color-brand-primary-bg)] text-[var(--color-brand-primary-text)]">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <p className="text-display-sm text-[var(--color-text-primary)]">{notifications?.total || 0}</p>
            <p className="text-body-sm text-[var(--color-text-muted)]">Total Notifications</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]">
            <BellRing className="w-6 h-6" />
          </div>
          <div>
            <p className="text-display-sm text-[var(--color-text-primary)]">{unreadCount}</p>
            <p className="text-body-sm text-[var(--color-text-muted)]">Unread</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]">
            <Check className="w-6 h-6" />
          </div>
          <div>
            <p className="text-display-sm text-[var(--color-text-primary)]">
              {notifications?.total ? notifications.total - unreadCount : 0}
            </p>
            <p className="text-body-sm text-[var(--color-text-muted)]">Read</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[var(--color-text-muted)]" />
            <div className="flex gap-2">
              {(['all', 'unread', 'read'] as FilterType[]).map((filterType) => (
                <button
                  key={filterType}
                  onClick={() => setFilter(filterType)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors focus-ring ${
                    filter === filterType
                      ? 'bg-[var(--color-brand-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)]'
                  }`}
                >
                  {filterType === 'all' ? 'All' : filterType === 'unread' ? `Unread (${unreadCount})` : 'Read'}
                </button>
              ))}
            </div>
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-[var(--color-text-muted)]">
                {selectedIds.size} selected
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleClearSelection}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        {/* Notifications Table */}
        {filteredNotifications.length === 0 ? (
          <div className="text-center py-12">
            <Bell className="w-12 h-12 text-[var(--color-text-muted)] mx-auto mb-4" />
            <p className="text-body-md text-[var(--color-text-muted)]">
              {filter === 'unread' ? 'No unread notifications' : filter === 'read' ? 'No read notifications' : 'No notifications yet'}
            </p>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={filteredNotifications}
            keyExtractor={(row) => row.id}
            emptyMessage="No notifications found"
            sortable
            defaultSortKey="created_at"
            defaultSortDirection="desc"
            density="comfortable"
            ariaLabel="Notifications list"
          />
        )}
      </div>
    </div>
  );
}
