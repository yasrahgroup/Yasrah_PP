import type {
  CuttingPatternResponse,
  RawMaterialMovementCreate,
  StockAvailabilityItem,
} from '@yasrah/api-client';
import { mesApi } from '../../../api/client';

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
};
