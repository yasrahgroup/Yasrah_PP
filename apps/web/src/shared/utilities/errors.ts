import type { AxiosError } from 'axios';
import type { ApiErrorResponse } from '@yasrah/api-client';

/**
 * Extracts a human-readable message from an Axios error or generic thrown value.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Request failed'): string {
  const axiosErr = error as AxiosError<ApiErrorResponse> | undefined;
  const apiMessage = axiosErr?.response?.data?.detail ?? axiosErr?.response?.data?.message;
  if (typeof apiMessage === 'string' && apiMessage.trim().length > 0) {
    return apiMessage;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
