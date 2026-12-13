import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ConfigurationPage } from './ConfigurationPage';
import { CuttingOptimizationStockPage } from './CuttingOptimizationStockPage';
import {
  cuttingOptimizationApi,
  glassConfigurationApi,
  type CuttingOptimizationRunRecord,
  type GlassConfigurationRecord,
} from '../../../shared/api/endpoints';
import { createMockApiHandler } from '../../../../vite.mock-api';

vi.unmock('@tanstack/react-query');
vi.unmock('react-router-dom');

vi.mock('../../../App', () => ({
  useAppToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

const SAMPLE_CONFIG: GlassConfigurationRecord = {
  id: 'gcfg-test-1',
  tenant_id: 'tenant-yasrah-001',
  code: 'DGU-28-LOWE',
  name: '28mm Double Glazed Low-E Argon',
  description: 'Curtain wall vision unit',
  glazing_type: 'DOUBLE',
  shape: 'RECTANGLE',
  width_mm: 1200,
  height_mm: 2400,
  total_thickness_mm: 28,
  u_value_wm2k: 1.12,
  acoustic_db: 34,
  light_transmission_pct: 71,
  shgc: 0.42,
  tempering_required: true,
  heat_soak_required: false,
  edge_process_type: 'FLAT_POLISHED',
  drilling_count: 0,
  cutout_count: 0,
  validation_status: 'VALID',
  validation_issues: [],
  bom: [
    {
      line_no: 1,
      component_type: 'GLASS',
      material_code: 'GLS-6-LOWE',
      description: '6 mm Clear Low-E Float',
      quantity: 2.88,
      unit: 'm2',
    },
  ],
  routing: [
    {
      sequence: 10,
      stage: 'CUTTING',
      operation_code: 'OP-CUT',
      operation_name: 'CNC Glass Cutting',
      work_center_code: 'WC-CUT-01',
      qty_type: 'AREA_M2',
      setup_minutes: 5,
      run_minutes_per_unit: 1.5,
      estimated_minutes: 13.6,
      rate_per_unit: 12,
    },
  ],
  status: 'DRAFT',
  approved_by: null,
  approved_at: null,
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  layers: [
    {
      id: 'gl-1',
      layer_sequence: 1,
      layer_type: 'GLASS_PANE',
      glass_type: 'CLEAR_FLOAT',
      thickness_mm: 6,
      tint: 'CLEAR',
      coating: 'LOW_E',
    },
    {
      id: 'gl-2',
      layer_sequence: 2,
      layer_type: 'SPACER_CAVITY',
      thickness_mm: 16,
      spacer_material: 'WARM_EDGE',
      gas_fill: 'ARGON_90',
    },
    {
      id: 'gl-3',
      layer_sequence: 3,
      layer_type: 'GLASS_PANE',
      glass_type: 'CLEAR_FLOAT',
      thickness_mm: 6,
      tint: 'CLEAR',
    },
  ],
};

const SAMPLE_RUN: CuttingOptimizationRunRecord = {
  id: 'cor-test-1',
  tenant_id: 'tenant-yasrah-001',
  name: 'Tower Batch #04',
  engine_code: 'MAXRECTS_GUILLOTINE',
  algorithm_version: '2.1.0',
  sheet_width_mm: 6000,
  sheet_height_mm: 3210,
  sheet_thickness_mm: 8,
  glass_spec: '8 mm Clear Low-E Tempered',
  pattern_count: 2,
  total_sheets_used: 2,
  total_waste_qty: 3.4,
  waste_percent: 8.9,
  optimization_score: 91.1,
  remnants_used_count: 0,
  remnants_created_count: 2,
  status: 'COMPLETED',
  generated_at: '2026-01-01T00:00:00Z',
  sheets: [],
  unplaced_parts: [],
  created_remnant_ids: [],
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Glass Engineering Pages — ConfigurationPage & CuttingOptimizationStockPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders ConfigurationPage catalog, inspects BOM/Routing tabs, and invokes validate/approve APIs', async () => {
    vi.spyOn(glassConfigurationApi, 'list').mockResolvedValue([SAMPLE_CONFIG]);
    const validateSpy = vi.spyOn(glassConfigurationApi, 'validate').mockResolvedValue({
      valid: true,
      validation_status: 'VALID',
      total_thickness_mm: 28,
      estimated_u_value_wm2k: 1.12,
      estimated_acoustic_db: 34,
      light_transmission_pct: 71,
      shgc: 0.42,
      tempering_required: true,
      heat_soak_required: false,
      issues: [],
    });
    const approveSpy = vi.spyOn(glassConfigurationApi, 'approve').mockResolvedValue({
      ...SAMPLE_CONFIG,
      status: 'APPROVED',
      approved_by: 'Zainab Ali',
    });

    renderWithProviders(<ConfigurationPage />);

    await waitFor(() => {
      expect(screen.getAllByText('DGU-28-LOWE').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Cross-Section Layer Stack')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /BOM \(1\)/i }));
    expect(screen.getByText('GLS-6-LOWE')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Routing \(1\)/i }));
    expect(screen.getByText('CNC Glass Cutting')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Validate$/i }));
    await waitFor(() => expect(validateSpy).toHaveBeenCalledWith('gcfg-test-1'));

    fireEvent.click(screen.getByRole('button', { name: /^Approve$/i }));
    await waitFor(() => expect(approveSpy).toHaveBeenCalledWith('gcfg-test-1', 1));
  });

  it('renders CuttingOptimizationStockPage nesting canvas, multi-stock evaluator, and saved runs', async () => {
    vi.spyOn(cuttingOptimizationApi, 'listRuns').mockResolvedValue([SAMPLE_RUN]);
    const createRunSpy = vi.spyOn(cuttingOptimizationApi, 'createRun').mockResolvedValue(SAMPLE_RUN);

    renderWithProviders(<CuttingOptimizationStockPage />);

    expect(screen.getByText('Stock Sheet Cutting Optimizer')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Cutting layout for sheet 1/i })).toBeInTheDocument();
    expect(screen.getByText('Multi-Stock Yield Comparison')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('Tower Batch #04').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Run & Save Optimization/i }));
    await waitFor(() => expect(createRunSpy).toHaveBeenCalledTimes(1));
  });

  it('enforces RBAC and tenant scoping on glass-configurations and cutting-optimizations mock API routes', async () => {
    const { handleRequest } = createMockApiHandler();

    const estimatorConfigs = await handleRequest({
      method: 'GET',
      url: '/api/v1/glass-configurations',
      headers: { Authorization: 'Bearer mock-token-estimator' },
    });
    expect(estimatorConfigs.status).toBe(200);
    expect(Array.isArray(estimatorConfigs.body)).toBe(true);

    const salesExecConfigs = await handleRequest({
      method: 'GET',
      url: '/api/v1/glass-configurations',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(salesExecConfigs.status).toBe(403);

    const prodMgrRuns = await handleRequest({
      method: 'GET',
      url: '/api/v1/cutting-optimizations/runs',
      headers: { Authorization: 'Bearer mock-token-ahmed' },
    });
    expect(prodMgrRuns.status).toBe(200);

    const exportRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/cutting-optimizations/runs/cor-1/export?format=CSV',
      headers: { Authorization: 'Bearer mock-token-ahmed' },
    });
    expect(exportRes.status).toBe(200);
    expect((exportRes.body as { format: string }).format).toBe('CSV');
  });
});
