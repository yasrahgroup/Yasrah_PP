import type {
  GasFillType,
  Glass3dLayer,
  GlassDrillHole,
  GlassEngineeringParams,
  InterlayerType,
  MeasurementUnit,
  OpticalThermalMetrics,
  SpacerMaterial,
} from '../types';
import { buildDefaultLayersForConfig, isDrillHoleInsideProfile } from './glassGeometry';

export const PRELIMINARY_ESTIMATE_DISCLAIMER =
  'Preliminary analytical estimate (non-certified): Thermal, optical, and acoustic figures use simplified 1D steady-state analytical formulas for early design visualization only and are NOT certified to EN, ISO, or ASTM standards.';

export interface PhysicalMaterialSpec {
  color: string;
  attenuationColor: string;
  attenuationDistance: number;
  transmission: number;
  opacity: number;
  roughness: number;
  metalness: number;
  ior: number;
  reflectivity: number;
  clearcoat: number;
  clearcoatRoughness: number;
  edgeTint: string;
  label: string;
}

const SODA_LIME_DENSITY_KG_M3 = 2500;
const INTERLAYER_DENSITY_KG_M3: Record<string, number> = {
  PVB: 1070,
  ACOUSTIC_PVB: 1080,
  SGP: 950,
  EVA: 960,
  NONE: 0,
};

const SPACER_LINEAR_DENSITY_KG_M: Record<string, number> = {
  WARM_EDGE: 0.09,
  ALUMINUM: 0.16,
  STAINLESS_STEEL: 0.22,
};

/**
 * Physically based visual appearance presets for architectural soda-lime glass (n ≈ 1.52).
 * Intended for 3D visualization only — not a certified optical laboratory model.
 */
