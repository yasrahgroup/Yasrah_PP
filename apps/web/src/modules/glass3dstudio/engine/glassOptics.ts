import type {
  GasFillType,
  Glass3dLayer,
  GlassEngineeringParams,
  InterlayerType,
  MeasurementUnit,
  OpticalThermalMetrics,
  SpacerMaterial,
} from '../types';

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

/**
 * Validated architectural glazing physical & optical material specs
 * aligned with EN 410 / ISO 9050 soda-lime silicate glass (n ≈ 1.52).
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
 * Compute surface area in m² respecting actual glass shape.
 */
export function computeGlassAreaM2(params: {
  widthMm: number;
  heightMm: number;
  shape?: string;
  cornerRadiusMm?: number;
  customShapePreset?: string;
  drillHoles?: Array<{ diameterMm: number }>;
}): number {
  const wM = Math.max(0.05, params.widthMm / 1000);
  const hM = Math.max(0.05, params.heightMm / 1000);
  const shape = (params.shape || 'RECTANGULAR').toUpperCase();

  let area = wM * hM;
  if (shape === 'CIRCULAR') {
    const r = wM / 2;
    area = Math.PI * r * r;
  } else if (shape === 'OVAL') {
    area = Math.PI * (wM / 2) * (hM / 2);
  } else if (shape === 'RECTANGULAR' && params.cornerRadiusMm && params.cornerRadiusMm > 0) {
    const r = Math.min(params.cornerRadiusMm / 1000, Math.min(wM, hM) / 2);
    area = wM * hM - (4 - Math.PI) * r * r;
  } else if (shape === 'CUSTOM') {
    switch (params.customShapePreset) {
      case 'ARCH_TOP': {
        const radius = wM / 2;
        const rectH = Math.max(0, hM - radius);
        area = wM * rectH + 0.5 * Math.PI * radius * radius;
        break;
      }
      case 'TRAPEZOID':
        area = ((wM + wM * 0.72) / 2) * hM;
        break;
      case 'NOTCHED_SHOWER':
        area = wM * hM - (wM * 0.12) * (hM * 0.18);
        break;
      case 'L_CUTOUT':
        area = wM * hM - (wM * 0.35) * (hM * 0.35);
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

  if (params.drillHoles && params.drillHoles.length > 0) {
    for (const hole of params.drillHoles) {
      const rM = Math.max(0, hole.diameterMm / 2000);
      area -= Math.PI * rM * rM;
    }
  }

  return Math.max(0.001, Number(area.toFixed(4)));
}

/**
 * Calculate EN 673 / EN 410 inspired architectural optical & thermal properties
 * from the actual assembled layer stack.
 */
export function calculateOpticalThermalMetrics(
  params: GlassEngineeringParams,
  resolvedLayers: Glass3dLayer[]
): OpticalThermalMetrics {
  const areaM2 = computeGlassAreaM2({
    widthMm: params.widthMm,
    heightMm: params.heightMm,
    shape: params.shape,
    cornerRadiusMm: params.cornerRadiusMm,
    customShapePreset: params.customShapePreset,
    drillHoles: params.drillHoles,
  });

  const glassLayers = resolvedLayers.filter((l) => l.layerType === 'GLASS');
  const interlayerLayers = resolvedLayers.filter((l) => l.layerType === 'INTERLAYER');
  const cavityLayers = resolvedLayers.filter(
    (l) => l.layerType === 'AIR_GAP' || l.layerType === 'SPACER'
  );
  const hasLowE =
    (params.glassType || '').toUpperCase() === 'LOW_E' ||
    resolvedLayers.some(
      (l) =>
        l.layerType === 'COATING' ||
        (l.glassType || '').toUpperCase() === 'LOW_E'
    );

  const totalThicknessMm = Number(
    resolvedLayers.reduce((sum, l) => sum + (l.thicknessMm || 0), 0).toFixed(2)
  );

  // Weight: glass (2500 kg/m³) + interlayers (1070 kg/m³) + perimeter spacer (~0.18 kg/m)
  const glassThicknessMm = glassLayers.reduce((sum, l) => sum + (l.thicknessMm || 0), 0);
  const interlayerMassPerM2 = interlayerLayers.reduce((sum, l) => {
    const density = INTERLAYER_DENSITY_KG_M3[(l.interlayerType || 'PVB').toUpperCase()] ?? 1070;
    return sum + (l.thicknessMm / 1000) * density;
  }, 0);
  const perimeterM = 2 * ((params.widthMm + params.heightMm) / 1000);
  const spacerMassKg = cavityLayers.length * perimeterM * 0.16;

  const weightPerM2Kg = Number(
    ((glassThicknessMm / 1000) * SODA_LIME_DENSITY_KG_M3 + interlayerMassPerM2).toFixed(2)
  );
  const weightKg = Number((weightPerM2Kg * areaM2 + spacerMassKg).toFixed(2));

  // Thermal transmittance U-value (W/m²K) based on EN 673 center-of-glass approximations
  const numCavities = cavityLayers.length;
  const gas = (params.gasFill || 'ARGON').toUpperCase();
  let uValue = 5.7; // Monolithic single glazing
  if (numCavities === 1) {
    uValue = hasLowE
      ? gas === 'KRYPTON'
        ? 1.0
        : gas === 'ARGON'
          ? 1.15
          : 1.45
      : gas === 'ARGON'
        ? 2.55
        : 2.8;
  } else if (numCavities >= 2) {
    uValue = hasLowE
      ? gas === 'KRYPTON'
        ? 0.55
        : gas === 'ARGON'
          ? 0.7
          : 0.9
      : 1.75;
  } else if (hasLowE) {
    uValue = 3.7;
  }

  // Visible Transmittance (VT) & SHGC
  const baseGlass = (params.glassType || 'CLEAR_FLOAT').toUpperCase();
  let vt = 89 - Math.max(0, glassThicknessMm - 4) * 0.45 - Math.max(0, glassLayers.length - 1) * 5;
  let shgc = 0.81 - Math.max(0, glassLayers.length - 1) * 0.08;
  let reflectance = 8 + Math.max(0, glassLayers.length - 1) * 4;

  if (baseGlass === 'LOW_E' || hasLowE) {
    vt = Math.min(vt, numCavities >= 2 ? 71 : 78);
    shgc = Math.min(shgc, numCavities >= 2 ? 0.5 : 0.58);
    reflectance += 5;
  }
  if (baseGlass === 'REFLECTIVE') {
    vt = Math.min(vt, 38);
    shgc = Math.min(shgc, 0.34);
    reflectance = 32;
  } else if (baseGlass === 'TINTED') {
    vt = Math.min(vt, 52);
    shgc = Math.min(shgc, 0.48);
    reflectance = 7;
  } else if (baseGlass === 'FROSTED' || params.surfaceTreatment === 'FROSTED') {
    vt = Math.min(vt, 66);
    shgc = Math.min(shgc, 0.64);
  }

  // Acoustic rating Rw (dB)
  let acousticRw = 29 + Math.round(glassThicknessMm * 0.45);
  if (interlayerLayers.length > 0) acousticRw += 4;
  if (numCavities === 1) acousticRw += 3;
  if (numCavities >= 2) acousticRw += 6;

  return {
    uValueWm2K: Number(uValue.toFixed(2)),
    shgc: Number(Math.max(0.18, Math.min(0.88, shgc)).toFixed(2)),
    visibleTransmittancePct: Math.round(Math.max(15, Math.min(92, vt))),
    reflectancePct: Math.round(Math.max(5, Math.min(45, reflectance))),
    acousticRwDb: Math.min(52, acousticRw),
    areaM2,
    totalThicknessMm,
    weightKg,
    weightPerM2Kg,
    refractiveIndex: 1.52,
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
