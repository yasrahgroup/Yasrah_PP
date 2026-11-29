/**
 * Generic, domain-agnostic technical utilities shared across web and mobile.
 * Do NOT place business-domain logic (sales, inventory, finance, production) here.
 */

export function extractApiErrorMessage(err: unknown, fallback = 'An unexpected error occurred'): string {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && err.trim() ? err : fallback;
  }

  const maybeAxios = err as {
    message?: string;
    response?: { data?: { detail?: string; message?: string; error?: string } };
  };

  return (
    maybeAxios.response?.data?.detail ||
    maybeAxios.response?.data?.message ||
    maybeAxios.response?.data?.error ||
    maybeAxios.message ||
    fallback
  );
}

export function createIdempotencyKey(prefix = 'op'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`;
}

export function formatIsoDate(isoString: string | null | undefined, locale = 'en-US'): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatIsoDateTime(isoString: string | null | undefined, locale = 'en-US'): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