export function getGlassMaterialSpec(
  glassType: string,
  colorHex?: string,
  transparency?: number,
  surfaceTreatment?: string
): PhysicalMaterialSpec {
  const normalized = (glassType || 'CLEAR_FLOAT').toUpperCase();
  const treatment = (surfaceTreatment || 'NONE').toUpperCase();
  const baseColor = colorHex || '#d8edf5';

  let spec: PhysicalMaterialSpec = {
    color: baseColor,
    attenuationColor: '#cbe6dc',
    attenuationDistance: 1.6,
    transmission: 0.89,
    opacity: 0.32,
    roughness: 0.04,
    metalness: 0.02,
    ior: 1.52,
    reflectivity: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    edgeTint: '#3e8a7d',
    label: 'Clear Float Glass',
  };

  switch (normalized) {
    case 'LOW_E':
      spec = {
        ...spec,
        color: colorHex || '#c7e3ee',
        attenuationColor: '#98c7d9',
        attenuationDistance: 1.2,
        transmission: 0.78,
        opacity: 0.38,
        roughness: 0.05,
        metalness: 0.14,
        ior: 1.53,
        reflectivity: 0.74,
        edgeTint: '#2b6f86',
        label: 'Low-E Coated Glass',
      };
      break;
    case 'REFLECTIVE':
      spec = {
        ...spec,
        color: colorHex || '#7da0b8',
        attenuationColor: '#486882',
        attenuationDistance: 0.65,
        transmission: 0.42,
        opacity: 0.62,
        roughness: 0.03,
        metalness: 0.52,
        ior: 1.58,
        reflectivity: 0.94,
        edgeTint: '#2b475c',
        label: 'Solar Control Reflective',
      };
      break;
    case 'FROSTED':
      spec = {
        ...spec,
        color: colorHex || '#edf4f7',
        attenuationColor: '#dce8ee',
        attenuationDistance: 0.45,
        transmission: 0.62,
        opacity: 0.72,
        roughness: 0.52,
        metalness: 0.0,
        ior: 1.52,
        reflectivity: 0.35,
        clearcoat: 0.15,
        clearcoatRoughness: 0.45,
        edgeTint: '#8da9b3',
        label: 'Acid-Etched Frosted Glass',
      };
      break;
    case 'TINTED':
      spec = {
        ...spec,
        color: colorHex || '#5f7d8c',
        attenuationColor: colorHex || '#3d5866',
        attenuationDistance: 0.55,
        transmission: 0.56,
        opacity: 0.52,
        roughness: 0.05,
        metalness: 0.05,
        ior: 1.52,
        reflectivity: 0.62,
        edgeTint: '#283d47',
        label: 'Body-Tinted Glass',
      };
      break;
    case 'TEMPERED':
    case 'TOUGHENED':
      spec = {
        ...spec,
        color: colorHex || '#d4eef7',
        attenuationColor: '#b7dfd5',
        attenuationDistance: 1.4,
        transmission: 0.88,
        opacity: 0.34,
        roughness: 0.035,
        metalness: 0.04,
        ior: 1.52,
        reflectivity: 0.62,
        edgeTint: '#2d7a6f',
        label: 'Heat-Toughened Safety Glass',
      };
      break;
    case 'LAMINATED':
      spec = {
        ...spec,
        color: colorHex || '#cfe8f2',
        attenuationColor: '#afd8cc',
        attenuationDistance: 1.25,
        transmission: 0.85,
        opacity: 0.36,
        roughness: 0.04,
        metalness: 0.03,
        ior: 1.52,
        reflectivity: 0.6,
        edgeTint: '#2b766c',
        label: 'Laminated Safety Glass',
      };
      break;
    case 'DOUBLE_GLAZED':
    case 'TRIPLE_GLAZED':
    case 'IGU':
      spec = {
        ...spec,
        color: colorHex || '#cce7f2',
        attenuationColor: '#a6d2e0',
        attenuationDistance: 1.15,
        transmission: 0.82,
        opacity: 0.36,
        roughness: 0.04,
        metalness: 0.08,
        ior: 1.52,
        reflectivity: 0.68,
        edgeTint: '#256c7d',
        label:
          normalized === 'TRIPLE_GLAZED'
            ? 'Triple Glazed IGU'
            : 'Double Glazed IGU',
      };
      break;
    case 'PATTERNED':
    case 'DECORATIVE':
      spec = {
        ...spec,
        color: colorHex || '#dcebf2',
        attenuationColor: '#b7d4e0',
        attenuationDistance: 0.8,
        transmission: 0.72,
        opacity: 0.56,
        roughness: 0.28,
        metalness: 0.05,
        ior: 1.52,
        reflectivity: 0.5,
        edgeTint: '#487687',
        label: normalized === 'PATTERNED' ? 'Textured Patterned Glass' : 'Decorative Architectural Glass',
      };
      break;
    case 'CURVED':
      spec = {
        ...spec,
        color: colorHex || '#cdeaf5',
        attenuationColor: '#a9d7d0',
        attenuationDistance: 1.35,
        transmission: 0.87,
        opacity: 0.35,
        roughness: 0.03,
        metalness: 0.05,
        ior: 1.52,
        reflectivity: 0.66,
        edgeTint: '#2b786d',
        label: 'Cylindrically Bent Curved Glass',
      };
      break;
    default:
      break;
  }

  // Apply surface treatment modifications
  if (treatment === 'FROSTED' || treatment === 'ETCHED') {
    spec = {
      ...spec,
      roughness: Math.max(spec.roughness, treatment === 'FROSTED' ? 0.5 : 0.36),
      transmission: Math.min(spec.transmission, treatment === 'FROSTED' ? 0.6 : 0.7),
      opacity: Math.max(spec.opacity, 0.65),
      clearcoat: 0.15,
    };
  } else if (treatment === 'SILK_SCREEN' || treatment === 'DIGITAL_PRINT') {
    spec = {
      ...spec,
      roughness: Math.max(spec.roughness, 0.22),
      transmission: Math.min(spec.transmission, 0.55),
      opacity: Math.max(spec.opacity, 0.68),
    };
  }

  // Respect explicit user transparency override within physical glazing bounds
  if (typeof transparency === 'number' && !Number.isNaN(transparency)) {
    const clamped = Math.max(0.1, Math.min(0.98, transparency));
    spec.transmission = Math.min(0.95, clamped);
    spec.opacity = Math.max(0.18, Math.min(0.92, 1 - clamped * 0.62));
  }

  return spec;
}

