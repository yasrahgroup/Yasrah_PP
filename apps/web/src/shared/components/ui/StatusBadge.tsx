import { CheckCircle, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { Badge } from './Badge';

export type StatusVariant = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface StatusBadgeProps {
  status: string;
  variant?: StatusVariant;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  READY_FOR_JOB_CARD: 'Ready for Job Card',
  IN_PRODUCTION: 'In Production',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  LOCKED: 'Locked',
  CLOSED: 'Closed',
  RELEASED: 'Released',
  APPROVED: 'Approved',
  PASSED: 'Passed',
  ON_HOLD: 'On Hold',
  PENDING: 'Pending',
  PARTIAL: 'Partial',
  REJECTED: 'Rejected',
  SCRAPPED: 'Scrapped',
  REWORK_REQUIRED: 'Rework Required',
  FAILED: 'Failed',
  OVERDUE: 'Overdue',
  ACTIVE: 'Active',
  STARTED: 'Started',
  CUTTING: 'Glass Cutting',
  GRINDING: 'Edge Grinding',
  TEMPERING: 'Tempering',
  ASSEMBLY: 'IGU Assembly',
  QC: 'Quality Control',
  PACKING: 'Packing',
};

export function formatStatusLabel(status: string): string {
  const normalized = status.trim().toUpperCase();
  if (STATUS_LABELS[normalized]) {
    return STATUS_LABELS[normalized];
  }
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getStatusVariant(status: string): StatusVariant {
  const normalized = status.trim().toUpperCase();

  if (['COMPLETED', 'LOCKED', 'CLOSED', 'RELEASED', 'APPROVED', 'PASSED'].includes(normalized)) {
    return 'success';
  }
  if (['IN_PRODUCTION', 'IN_PROGRESS', 'ON_HOLD', 'READY_FOR_JOB_CARD', 'PENDING', 'PARTIAL'].includes(normalized)) {
    return 'warning';
  }
  if (['CANCELLED', 'REJECTED', 'SCRAPPED', 'REWORK_REQUIRED', 'FAILED', 'OVERDUE'].includes(normalized)) {
    return 'danger';
  }
  if (['OPEN', 'ACTIVE', 'STARTED', 'CUTTING', 'GRINDING', 'TEMPERING', 'ASSEMBLY', 'QC', 'PACKING'].includes(normalized)) {
    return 'info';
  }
  return 'neutral';
}

function getStatusIcon(variant: StatusVariant, size: number) {
  switch (variant) {
    case 'success':
      return <CheckCircle size={size} className="shrink-0" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle size={size} className="shrink-0" aria-hidden="true" />;
    case 'danger':
      return <XCircle size={size} className="shrink-0" aria-hidden="true" />;
    case 'info':
    default:
      return <Clock size={size} className="shrink-0" aria-hidden="true" />;
  }
}

export function StatusBadge({ status, variant, size = 'md', className }: StatusBadgeProps) {
  const resolvedVariant = variant || getStatusVariant(status);
  const iconSize = size === 'sm' ? 12 : size === 'md' ? 13 : 15;
  const displayText = formatStatusLabel(status);

  return (
    <Badge
      variant={resolvedVariant}
      size={size}
      style="subtle"
      className={className}
      role="status"
      aria-label={`${displayText} status`}
    >
      {getStatusIcon(resolvedVariant, iconSize)}
      <span>{displayText}</span>
    </Badge>
  );
}

export function StatusIndicator({
  variant = 'neutral',
  label,
  size = 'md',
  className,
}: {
  variant: StatusVariant;
  label: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const iconSize = size === 'sm' ? 12 : size === 'md' ? 13 : 15;

  return (
    <Badge
      variant={variant}
      size={size}
      style="subtle"
      className={className}
      role="status"
      aria-label={`${label} status`}
    >
      {getStatusIcon(variant, iconSize)}
      <span>{label}</span>
    </Badge>
  );
}
