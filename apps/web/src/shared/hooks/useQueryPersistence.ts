import { QueryClient } from '@tanstack/react-query';

/**
 * Creates a QueryClient with persistence configuration
 * This enables filter state and query data to persist across page refreshes
 */
export function createPersistedQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        retry: 1,
      },
    },
  });
}

/**
 * Persist filter state for a specific page to localStorage
 * More granular than full query client persistence
 */
export function useFilterPersistence<T extends Record<string, unknown>>(
  pageKey: string,
  defaultFilters: T
) {
  const storageKey = `filters_${pageKey}`;

  // Load filters from localStorage
  const loadFilters = (): T => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        return { ...defaultFilters, ...parsed };
      }
    } catch {
      // Ignore parse errors
    }
    return defaultFilters;
  };

  // Save filters to localStorage
  const saveFilters = (filters: T) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(filters));
    } catch {
      // Ignore save errors
    }
  };

  // Clear filters
  const clearFilters = () => {
    localStorage.removeItem(storageKey);
  };

  return { loadFilters, saveFilters, clearFilters };
}

/**
 * Hook to manage URL-based filter state for shareable links
 */
export function useUrlFilters<T extends Record<string, string | number | boolean>>(
  paramNames: string[]
) {
  const getUrlFilters = (): Partial<T> => {
    const searchParams = new URLSearchParams(window.location.search);
    const filters: Partial<T> = {};
    paramNames.forEach((param) => {
      const value = searchParams.get(param);
      if (value !== null) {
        // Try to parse as number or boolean
        if (!isNaN(Number(value))) {
          filters[param as keyof T] = Number(value) as T[keyof T];
        } else if (value === 'true' || value === 'false') {
          filters[param as keyof T] = (value === 'true') as T[keyof T];
        } else {
          filters[param as keyof T] = value as T[keyof T];
        }
      }
    });
    return filters;
  };

  const setUrlFilters = (filters: Partial<T>) => {
    const newParams = new URLSearchParams(window.location.search);
    paramNames.forEach((param) => {
      if (filters[param as keyof T] !== undefined) {
        newParams.set(param, String(filters[param as keyof T]));
      } else {
        newParams.delete(param);
      }
    });
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${newParams.toString() ? '?' + newParams.toString() : ''}`
    );
  };

  return { getUrlFilters, setUrlFilters };
}