export function getInterlayerMaterialSpec(interlayerType: InterlayerType | string = 'PVB') {
  const norm = (interlayerType || 'PVB').toUpperCase();
  switch (norm) {
    case 'SGP':
      return {
        color: '#ddebf7',
        opacity: 0.52,
        roughness: 0.12,
        ior: 1.49,
        label: 'SentryGlas (SGP) Ionopolymer',
      };
    case 'EVA':
      return {
        color: '#f2f0e6',
        opacity: 0.48,
        roughness: 0.18,
        ior: 1.48,
        label: 'EVA Interlayer',
      };
    case 'ACOUSTIC_PVB':
      return {
        color: '#d8e6f5',
        opacity: 0.56,
        roughness: 0.16,
        ior: 1.48,
        label: 'Acoustic PVB Interlayer',
      };
    default:
      return {
        color: '#e6eff7',
        opacity: 0.5,
        roughness: 0.15,
        ior: 1.48,
        label: 'PVB Safety Interlayer',
      };
  }
}

export function getSpacerMaterialSpec(spacerMaterial: SpacerMaterial | string = 'ALUMINUM') {
  const norm = (spacerMaterial || 'ALUMINUM').toUpperCase();
  switch (norm) {
    case 'WARM_EDGE':
      return {
        color: '#2c313a',
        metalness: 0.18,
        roughness: 0.58,
        label: 'Warm-Edge Composite Spacer',
      };
    case 'STAINLESS_STEEL':
      return {
        color: '#8f99a3',
        metalness: 0.85,
        roughness: 0.28,
        label: 'Stainless Steel Spacer',
      };
    default:
      return {
        color: '#b8c2cc',
        metalness: 0.82,
        roughness: 0.32,
        label: 'Anodized Aluminum Spacer',
      };
  }
}

export function getGasCavitySpec(gasFill: GasFillType | string = 'ARGON') {
  const norm = (gasFill || 'ARGON').toUpperCase();
  switch (norm) {
    case 'KRYPTON':
      return { color: '#9ed9f0', opacity: 0.11, label: 'Krypton Gas Cavity (90%)' };
    case 'AIR':
      return { color: '#cfe7f5', opacity: 0.08, label: 'Dehydrated Air Cavity' };
    default:
      return { color: '#aedcf2', opacity: 0.1, label: 'Argon Gas Cavity (90%)' };
  }
}

/**
 * Compute exact surface area in m² respecting actual 2D glass profile and subtracting only
 * drill holes validated strictly inside the profile boundary.
 */
