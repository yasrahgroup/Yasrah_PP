import '@testing-library/jest-dom'
import { vi, beforeAll } from 'vitest'
// Import vitest-axe matcher registration
import 'vitest-axe/extend-expect'

// Mock React Router
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: '/', search: '', hash: '', state: null }),
    useParams: () => ({}),
    useSearchParams: () => [new URLSearchParams(), vi.fn()],
  }
})

// Mock TanStack Query
vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    useQuery: vi.fn(),
    useMutation: vi.fn(),
    useQueryClient: () => ({
      invalidateQueries: vi.fn(),
      setQueryData: vi.fn(),
      getQueryData: vi.fn(),
    }),
  }
})

// Mock FeatureProvider - returns all features as enabled
vi.mock('@/platform/features/FeatureContext', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    useFeatures: () => ({
      features: {},
      details: [],
      configVersion: 1,
      isDemo: false,
      capabilities: {},
      isLoading: false,
      isError: false,
      status: 'ENABLED' as const,
      isFeatureEnabled: () => true,
      getFeatureStatus: () => 'ENABLED' as const,
      refreshFeatures: vi.fn(),
    }),
    FeatureProvider: ({ children }: { children: React.ReactNode }) => children,
  }
})

// Mock PermissionProvider - returns all permissions granted
vi.mock('@/platform/authorization/PermissionContext', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    usePermissions: () => ({
      userPermissions: new Set(['*']),
      userRole: 'PLATFORM_SUPER_ADMIN',
      userId: 'test-user',
      tenantId: 'test-tenant',
      isPlatformRole: true,
      isPlatformSuperAdmin: true,
      isLoading: false,
      isDegraded: false,
      error: null,
      hasPermission: () => true,
      hasAnyPermission: () => true,
      hasAllPermissions: () => true,
      checkModulePermission: () => true,
      canApproveOperation: () => ({ allowed: true }),
      canAccessRecord: () => true,
      refreshPermissions: vi.fn(),
    }),
    PermissionProvider: ({ children }: { children: React.ReactNode }) => children,
  }
})

// Mock browser storage & matchMedia when running in DOM environments
if (typeof window !== 'undefined') {
  const localStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }
  Object.defineProperty(window, 'localStorage', { value: localStorageMock })

  const sessionStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }
  Object.defineProperty(window, 'sessionStorage', { value: sessionStorageMock })

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

// Mock ResizeObserver
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}))

// Mock scrollIntoView for jsdom
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView = vi.fn()
}

// Suppress console errors in tests (optional - remove if you want to see them)
const originalError = console.error
beforeAll(() => {
  console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning: ReactDOM.render is no longer supported')
    ) {
      return
    }
    originalError.call(console, ...args)
  }
})
afterAll(() => {
  console.error = originalError
})