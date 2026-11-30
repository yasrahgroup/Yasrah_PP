import api from '@/shared/api/client';
import type {
  Glass3dCategory,
  Glass3dModel,
  Glass3dModelVersion,
  Glass3dConfiguration,
} from '../types';

const API_BASE = '/api/glass3d';

export const glass3dApi = {
  // Categories
  getCategories: async (): Promise<Glass3dCategory[]> => {
    return api.get<Glass3dCategory[]>(`${API_BASE}/categories`);
  },

  getCategory: async (id: string): Promise<Glass3dCategory> => {
    return api.get<Glass3dCategory>(`${API_BASE}/categories/${id}`);
  },

  createCategory: async (data: Partial<Glass3dCategory>): Promise<Glass3dCategory> => {
    return api.post<Glass3dCategory>(`${API_BASE}/categories`, data);
  },

  updateCategory: async (id: string, data: Partial<Glass3dCategory>): Promise<Glass3dCategory> => {
    return api.put<Glass3dCategory>(`${API_BASE}/categories/${id}`, data);
  },

  deleteCategory: async (id: string): Promise<void> => {
    await api.delete<void>(`${API_BASE}/categories/${id}`);
  },

  // Models
  getModels: async (): Promise<Glass3dModel[]> => {
    return api.get<Glass3dModel[]>(`${API_BASE}/models`);
  },

  getModelsByCategory: async (categoryId: string): Promise<Glass3dModel[]> => {
    return api.get<Glass3dModel[]>(`${API_BASE}/models/category/${categoryId}`);
  },

  getModelsByProduct: async (productId: string): Promise<Glass3dModel[]> => {
    return api.get<Glass3dModel[]>(`${API_BASE}/models/product/${productId}`);
  },

  getModel: async (id: string): Promise<Glass3dModel> => {
    return api.get<Glass3dModel>(`${API_BASE}/models/${id}`);
  },

  createModel: async (data: Partial<Glass3dModel>): Promise<Glass3dModel> => {
    return api.post<Glass3dModel>(`${API_BASE}/models`, data);
  },

  updateModel: async (id: string, data: Partial<Glass3dModel>): Promise<Glass3dModel> => {
    return api.put<Glass3dModel>(`${API_BASE}/models/${id}`, data);
  },

  uploadModelFile: async (
    id: string,
    file: File,
    thumbnail?: File | null,
    changeNotes?: string
  ): Promise<Glass3dModel> => {
    const formData = new FormData();
    formData.append('file', file);
    if (thumbnail) {
      formData.append('thumbnail', thumbnail);
    }
    if (changeNotes) {
      formData.append('changeNotes', changeNotes);
    }
    return api.post<Glass3dModel>(`${API_BASE}/models/${id}/file`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  fetchModelFileBlob: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/models/${id}/file`, {
      responseType: 'blob',
    });
  },

  getModelVersions: async (id: string): Promise<Glass3dModelVersion[]> => {
    return api.get<Glass3dModelVersion[]>(`${API_BASE}/models/${id}/versions`);
  },

  publishModel: async (id: string): Promise<Glass3dModel> => {
    return api.post<Glass3dModel>(`${API_BASE}/models/${id}/publish`);
  },

  deleteModel: async (id: string): Promise<void> => {
    await api.delete<void>(`${API_BASE}/models/${id}`);
  },

  // Configurations
  getConfigurations: async (): Promise<Glass3dConfiguration[]> => {
    return api.get<Glass3dConfiguration[]>(`${API_BASE}/configurations`);
  },

  getConfigurationsByCustomer: async (customerId: string): Promise<Glass3dConfiguration[]> => {
    return api.get<Glass3dConfiguration[]>(`${API_BASE}/configurations/customer/${customerId}`);
  },

  getConfigurationsByQuotation: async (quotationId: string): Promise<Glass3dConfiguration[]> => {
    return api.get<Glass3dConfiguration[]>(`${API_BASE}/configurations/quotation/${quotationId}`);
  },

  getConfigurationsBySalesOrder: async (salesOrderId: string): Promise<Glass3dConfiguration[]> => {
    return api.get<Glass3dConfiguration[]>(`${API_BASE}/configurations/sales-order/${salesOrderId}`);
  },

  getTemplates: async (): Promise<Glass3dConfiguration[]> => {
    return api.get<Glass3dConfiguration[]>(`${API_BASE}/configurations/templates`);
  },

  getConfiguration: async (id: string): Promise<Glass3dConfiguration> => {
    return api.get<Glass3dConfiguration>(`${API_BASE}/configurations/${id}`);
  },

  createConfiguration: async (
    data: Partial<Glass3dConfiguration>
  ): Promise<Glass3dConfiguration> => {
    return api.post<Glass3dConfiguration>(`${API_BASE}/configurations`, data);
  },

  updateConfiguration: async (
    id: string,
    data: Partial<Glass3dConfiguration>
  ): Promise<Glass3dConfiguration> => {
    return api.put<Glass3dConfiguration>(`${API_BASE}/configurations/${id}`, data);
  },

  approveConfiguration: async (id: string, notes?: string): Promise<Glass3dConfiguration> => {
    return api.post<Glass3dConfiguration>(`${API_BASE}/configurations/${id}/approve`, null, {
      params: notes ? { notes } : undefined,
    });
  },

  cloneConfiguration: async (id: string): Promise<Glass3dConfiguration> => {
    return api.post<Glass3dConfiguration>(`${API_BASE}/configurations/${id}/clone`);
  },

  deleteConfiguration: async (id: string): Promise<void> => {
    await api.delete<void>(`${API_BASE}/configurations/${id}`);
  },

  // Exports
  exportConfigurationAsJson: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/export/configuration/${id}/json`, {
      responseType: 'blob',
    });
  },

  exportConfigurationAsCsv: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/export/configuration/${id}/csv`, {
      responseType: 'blob',
    });
  },

  exportConfigurationAsGlb: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/export/configuration/${id}/glb`, {
      responseType: 'blob',
    });
  },

  exportModelAsGlb: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/export/model/${id}/glb`, {
      responseType: 'blob',
    });
  },

  generateTechnicalReport: async (id: string): Promise<Blob> => {
    return api.get<Blob>(`${API_BASE}/export/configuration/${id}/report`, {
      responseType: 'blob',
    });
  },
};