export function computeGlassAreaM2(params: {
  widthMm: number;
  heightMm: number;
  shape?: string;
  cornerRadiusMm?: number;
  customShapePreset?: string;
  drillHoles?: Array<Pick<GlassDrillHole, 'diameterMm'> & Partial<Pick<GlassDrillHole, 'xMm' | 'yMm'>>>;
  curved?: boolean;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
}): number {
  const wM = Math.max(0.05, params.widthMm / 1000);
  const hM = Math.max(0.05, params.heightMm / 1000);
  const shape = (params.shape || 'RECTANGULAR').toUpperCase();
  const cornerRadiusM = Math.max(0, (params.cornerRadiusMm ?? 0) / 1000);

  let area = wM * hM;
  if (shape === 'CIRCULAR') {
    const r = Math.min(wM, hM) / 2;
    area = Math.PI * r * r;
  } else if (shape === 'OVAL') {
    area = Math.PI * (wM / 2) * (hM / 2);
  } else if (shape === 'RECTANGULAR' && cornerRadiusM > 0) {
    const r = Math.min(cornerRadiusM, Math.min(wM, hM) * 0.48);
    area = wM * hM - (4 - Math.PI) * r * r;
  } else if (shape === 'CUSTOM') {
    switch ((params.customShapePreset || 'ARCH_TOP').toUpperCase()) {
      case 'ARCH_TOP': {
        const archR = Math.min(wM / 2, hM * 0.45);
        const rectH = Math.max(0, hM - archR);
        area = wM * rectH + 0.5 * Math.PI * (wM / 2) * archR;
        break;
      }
      case 'TRAPEZOID':
        area = ((wM + wM * 0.72) / 2) * hM;
        break;
      case 'NOTCHED_SHOWER':
        area = wM * hM - wM * 0.14 * (hM * 0.18);
        break;
      case 'L_CUTOUT':
        area = wM * hM - wM * 0.35 * (hM * 0.35);
        break;
      case 'OCTAGON': {
        const c = Math.min(wM, hM) * 0.22;
        area = wM * hM - 2 * c * c;
        break;
      }
      default:
        break;
    }
  }

  // Width is the straight projected span of the curved panel. Its developed width
  // follows the cylinder and determines area and nominal mass.
  if (params.curved) {
    const angleDeg = params.arcAngleDeg ?? 32;
    if (!Number.isFinite(angleDeg) || angleDeg < 10 || angleDeg > 150) {
      throw new RangeError('Curved glass arc angle must be between 10 and 150 degrees.');
    }
    const angleRad = (angleDeg * Math.PI) / 180;
    const bendRadiusM = (params.bendRadiusMm ?? 1600) / 1000;
    if (!Number.isFinite(bendRadiusM) || bendRadiusM <= 0) {
      throw new RangeError('Curved glass bend radius must be a finite positive value.');
    }
    const midRadiusM = Math.max(bendRadiusM, wM / angleRad);
    area *= (midRadiusM * angleRad) / wM;
  }

  if (!params.curved && params.drillHoles && params.drillHoles.length > 0) {
    for (const hole of params.drillHoles) {
      const rM = Math.max(0.002, hole.diameterMm / 2000);
      const cxM = (hole.xMm ?? 0) / 1000;
      const cyM = (hole.yMm ?? 0) / 1000;
      if (
        isDrillHoleInsideProfile({
          widthM: wM,
          heightM: hM,
          shape,
          cornerRadiusM,
          customShapePreset: params.customShapePreset,
          cxM,
          cyM,
          radiusM: rM,
        })
      ) {
        area -= Math.PI * rM * rM;
      }
    }
  }

  return Math.max(0.001, Number(area.toFixed(4)));
}

/**
 * Compute exact outer perimeter in meters for every supported glass shape.
 */
export function computeGlassPerimeterM(params: {
  widthMm: number;
  heightMm: number;
  shape?: string;
  cornerRadiusMm?: number;
  customShapePreset?: string;
}): number {
  const wM = Math.max(0.05, params.widthMm / 1000);
  const hM = Math.max(0.05, params.heightMm / 1000);
  const shape = (params.shape || 'RECTANGULAR').toUpperCase();
  const cr = Math.min(Math.max(0, (params.cornerRadiusMm ?? 0) / 1000), Math.min(wM, hM) * 0.48);

  if (shape === 'CIRCULAR') {
    return Number((Math.PI * Math.min(wM, hM)).toFixed(4));
  }
  if (shape === 'OVAL') {
    const a = wM / 2;
    const b = hM / 2;
    const p = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    return Number(p.toFixed(4));
  }
  if (shape === 'CUSTOM') {
    const preset = (params.customShapePreset || 'ARCH_TOP').toUpperCase();
    if (preset === 'ARCH_TOP') {
      const a = wM / 2;
      const b = Math.min(a, hM * 0.45);
      const halfEllipse = 0.5 * Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
      return Number((wM + 2 * (hM - b) + halfEllipse).toFixed(4));
    }
    if (preset === 'TRAPEZOID') {
      const topW = wM * 0.72;
      const leg = Math.hypot((wM - topW) / 2, hM);
      return Number((wM + topW + 2 * leg).toFixed(4));
    }
    if (preset === 'NOTCHED_SHOWER' || preset === 'L_CUTOUT') {
      // Axis-aligned re-entrant corner preserves full bounding rectangle perimeter
      return Number((2 * (wM + hM)).toFixed(4));
    }
    if (preset === 'OCTAGON') {
      const c = Math.min(wM, hM) * 0.22;
      return Number((2 * (wM + hM) - 8 * c + 4 * c * Math.SQRT2).toFixed(4));
    }
  }
  return Number((2 * (wM + hM) - (8 - 2 * Math.PI) * cr).toFixed(4));
}

