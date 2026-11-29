import axios from 'axios';
import type { Glass3dCategory, Glass3dModel, Glass3dConfiguration } from '../types';

const API_BASE = '/api/glass3d';

export const glass3dApi = {
  // Categories
  getCategories: async (): Promise<Glass3dCategory[]> => {
    const response = await axios.get(`${API_BASE}/categories`);
    return response.data;
  },
  
  getCategory: async (id: string): Promise<Glass3dCategory> => {
    const response = await axios.get(`${API_BASE}/categories/${id}`);
    return response.data;
  },
  
  createCategory: async (data: Partial<Glass3dCategory>): Promise<Glass3dCategory> => {
    const response = await axios.post(`${API_BASE}/categories`, data);
    return response.data;
  },
  
  updateCategory: async (id: string, data: Partial<Glass3dCategory>): Promise<Glass3dCategory> => {
    const response = await axios.put(`${API_BASE}/categories/${id}`, data);
    return response.data;
  },
  
  deleteCategory: async (id: string): Promise<void> => {
    await axios.delete(`${API_BASE}/categories/${id}`);
  },

  // Models
  getModels: async (): Promise<Glass3dModel[]> => {
    const response = await axios.get(`${API_BASE}/models`);
    return response.data;
  },
  
  getModelsByCategory: async (categoryId: string): Promise<Glass3dModel[]> => {
    const response = await axios.get(`${API_BASE}/models/category/${categoryId}`);
    return response.data;
  },
  
  getModelsByProduct: async (productId: string): Promise<Glass3dModel[]> => {
    const response = await axios.get(`${API_BASE}/models/product/${productId}`);
    return response.data;
  },
  
  getModel: async (id: string): Promise<Glass3dModel> => {
    const response = await axios.get(`${API_BASE}/models/${id}`);
    return response.data;
  },
  
  createModel: async (data: Partial<Glass3dModel>): Promise<Glass3dModel> => {
    const response = await axios.post(`${API_BASE}/models`, data);
    return response.data;
  },
  
  updateModel: async (id: string, data: Partial<Glass3dModel>): Promise<Glass3dModel> => {
    const response = await axios.put(`${API_BASE}/models/${id}`, data);
    return response.data;
  },
  
  publishModel: async (id: string): Promise<Glass3dModel> => {
    const response = await axios.post(`${API_BASE}/models/${id}/publish`);
    return response.data;
  },
  
  deleteModel: async (id: string): Promise<void> => {
    await axios.delete(`${API_BASE}/models/${id}`);
  },

  // Configurations
  getConfigurations: async (): Promise<Glass3dConfiguration[]> => {
    const response = await axios.get(`${API_BASE}/configurations`);
    return response.data;
  },
  
  getConfigurationsByCustomer: async (customerId: string): Promise<Glass3dConfiguration[]> => {
    const response = await axios.get(`${API_BASE}/configurations/customer/${customerId}`);
    return response.data;
  },
  
  getConfigurationsByQuotation: async (quotationId: string): Promise<Glass3dConfiguration[]> => {
    const response = await axios.get(`${API_BASE}/configurations/quotation/${quotationId}`);
    return response.data;
  },
  
  getConfigurationsBySalesOrder: async (salesOrderId: string): Promise<Glass3dConfiguration[]> => {
    const response = await axios.get(`${API_BASE}/configurations/sales-order/${salesOrderId}`);
    return response.data;
  },
  
  getTemplates: async (): Promise<Glass3dConfiguration[]> => {
    const response = await axios.get(`${API_BASE}/configurations/templates`);
    return response.data;
  },
  
  getConfiguration: async (id: string): Promise<Glass3dConfiguration> => {
    const response = await axios.get(`${API_BASE}/configurations/${id}`);
    return response.data;
  },
  
  createConfiguration: async (data: Partial<Glass3dConfiguration>): Promise<Glass3dConfiguration> => {
    const response = await axios.post(`${API_BASE}/configurations`, data);
    return response.data;
  },
  
  updateConfiguration: async (id: string, data: Partial<Glass3dConfiguration>): Promise<Glass3dConfiguration> => {
    const response = await axios.put(`${API_BASE}/configurations/${id}`, data);
    return response.data;
  },
  
  approveConfiguration: async (id: string, approvedBy: string): Promise<Glass3dConfiguration> => {
    const response = await axios.post(`${API_BASE}/configurations/${id}/approve`, null, {
      params: { approvedBy }
    });
    return response.data;
  },
  
  deleteConfiguration: async (id: string): Promise<void> => {
    await axios.delete(`${API_BASE}/configurations/${id}`);
  },

  // Export
  exportConfigurationAsJson: async (id: string): Promise<Blob> => {
    const response = await axios.get(`${API_BASE}/export/configuration/${id}/json`, {
      responseType: 'blob'
    });
    return response.data;
  },
  
  exportConfigurationAsCsv: async (id: string): Promise<Blob> => {
    const response = await axios.get(`${API_BASE}/export/configuration/${id}/csv`, {
      responseType: 'blob'
    });
    return response.data;
  },
  
  exportModelAsGlb: async (id: string): Promise<Blob> => {
    const response = await axios.get(`${API_BASE}/export/model/${id}/glb`, {
      responseType: 'blob'
    });
    return response.data;
  },
  
  generateTechnicalReport: async (id: string): Promise<Blob> => {
    const response = await axios.get(`${API_BASE}/export/configuration/${id}/report`, {
      responseType: 'blob'
    });
    return response.data;
  },
};
