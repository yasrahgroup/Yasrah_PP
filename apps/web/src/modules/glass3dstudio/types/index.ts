export interface Glass3dCategory {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description?: string;
  icon?: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface Glass3dModel {
  id: string;
  companyId: string;
  categoryId?: string;
  productId?: string;
  code: string;
  name: string;
  description?: string;
  modelFilePath?: string;
  modelFileSize?: number;
  modelFormat: string;
  thumbnailPath?: string;
  previewImagePath?: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isTemplate: boolean;
  metadata?: string;
  tags?: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  publishedAt?: string;
}

export interface Glass3dLayer {
  id: string;
  configurationId: string;
  layerSequence: number;
  layerType: string;
  materialId?: string;
  thicknessMm?: number;
  glassType?: string;
  colorHex?: string;
  transparency?: number;
  properties?: string;
  createdAt: string;
}

export interface Glass3dConfiguration {
  id: string;
  companyId: string;
  modelId?: string;
  productId?: string;
  quotationId?: string;
  salesOrderId?: string;
  customerId?: string;
  code: string;
  name: string;
  description?: string;
  glassType?: string;
  widthMm?: number;
  heightMm?: number;
  thicknessMm?: number;
  numLayers?: number;
  colorHex?: string;
  transparency?: number;
  shape?: 'RECTANGULAR' | 'CIRCULAR' | 'OVAL' | 'CUSTOM';
  cornerRadiusMm?: number;
  edgeType?: string;
  surfaceTreatment?: string;
  interlayerType?: string;
  spacerThicknessMm?: number;
  customProperties?: string;
  isTemplate: boolean;
  status: 'DRAFT' | 'APPROVED' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  layers?: Glass3dLayer[];
}

export type GlassType = 
  | 'TOUGHENED'
  | 'TEMPERED'
  | 'LAMINATED'
  | 'DOUBLE_GLAZED'
  | 'TRIPLE_GLAZED'
  | 'IGU'
  | 'FROSTED'
  | 'TINTED'
  | 'REFLECTIVE'
  | 'LOW_E'
  | 'DECORATIVE'
  | 'PATTERNED'
  | 'CURVED'
  | 'CLEAR_FLOAT';

export type GlassShape = 'RECTANGULAR' | 'CIRCULAR' | 'OVAL' | 'CUSTOM';

export type EdgeType = 'FLAT' | 'BEVELED' | 'POLISHED' | 'PENCIL' | 'OGEE';

export type SurfaceTreatment = 'NONE' | 'FROSTED' | 'ETCHED' | 'SILK_SCREEN' | 'DIGITAL_PRINT';