/**
 * 1D steady-state center-of-glass cavity thermal resistance (m²K/W) based on cavity width,
 * gas fill thermal conductivity/convection (AIR, ARGON, KRYPTON), and facing surface emissivity.
 * Simplified preliminary analytical model (non-certified).
 */
function computeCavityThermalResistance(
  cavityMm: number,
  gasFill: string | undefined,
  hasLowE: boolean
): number {
  const s = Math.max(0.004, Math.min(0.03, cavityMm / 1000));
  const eps1 = 0.837;
  const eps2 = hasLowE ? 0.04 : 0.837;
  const epsEff = 1 / (1 / eps1 + 1 / eps2 - 1);
  // 4 * sigma * Tm^3 at Tm ≈ 283K ≈ 5.14 W/m²K
  const hr = 5.14 * epsEff;

  const gas = (gasFill || 'ARGON').toUpperCase();
  let lambdaGas = 0.0168; // Argon at ~10°C
  let optimalWidthM = 0.016;
  if (gas === 'KRYPTON') {
    lambdaGas = 0.009;
    optimalWidthM = 0.012;
  } else if (gas === 'AIR') {
    lambdaGas = 0.025;
    optimalWidthM = 0.016;
  }

  const nu =
    s <= optimalWidthM ? 1.0 : 1.0 + 0.65 * Math.pow((s - optimalWidthM) / optimalWidthM, 1.15);
  const hg = nu * (lambdaGas / s);
  return 1 / Math.max(0.5, hr + hg);
}

function glassAbsorptionCoeffPerM(glassType: string): number {
  switch (glassType.toUpperCase()) {
    case 'TINTED':
      return 65;
    case 'REFLECTIVE':
      return 78;
    case 'FROSTED':
      return 45;
    case 'LOW_E':
      return 16;
    default:
      return 6;
  }
}

/**
 * Compute exact geometric & nominal multi-layer mass figures alongside preliminary
 * non-certified analytical thermal, optical, and acoustic estimates from the resolved layer stack.
 */
