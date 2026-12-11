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

export interface Glass3dModelVersion {
  id: string;
  modelId: string;
  versionNumber: number;
  filePath: string;
  fileSize?: number;
  checksum?: string;
  changeNotes?: string;
  createdAt: string;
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
  checksum?: string;
}

export type LayerType =
  | 'GLASS'
  | 'INTERLAYER'
  | 'AIR_GAP'
  | 'SPACER'
  | 'COATING'
  | 'DESICCANT';

export interface Glass3dLayer {
  id?: string;
  configurationId?: string;
  layerSequence: number;
  layerType: LayerType | string;
  materialId?: string;
  thicknessMm: number;
  glassType?: string;
  colorHex?: string;
  transparency?: number;
  properties?: string;
  label?: string;
  spacerMaterial?: SpacerMaterial;
  gasFill?: GasFillType;
  interlayerType?: InterlayerType;
  createdAt?: string;
}

export interface GlassDrillHole {
  /** Horizontal offset from center in mm */
  xMm: number;
  /** Vertical offset from center in mm */
  yMm: number;
  /** Hole diameter in mm */
  diameterMm: number;
}

export type CustomShapePreset =
  | 'ARCH_TOP'
  | 'TRAPEZOID'
  | 'NOTCHED_SHOWER'
  | 'L_CUTOUT'
  | 'OCTAGON';

export type MeasurementUnit = 'mm' | 'cm' | 'in' | 'm';

export type InterlayerType = 'PVB' | 'SGP' | 'EVA' | 'ACOUSTIC_PVB' | 'NONE';

export type SpacerMaterial = 'ALUMINUM' | 'WARM_EDGE' | 'STAINLESS_STEEL';

export type GasFillType = 'AIR' | 'ARGON' | 'KRYPTON';

export type ViewerMode = 'assembled' | 'exploded' | 'cross-section';

export type CameraPreset = 'isometric' | 'front' | 'side' | 'top' | 'edge';

export interface Glass3dCustomProperties {
  /** Solid glass + interlayer thickness, excluding insulating cavities (mm). */
  solidStackThicknessMm?: number;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  interlayerThicknessMm?: number;
  spacerMaterial?: SpacerMaterial;
  gasFill?: GasFillType;
  lowECoatingSurface?: 'NONE' | 'SURFACE_2' | 'SURFACE_3';
  unit?: MeasurementUnit;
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
  shape?: GlassShape;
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

export type SurfaceTreatment =
  | 'NONE'
  | 'FROSTED'
  | 'ETCHED'
  | 'SILK_SCREEN'
  | 'DIGITAL_PRINT';

export interface GlassEngineeringParams {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  glassType: GlassType | string;
  shape: GlassShape;
  cornerRadiusMm?: number;
  edgeType?: EdgeType | string;
  surfaceTreatment?: SurfaceTreatment | string;
  colorHex?: string;
  transparency?: number;
  interlayerType?: InterlayerType | string;
  interlayerThicknessMm?: number;
  spacerThicknessMm?: number;
  spacerMaterial?: SpacerMaterial;
  gasFill?: GasFillType;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  layers?: Glass3dLayer[];
}

export interface OpticalThermalMetrics {
  /** Preliminary non-certified analytical center-of-glass U-value estimate (W/m²K) */
  uValueWm2K: number;
  /** Preliminary non-certified solar heat gain coefficient estimate (0..1) */
  shgc: number;
  /** Preliminary non-certified visible light transmittance estimate (%) */
  visibleTransmittancePct: number;
  /** Preliminary non-certified exterior visible reflectance estimate (%) */
  reflectancePct: number;
  /** Preliminary non-certified weighted sound reduction index estimate (dB) */
  acousticRwDb: number;
  /** Exact geometric net glass surface area (m²) */
  areaM2: number;
  /** Exact geometric outer perimeter (m) */
  perimeterM: number;
  /** Sum of glass pane thicknesses (mm), excluding interlayers and cavities */
  glassThicknessMm: number;
  /** Total assembled stack thickness (mm) */
  totalThicknessMm: number;
  /** Nominal multi-layer mass (kg) from exact geometry & nominal material densities */
  weightKg: number;
  /** Nominal glass + interlayer mass per m² (kg/m²) */
  weightPerM2Kg: number;
  /** Count of drill holes validated strictly inside the 2D profile boundary */
  validDrillHoleCount: number;
  refractiveIndex: number;
  /** Explicit classification distinguishing exact geometry/mass from preliminary estimates */
  calculationClassification: 'EXACT_GEOMETRY_AND_MASS_WITH_PRELIMINARY_ESTIMATES';
  /** Explicit non-certified analytical estimate disclaimer */
  estimateDisclaimer: string;
}
