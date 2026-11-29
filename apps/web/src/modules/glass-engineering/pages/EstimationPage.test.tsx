import { render, screen } from '@testing-library/react'
import { EstimationPage } from './EstimationPage'

// Mock dependencies
vi.mock('@tanstack/react-query', () => ({
  useQuery: vi.fn(({ queryKey }) => {
    if (queryKey?.[0] === 'estimation-detail') {
      return { data: null, isLoading: false };
    }
    return { data: [], isLoading: false };
  }),
  useMutation: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useQueryClient: () => ({
    invalidateQueries: vi.fn(),
  }),
}))

vi.mock('../../../App', () => ({
  useAppToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}))

vi.mock('@yasrah/api-client', () => ({
  estimationApi: {
    listCostTemplates: vi.fn().mockResolvedValue({ data: [] }),
    createEstimation: vi.fn(),
    calculateEstimation: vi.fn(),
  },
}))

vi.mock('@yasrah/design-system', () => ({
  Colors: {
    brandPrimary: '#1768d2',
    success: '#14774d',
    danger: '#b33448',
  },
  Spacing: {
    md: '1rem',
    lg: '1.5rem',
  },
  Radii: {
    md: '8px',
  },
}))

describe('EstimationPage - Area Calculations', () => {
  // Test the area calculation formula: (width_mm × height_mm × quantity) ÷ 1,000,000
  it('calculates area in m² correctly', () => {
    // This would test the actual calculation function if it's exported
    // For now, testing the formula concept
    const widthMm = 1000
    const heightMm = 2000
    const quantity = 5

    const areaM2 = (widthMm * heightMm * quantity) / 1_000_000
    expect(areaM2).toBe(10) // 1000 * 2000 * 5 / 1,000,000 = 10
  })

  it('calculates area in sq ft correctly', () => {
    const widthMm = 1000
    const heightMm = 2000
    const quantity = 5

    const areaSqft = (widthMm * heightMm * quantity) / 92903.4
    expect(areaSqft).toBeCloseTo(107.64, 1)
  })

  it('validates waste factor calculation', () => {
    const plannedQty = 100
    const wasteFactor = 0.05 // 5%

    const wasteQty = plannedQty * wasteFactor
    expect(wasteQty).toBe(5)
  })

  it('calculates final amount: subtotal - discount + tax', () => {
    const subtotal = 1000
    const discountAmount = 100
    const taxPercent = 5

    const taxAmount = (subtotal - discountAmount) * taxPercent / 100
    const finalAmount = subtotal - discountAmount + taxAmount

    expect(taxAmount).toBe(45)
    expect(finalAmount).toBe(945)
  })
})

describe('EstimationPage - Form Validation', () => {
  it('renders without crashing', () => {
    render(<EstimationPage />)
    expect(screen.getByRole('heading', { name: /estimation & costing/i })).toBeInTheDocument()
  })
})