export function calculateOpticalThermalMetrics(
  params: GlassEngineeringParams,
  layers?: Glass3dLayer[]
): OpticalThermalMetrics {
  const resolvedLayers =
    layers && layers.length > 0 ? layers : buildDefaultLayersForConfig(params);
  const isCurved =
    (params.glassType || '').toUpperCase() === 'CURVED' ||
    (typeof params.arcAngleDeg === 'number' && params.arcAngleDeg >= 10);

  if (isCurved) {
    const radiusMm = params.bendRadiusMm ?? 1600;
    const maxLayerThicknessMm = Math.max(...resolvedLayers.map((layer) => layer.thicknessMm));
    if (!Number.isFinite(radiusMm) || radiusMm <= maxLayerThicknessMm / 2) {
      throw new RangeError('Curved glass bend radius must exceed half of every layer thickness.');
    }
    const angleDeg = params.arcAngleDeg ?? 32;
    if (!Number.isFinite(angleDeg) || angleDeg < 10 || angleDeg > 150) {
      throw new RangeError('Curved glass arc angle must be between 10 and 150 degrees.');
    }
  }

  const wM = Math.max(0.05, params.widthMm / 1000);
  const hM = Math.max(0.05, params.heightMm / 1000);
  const cornerRadiusM = Math.max(0, (params.cornerRadiusMm ?? 0) / 1000);

  let validDrillHoleCount = 0;
  if (!isCurved && params.drillHoles && params.drillHoles.length > 0) {
    for (const h of params.drillHoles) {
      if (
        isDrillHoleInsideProfile({
          widthM: wM,
          heightM: hM,
          shape: params.shape,
          cornerRadiusM,
          customShapePreset: params.customShapePreset,
          cxM: h.xMm / 1000,
          cyM: h.yMm / 1000,
          radiusM: Math.max(0.002, h.diameterMm / 2000),
        })
      ) {
        validDrillHoleCount++;
      }
    }
  }

  const areaM2 = computeGlassAreaM2({
    widthMm: params.widthMm,
    heightMm: params.heightMm,
    shape: params.shape,
    cornerRadiusMm: params.cornerRadiusMm,
    customShapePreset: params.customShapePreset,
    drillHoles: params.drillHoles,
    curved: isCurved,
    bendRadiusMm: params.bendRadiusMm,
    arcAngleDeg: params.arcAngleDeg,
  });

  const perimeterM = computeGlassPerimeterM({
    widthMm: params.widthMm,
    heightMm: params.heightMm,
    shape: params.shape,
    cornerRadiusMm: params.cornerRadiusMm,
    customShapePreset: params.customShapePreset,
  });

  const glassLayers = resolvedLayers.filter((l) => l.layerType === 'GLASS');
  const interlayerLayers = resolvedLayers.filter((l) => l.layerType === 'INTERLAYER');
  const cavityLayers = resolvedLayers.filter(
    (l) => l.layerType === 'AIR_GAP' || l.layerType === 'SPACER'
  );
  const hasLowE =
    (params.glassType || '').toUpperCase() === 'LOW_E' ||
    (params.surfaceTreatment || '').toUpperCase() === 'LOW_E' ||
    resolvedLayers.some(
      (l) => l.layerType === 'COATING' || (l.glassType || '').toUpperCase() === 'LOW_E'
    );

  const totalThicknessMm = Number(
    resolvedLayers.reduce((sum, l) => sum + (l.thicknessMm || 0), 0).toFixed(2)
  );
  const glassThicknessMm = Number(
    glassLayers.reduce((sum, l) => sum + (l.thicknessMm || 0), 0).toFixed(2)
  );

  // Exact nominal multi-layer mass: glass (2500 kg/m³) + interlayers + perimeter spacer (0 kg/m³ for gas)
  const interlayerMassPerM2 = interlayerLayers.reduce((sum, l) => {
    const density = INTERLAYER_DENSITY_KG_M3[(l.interlayerType || 'PVB').toUpperCase()] ?? 1070;
    return sum + (l.thicknessMm / 1000) * density;
  }, 0);
  const spacerMassKg = cavityLayers.reduce((sum, l) => {
    const mat = (l.spacerMaterial || params.spacerMaterial || 'ALUMINUM').toUpperCase();
    const linearDensity = SPACER_LINEAR_DENSITY_KG_M[mat] ?? 0.16;
    return sum + perimeterM * linearDensity;
  }, 0);

  const weightPerM2Kg = Number(
    ((glassThicknessMm / 1000) * SODA_LIME_DENSITY_KG_M3 + interlayerMassPerM2).toFixed(2)
  );
  const weightKg = Number((weightPerM2Kg * areaM2 + spacerMassKg).toFixed(2));

  // Preliminary 1D steady-state thermal resistance U-value estimate (Rse=0.04, Rsi=0.13 m²K/W)
  let rTotal = 0.04 + 0.13;
  let opticalTransmittance = 1.0;

  for (const l of glassLayers) {
    const dM = Math.max(0.001, l.thicknessMm / 1000);
    rTotal += dM / 1.0; // soda-lime thermal conductivity λ ≈ 1.0 W/mK
    const paneType = (l.glassType || params.glassType || 'CLEAR_FLOAT').toUpperCase();
    const alpha = glassAbsorptionCoeffPerM(paneType);
    // Two air-glass Fresnel interfaces (~4% reflection each -> ~0.92 factor) * Beer-Lambert attenuation
    opticalTransmittance *= 0.92 * Math.exp(-alpha * dM);
  }
  for (const l of interlayerLayers) {
    const dM = Math.max(0.0003, l.thicknessMm / 1000);
    rTotal += dM / 0.2; // PVB/SGP λ ≈ 0.20 W/mK
    opticalTransmittance *= 0.985;
  }
  for (const l of cavityLayers) {
    const gas = l.gasFill || params.gasFill || 'ARGON';
    rTotal += computeCavityThermalResistance(l.thicknessMm || 12, gas, hasLowE);
  }

  // Single-pane Low-E reduces interior radiative heat transfer slightly
  if (cavityLayers.length === 0 && hasLowE) {
    rTotal += 0.09;
  }

  const uValue = Number((1 / Math.max(0.12, rTotal)).toFixed(2));

  const baseGlass = (params.glassType || 'CLEAR_FLOAT').toUpperCase();
  let vtPct = opticalTransmittance * 100;
  if (params.surfaceTreatment === 'FROSTED' || params.surfaceTreatment === 'ETCHED') {
    vtPct *= 0.78;
  }
  vtPct = Math.round(Math.max(8, Math.min(92, vtPct)));

  const baseReflectance =
    baseGlass === 'REFLECTIVE'
      ? 34
      : hasLowE
        ? 13
        : baseGlass === 'TINTED'
          ? 6.5
          : 8;
  const reflectancePct = Math.round(
    Math.min(55, baseReflectance + Math.max(0, glassLayers.length - 1) * 4)
  );

  const shgcFactor = hasLowE ? 0.68 : baseGlass === 'REFLECTIVE' ? 0.72 : 0.88;
  const shgc = Number(
    Math.max(0.18, Math.min(0.88, (vtPct / 100) * shgcFactor - cavityLayers.length * 0.04)).toFixed(
      2
    )
  );

  // Preliminary mass-law acoustic estimate (non-certified)
  let acousticRw = 29 + Math.round(glassThicknessMm * 0.45);
  if (interlayerLayers.length > 0) acousticRw += 4;
  if (cavityLayers.length === 1) acousticRw += 3;
  if (cavityLayers.length >= 2) acousticRw += 6;

  return {
    uValueWm2K: uValue,
    shgc,
    visibleTransmittancePct: vtPct,
    reflectancePct,
    acousticRwDb: Math.min(52, acousticRw),
    areaM2,
    perimeterM,
    glassThicknessMm,
    totalThicknessMm,
    weightKg,
    weightPerM2Kg,
    validDrillHoleCount,
    refractiveIndex: 1.52,
    calculationClassification: 'EXACT_GEOMETRY_AND_MASS_WITH_PRELIMINARY_ESTIMATES',
    estimateDisclaimer: PRELIMINARY_ESTIMATE_DISCLAIMER,
  };
}

/**
 * Format millimeter dimensions in the selected engineering unit.
 */
export function formatDimension(valueMm: number, unit: MeasurementUnit = 'mm'): string {
  switch (unit) {
    case 'cm':
      return `${(valueMm / 10).toFixed(1)} cm`;
    case 'in':
      return `${(valueMm / 25.4).toFixed(2)} in`;
    case 'm':
      return `${(valueMm / 1000).toFixed(3)} m`;
    case 'mm':
    default:
      return `${Math.round(valueMm * 10) / 10} mm`;
  }
}
