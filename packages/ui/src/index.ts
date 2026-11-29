import { Colors } from '@yasrah/design-system';

export type StatusTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface StatusToneStyle {
  bg: string;
  text: string;
  border: string;
}

export const STATUS_TONE_STYLES: Record<StatusTone, StatusToneStyle> = {
  info: { bg: Colors.infoBg, text: Colors.infoText, border: Colors.infoBorder },
  success: { bg: Colors.successBg, text: Colors.successText, border: Colors.successBorder },
  warning: { bg: Colors.warningBg, text: Colors.warningText, border: Colors.warningBorder },
  danger: { bg: Colors.dangerBg, text: Colors.dangerText, border: Colors.dangerBorder },
  neutral: { bg: Colors.neutralBg, text: Colors.neutralText, border: Colors.neutralBorder },
};

const STATUS_TO_TONE_MAP: Record<string, StatusTone> = {
  COMPLETED: 'success',
  RELEASED: 'success',
  APPROVED: 'success',
  ACTIVE: 'success',
  ONLINE: 'success',
  DELIVERED: 'success',
  IN_PRODUCTION: 'info',
  IN_PROGRESS: 'info',
  OPEN: 'info',
  READY_FOR_JOB_CARD: 'info',
  PENDING: 'warning',
  ON_HOLD: 'warning',
  REWORK_REQUIRED: 'warning',
  SYNCING: 'warning',
  CANCELLED: 'danger',
  REJECTED: 'danger',
  SCRAPPED: 'danger',
  FAILED: 'danger',
  LOCKED: 'neutral',
  DRAFT: 'neutral',
  NOT_STARTED: 'neutral',
};

export function resolveStatusTone(status: string | null | undefined): StatusTone {
  if (!status) return 'neutral';
  return STATUS_TO_TONE_MAP[status.toUpperCase()] ?? 'neutral';
}

export function getStatusToneStyle(status: string | null | undefined): StatusToneStyle {
  return STATUS_TONE_STYLES[resolveStatusTone(status)];
}

export interface TableColumnDef<T> {
  key: string;
  header: string;
  width?: string | number;
  align?: 'left' | 'center' | 'right';
  accessor?: (row: T) => string | number | boolean | null | undefined;
}
