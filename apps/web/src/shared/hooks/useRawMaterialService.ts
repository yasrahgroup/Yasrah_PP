import { useCallback } from 'react';
import api from '../api/client';
import { rawMaterialsApi, type RawMaterialItem, type RawMaterialMovementCreate, type StockAvailabilityItem } from '../api/endpoints';

export interface WarehouseRack {
  id: string;
  warehouseId?: string;
  rackCode: string;
  zone?: string;
  capacityQty: number;
  currentQty: number;
  notes?: string;
  createdAt?: string;
}

export interface InventoryValuationSummary {
  totalSkus: number;
  totalQtyOnHand: number;
  totalQtyReserved: number;
  totalValuation?: number;
}

export function useRawMaterialService() {
  const listMaterials = useCallback(async (params?: { material_type?: string; active?: boolean; search?: string }): Promise<RawMaterialItem[]> => {
    return rawMaterialsApi.list(params);
  }, []);

  const getAvailability = useCallback(async (params?: { material_type?: string; low_stock_only?: boolean }): Promise<StockAvailabilityItem[]> => {
    return rawMaterialsApi.getAvailability(params);
  }, []);

  const createMovement = useCallback(async (data: RawMaterialMovementCreate) => {
    return rawMaterialsApi.createMovement(data);
  }, []);

  const listRacks = useCallback(async (): Promise<WarehouseRack[]> => {
    return api.get<WarehouseRack[]>('/api/v1/inventory/racks');
  }, []);

  const createRack = useCallback(async (data: { warehouseId?: string; rackCode: string; zone?: string; capacityQty?: number; notes?: string }): Promise<WarehouseRack> => {
    return api.post<WarehouseRack>('/api/v1/inventory/racks', data);
  }, []);

  const getValuation = useCallback(async (): Promise<InventoryValuationSummary> => {
    return api.get<InventoryValuationSummary>('/api/v1/inventory/valuation');
  }, []);

  return {
    listMaterials,
    getAvailability,
    createMovement,
    listRacks,
    createRack,
    getValuation,
  };
}
