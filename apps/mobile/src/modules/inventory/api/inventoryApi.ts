import type {
  CuttingPatternResponse,
  RawMaterialMovementCreate,
  StockAvailabilityItem,
} from '@yasrah/api-client';
import { httpClient, mesApi } from '../../../api/client';

export const inventoryApi = {
  async getStockAvailability(lowStockOnly = false): Promise<StockAvailabilityItem[]> {
    const res = await mesApi.rawMaterials.getAvailability({ low_stock_only: lowStockOnly });
    return res.data;
  },

  async listCuttingPatterns(search?: string): Promise<CuttingPatternResponse[]> {
    const res = await mesApi.rawMaterials.listCuttingPatterns(search?.trim() || undefined);
    return res.data;
  },

  async submitMovement(payload: RawMaterialMovementCreate, _operationId?: string): Promise<void> {
    await mesApi.rawMaterials.createMovement(payload);
  },

  async listRemnants(status?: string): Promise<Array<{
    id: string;
    remnantCode: string;
    qrPayload: string;
    glassType: string;
    thicknessMm: number;
    widthMm: number;
    heightMm: number;
    areaM2: number;
    status: string;
    rackCode?: string | null;
    location: string;
  }>> {
    const res = await httpClient.get('/api/v1/inventory/remnants', {
      params: status ? { status } : undefined,
    });
    return res.data;
  },

  async lookupRemnantByQr(codeOrPayload: string) {
    const trimmed = codeOrPayload.trim();
    const code = trimmed.startsWith('YASRAH:REMNANT:') ? trimmed.split(':')[2] : trimmed;
    const res = await httpClient.get(`/api/v1/inventory/remnants/${encodeURIComponent(code)}`);
    return res.data;
  },

  async registerRemnantToRack(id: string, rackCode: string, location = 'REMNANT-ZONE') {
    const res = await httpClient.post(`/api/v1/inventory/remnants/${id}/register`, {
      rackCode,
      location,
    });
    return res.data;
  },

  async reserveRemnant(id: string, notes?: string) {
    const res = await httpClient.post(`/api/v1/inventory/remnants/${id}/reserve`, { notes });
    return res.data;
  },

  async reuseRemnant(id: string, usedAreaM2?: number, notes?: string) {
    const res = await httpClient.post(`/api/v1/inventory/remnants/${id}/reuse`, {
      usedAreaM2,
      notes,
    });
    return res.data;
  },
};
