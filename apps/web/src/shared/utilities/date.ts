import { format, isValid, parseISO } from 'date-fns';

export function formatDate(value?: string | Date | null, pattern = 'yyyy-MM-dd'): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (!isValid(date)) {
    const fallback = typeof value === 'string' ? new Date(value) : value;
    return isValid(fallback) ? format(fallback, pattern) : String(value);
  }
  return format(date, pattern);
}

export function formatDateTime(value?: string | Date | null): string {
  return formatDate(value, 'yyyy-MM-dd HH:mm');
}
