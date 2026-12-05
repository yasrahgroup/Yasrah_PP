import * as THREE from 'three';
import type {
  CustomShapePreset,
  EdgeType,
  GasFillType,
  Glass3dLayer,
  GlassDrillHole,
  GlassEngineeringParams,
  GlassShape,
  InterlayerType,
  SpacerMaterial,
  ViewerMode,
} from '../types';

export const MM_TO_M = 0.001;

export interface PositionedLayer {
  layer: Glass3dLayer;
  index: number;
  /** Center Z coordinate in meters (assembled mode guarantees zero overlap) */
  zCenterM: number;
  /** Thickness in meters */
  thicknessM: number;
  /** Start Z in meters (back face) */
  zMinM: number;
  /** End Z in meters (front face) */
  zMaxM: number;
}

export interface StackLayoutResult {
  layers: PositionedLayer[];
  totalAssembledThicknessMm: number;
  totalDisplayDepthM: number;
}

/**
 * Nominal thickness input contract: sum of glass and interlayer layers, excluding
 * insulating cavities. Total assembled thickness is derived from the resolved stack.
 */
export function computeSolidStackThicknessMm(layers: Glass3dLayer[]): number {
  return Number(
    layers
      .filter((layer) => layer.layerType === 'GLASS' || layer.layerType === 'INTERLAYER')
      .reduce((sum, layer) => sum + layer.thicknessMm, 0)
      .toFixed(2)
  );
}

/**
 * Build an accurate engineering layer stack for a glass product configuration.
 * Ensures Laminated, Double Glazed / IGU, and Triple Glazed products have physically
 * distinct glass lites, PVB/SGP/EVA interlayers, and perimeter spacer / gas cavities.
 */
export function buildDefaultLayersForConfig(params: GlassEngineeringParams): Glass3dLayer[] {
  if (params.layers && params.layers.length > 0) {
    return [...params.layers]
      .sort((a, b) => a.layerSequence - b.layerSequence)
      .map((l, idx) => {
        const thicknessMm = Number(l.thicknessMm);
        if (!Number.isFinite(thicknessMm) || thicknessMm <= 0) {
          throw new RangeError(`Layer ${idx + 1} thickness must be a finite positive value.`);
        }
        return { ...l, layerSequence: idx + 1, thicknessMm };
      });
  }

  const glassType = (params.glassType || 'CLEAR_FLOAT').toUpperCase();
  const baseThick = Number(params.thicknessMm);
  if (!Number.isFinite(baseThick) || baseThick <= 0) {
    throw new RangeError('Solid stack thickness must be a finite positive value in millimeters.');
  }
  const interlayerType = (params.interlayerType || 'PVB') as InterlayerType;
  const interlayerThick = params.interlayerThicknessMm ?? 1.52;
  const spacerThick = params.spacerThicknessMm ?? 12;
  if (!Number.isFinite(interlayerThick) || interlayerThick <= 0) {
    throw new RangeError('Interlayer thickness must be a finite positive value in millimeters.');
  }
  if (!Number.isFinite(spacerThick) || spacerThick <= 0) {
    throw new RangeError('Cavity thickness must be a finite positive value in millimeters.');
  }
  const spacerMaterial = (params.spacerMaterial || 'ALUMINUM') as SpacerMaterial;
  const gasFill = (params.gasFill || 'ARGON') as GasFillType;
  const colorHex = params.colorHex || '#d8edf5';
  const transparency = params.transparency ?? 0.88;

  if (glassType === 'LAMINATED') {
    const paneThickness = Number(((baseThick - interlayerThick) / 2).toFixed(2));
    if (paneThickness <= 0) {
      throw new RangeError('Laminated solid stack must be thicker than its interlayer.');
    }
    return [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'TEMPERED',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Outer Glass Lite (${paneThickness}mm)`,
      },
      {
        layerSequence: 2,
        layerType: 'INTERLAYER',
        interlayerType,
        thicknessMm: interlayerThick,
        colorHex: '#e4eef8',
        transparency: 0.65,
        label: `${interlayerType} Interlayer (${interlayerThick}mm)`,
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'TEMPERED',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Inner Glass Lite (${paneThickness}mm)`,
      },
    ];
  }

  if (glassType === 'DOUBLE_GLAZED' || glassType === 'IGU') {
    const paneThickness = Number((baseThick / 2).toFixed(2));
    return [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Outer Glass Lite (${paneThickness}mm)`,
      },
      {
        layerSequence: 2,
        layerType: 'AIR_GAP',
        thicknessMm: spacerThick,
        spacerMaterial,
        gasFill,
        colorHex: '#aedcf2',
        transparency: 0.1,
        label: `${gasFill} Cavity + ${spacerMaterial} Spacer (${spacerThick}mm)`,
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'CLEAR_FLOAT',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Inner Glass Lite (${paneThickness}mm)`,
      },
    ];
  }

  if (glassType === 'TRIPLE_GLAZED') {
    const paneThickness = Number((baseThick / 3).toFixed(2));
    return [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Outer Low-E Lite (${paneThickness}mm)`,
      },
      {
        layerSequence: 2,
        layerType: 'AIR_GAP',
        thicknessMm: spacerThick,
        spacerMaterial,
        gasFill,
        colorHex: '#aedcf2',
        transparency: 0.1,
        label: `Outer ${gasFill} Cavity (${spacerThick}mm)`,
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'CLEAR_FLOAT',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Center Glass Lite (${paneThickness}mm)`,
      },
      {
        layerSequence: 4,
        layerType: 'AIR_GAP',
        thicknessMm: spacerThick,
        spacerMaterial,
        gasFill,
        colorHex: '#aedcf2',
        transparency: 0.1,
        label: `Inner ${gasFill} Cavity (${spacerThick}mm)`,
      },
      {
        layerSequence: 5,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: paneThickness,
        colorHex,
        transparency,
        label: `Inner Low-E Lite (${paneThickness}mm)`,
      },
    ];
  }

  return [
    {
      layerSequence: 1,
      layerType: 'GLASS',
      glassType,
      thicknessMm: baseThick,
      colorHex,
      transparency,
      label: `${glassType.replace(/_/g, ' ')} (${baseThick}mm)`,
    },
  ];
}

/**
 * Compute exact cumulative Z-axis positions for every layer in the glass stack.
 * - Assembled & Cross-Section: contiguous contact with ZERO Z-overlap, centered at Z=0.
 * - Exploded: uniform Z-axis separation gap proportional to explosionFactor (0..1).
 */
export function computeLayerStackLayout(
  layers: Glass3dLayer[],
  viewMode: ViewerMode = 'assembled',
  explosionFactor = 1.0
): StackLayoutResult {
  const ordered = [...layers].sort((a, b) => a.layerSequence - b.layerSequence);
  if (ordered.some((layer) => !Number.isFinite(layer.thicknessMm) || layer.thicknessMm <= 0)) {
    throw new RangeError('Every layer thickness must be a finite positive value in millimeters.');
  }
  const totalAssembledThicknessMm = ordered.reduce((sum, l) => sum + l.thicknessMm, 0);

  // Gap between layers in meters when exploded
  const clampedExplosion = Math.max(0, Math.min(2, explosionFactor));
  const gapM = viewMode === 'exploded' ? 0.08 * clampedExplosion : 0;

  const totalThicknessM = totalAssembledThicknessMm * MM_TO_M;
  const totalGapM = Math.max(0, ordered.length - 1) * gapM;
  const totalDisplayDepthM = totalThicknessM + totalGapM;

  let cursorZ = -totalDisplayDepthM / 2;
  const positioned: PositionedLayer[] = ordered.map((layer, index) => {
    const thicknessM = layer.thicknessMm * MM_TO_M;
    const zMinM = cursorZ;
    const zCenterM = cursorZ + thicknessM / 2;
    const zMaxM = cursorZ + thicknessM;
    cursorZ = zMaxM + gapM;
    return {
      layer,
      index,
      zCenterM,
      thicknessM,
      zMinM,
      zMaxM,
    };
  });

  return {
    layers: positioned,
    totalAssembledThicknessMm: Number(totalAssembledThicknessMm.toFixed(2)),
    totalDisplayDepthM,
  };
}

/**
 * Validate that a circular drill hole (with minimum edge safety margin) lies strictly
 * inside the actual 2D profile boundary for every supported architectural glass shape.
 */
export function isDrillHoleInsideProfile(options: {
  widthM: number;
  heightM: number;
  shape: GlassShape | string;
  cornerRadiusM?: number;
  customShapePreset?: CustomShapePreset | string;
  cxM: number;
  cyM: number;
  radiusM: number;
}): boolean {
  const wM = Math.max(0.02, options.widthM);
  const hM = Math.max(0.02, options.heightM);
  const hw = wM / 2;
  const hh = hM / 2;
  const shape = (options.shape || 'RECTANGULAR').toUpperCase();
  const { cxM: cx, cyM: cy, radiusM: r } = options;
  const margin = Math.max(0.008, r * 0.15);
  const effR = r + margin;

  if (Math.abs(cx) + effR > hw || Math.abs(cy) + effR > hh) {
    return false;
  }

  if (shape === 'CIRCULAR') {
    const outerR = Math.min(hw, hh);
    return Math.hypot(cx, cy) + effR <= outerR;
  }

  if (shape === 'OVAL') {
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const px = cx + effR * Math.cos(a);
      const py = cy + effR * Math.sin(a);
      if ((px * px) / (hw * hw) + (py * py) / (hh * hh) > 1.0) return false;
    }
    return true;
  }

  if (shape === 'CUSTOM') {
    const preset = (options.customShapePreset || 'ARCH_TOP').toUpperCase();
    if (preset === 'ARCH_TOP') {
      const archR = Math.min(hw, hM * 0.45);
      const springY = hh - archR;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        const px = cx + effR * Math.cos(a);
        const py = cy + effR * Math.sin(a);
        if (py > springY) {
          const dy = py - springY;
          if ((px * px) / (hw * hw) + (dy * dy) / (archR * archR) > 1.0) return false;
        }
      }
      return true;
    }
    if (preset === 'TRAPEZOID') {
      const topHalf = hw * 0.72;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        const px = cx + effR * Math.cos(a);
        const py = cy + effR * Math.sin(a);
        const t = (py + hh) / Math.max(1e-6, hM);
        const allowedHalf = hw + (topHalf - hw) * t;
        if (Math.abs(px) > allowedHalf) return false;
      }
      return true;
    }
    if (preset === 'NOTCHED_SHOWER') {
      const notchW = wM * 0.14;
      const notchH = hM * 0.18;
      return !(cx + effR > hw - notchW && cy + effR > hh - notchH);
    }
    if (preset === 'L_CUTOUT') {
      const cutW = wM * 0.35;
      const cutH = hM * 0.35;
      return !(cx + effR > hw - cutW && cy + effR > hh - cutH);
    }
    if (preset === 'OCTAGON') {
      const c = Math.min(wM, hM) * 0.22;
      const limit = hw + hh - c;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        const px = cx + effR * Math.cos(a);
        const py = cy + effR * Math.sin(a);
        if (Math.abs(px) + Math.abs(py) > limit) return false;
      }
      return true;
    }
  }

  // RECTANGULAR corner radius check
  const cr = Math.max(0, Math.min(options.cornerRadiusM ?? 0, Math.min(hw, hh) * 0.48));
  if (cr > 0.001) {
    const ax = Math.abs(cx);
    const ay = Math.abs(cy);
    if (ax > hw - cr && ay > hh - cr) {
      const dx = ax - (hw - cr);
      const dy = ay - (hh - cr);
      return Math.hypot(dx, dy) + effR <= cr;
    }
  }
  return true;
}

/**
 * Build a 2D glass profile THREE.Shape in the upright XY plane (centered at 0,0)
 * using real physical dimensions in meters.
 */
export function buildGlassProfileShape(options: {
  widthM: number;
  heightM: number;
  shape: GlassShape;
  cornerRadiusM?: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  insetM?: number;
}): THREE.Shape {
  const inset = Math.max(0, options.insetM ?? 0);
  const w = Math.max(0.02, options.widthM - inset * 2);
  const h = Math.max(0.02, options.heightM - inset * 2);
  const hw = w / 2;
  const hh = h / 2;
  const profile = new THREE.Shape();

  switch (options.shape) {
    case 'CIRCULAR': {
      // True upright circular glass plate in XY plane (diameter = min(widthM, heightM))
      const r = Math.min(hw, hh);
      profile.absarc(0, 0, r, 0, Math.PI * 2, false);
      break;
    }

    case 'OVAL': {
      // True elliptical glass plate in XY plane
      profile.absellipse(0, 0, hw, hh, 0, Math.PI * 2, false, 0);
      break;
    }

    case 'CUSTOM': {
      const preset = options.customShapePreset || 'ARCH_TOP';
      if (preset === 'ARCH_TOP') {
        const archR = Math.min(hw, h * 0.45);
        const springY = hh - archR;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, springY);
        profile.absellipse(0, springY, hw, archR, 0, Math.PI, false, 0);
        profile.lineTo(-hw, -hh);
      } else if (preset === 'TRAPEZOID') {
        const topHalfW = hw * 0.72;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(topHalfW, hh);
        profile.lineTo(-topHalfW, hh);
        profile.closePath();
      } else if (preset === 'NOTCHED_SHOWER') {
        const notchW = w * 0.14;
        const notchH = h * 0.18;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, hh - notchH);
        profile.lineTo(hw - notchW, hh - notchH);
        profile.lineTo(hw - notchW, hh);
        profile.lineTo(-hw, hh);
        profile.closePath();
      } else if (preset === 'L_CUTOUT') {
        const cutW = w * 0.35;
        const cutH = h * 0.35;
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, hh - cutH);
        profile.lineTo(hw - cutW, hh - cutH);
        profile.lineTo(hw - cutW, hh);
        profile.lineTo(-hw, hh);
        profile.closePath();
      } else {
        // OCTAGON
        const c = Math.min(w, h) * 0.22;
        profile.moveTo(-hw + c, -hh);
        profile.lineTo(hw - c, -hh);
        profile.lineTo(hw, -hh + c);
        profile.lineTo(hw, hh - c);
        profile.lineTo(hw - c, hh);
        profile.lineTo(-hw + c, hh);
        profile.lineTo(-hw, hh - c);
        profile.lineTo(-hw, -hh + c);
        profile.closePath();
      }
      break;
    }

    case 'RECTANGULAR':
    default: {
      const r = Math.max(0, Math.min(options.cornerRadiusM ?? 0, Math.min(hw, hh) * 0.98));
      if (r > 0.0005) {
        profile.moveTo(-hw + r, -hh);
        profile.lineTo(hw - r, -hh);
        profile.quadraticCurveTo(hw, -hh, hw, -hh + r);
        profile.lineTo(hw, hh - r);
        profile.quadraticCurveTo(hw, hh, hw - r, hh);
        profile.lineTo(-hw + r, hh);
        profile.quadraticCurveTo(-hw, hh, -hw, hh - r);
        profile.lineTo(-hw, -hh + r);
        profile.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      } else {
        profile.moveTo(-hw, -hh);
        profile.lineTo(hw, -hh);
        profile.lineTo(hw, hh);
        profile.lineTo(-hw, hh);
        profile.closePath();
      }
      break;
    }
  }

  // Add optional drilled hardware holes strictly inside the actual 2D profile boundary
  if (options.drillHoles && options.drillHoles.length > 0 && inset === 0) {
    for (const hole of options.drillHoles) {
      const rM = Math.max(0.002, (hole.diameterMm / 2) * MM_TO_M);
      const cx = hole.xMm * MM_TO_M;
      const cy = hole.yMm * MM_TO_M;
      if (
        isDrillHoleInsideProfile({
          widthM: w,
          heightM: h,
          shape: options.shape,
          cornerRadiusM: options.cornerRadiusM,
          customShapePreset: options.customShapePreset,
          cxM: cx,
          cyM: cy,
          radiusM: rM,
        })
      ) {
        const holePath = new THREE.Path();
        holePath.absarc(cx, cy, rM, 0, Math.PI * 2, true);
        profile.holes.push(holePath);
      }
    }
  }

  return profile;
}

/**
 * Resolve edge bevel parameters from architectural edge profile type.
 */
function getEdgeBevelSettings(edgeType: EdgeType | string | undefined, thicknessM: number) {
  const norm = (edgeType || 'FLAT').toUpperCase();
  const maxBevel = Math.min(thicknessM * 0.28, 0.004);
  switch (norm) {
    case 'BEVELED':
      return {
        bevelEnabled: true,
        bevelThickness: Math.min(thicknessM * 0.25, 0.0035),
        bevelSize: Math.min(thicknessM * 0.45, 0.008),
        bevelSegments: 2,
      };
    case 'PENCIL':
      return {
        bevelEnabled: true,
        bevelThickness: maxBevel,
        bevelSize: maxBevel,
        bevelSegments: 6,
      };
    case 'OGEE':
      return {
        bevelEnabled: true,
        bevelThickness: Math.min(thicknessM * 0.3, 0.0045),
        bevelSize: Math.min(thicknessM * 0.5, 0.009),
        bevelSegments: 4,
      };
    case 'POLISHED':
      return {
        bevelEnabled: true,
        bevelThickness: Math.min(thicknessM * 0.12, 0.0012),
        bevelSize: Math.min(thicknessM * 0.12, 0.0012),
        bevelSegments: 3,
      };
    case 'FLAT':
    default:
      return {
        bevelEnabled: true,
        bevelThickness: Math.min(thicknessM * 0.06, 0.0006),
        bevelSize: Math.min(thicknessM * 0.06, 0.0006),
        bevelSegments: 1,
      };
  }
}

/**
 * Build a true watertight cylindrically-bent curved glass shell BufferGeometry.
 * Arc spans widthM along a cylinder of radius R, with radial thickness thicknessM,
 * centered at origin so the midpoint of the arc lies near Z=0.
 */
export function buildCurvedGlassGeometry(options: {
  widthM: number;
  heightM: number;
  thicknessM: number;
  bendRadiusM?: number;
  arcAngleDeg?: number;
  radialSegments?: number;
  /** Optional concentric radial offset in meters for multi-layer curved stacks (zero pinching/overlap) */
  radialOffsetM?: number;
}): THREE.BufferGeometry {
  const w = options.widthM;
  const h = options.heightM;
  const t = options.thicknessM;
  if (![w, h, t].every(Number.isFinite) || w <= 0 || h <= 0 || t <= 0) {
    throw new RangeError('Curved pane dimensions and thickness must be finite positive values.');
  }
  const segs = Math.max(16, Math.min(96, options.radialSegments ?? 48));
  const radialOffset = options.radialOffsetM ?? 0;

  // Derive consistent base radius & central angle
  let arcAngleRad: number;
  let baseMidRadius: number;
  if (typeof options.arcAngleDeg === 'number') {
    if (!Number.isFinite(options.arcAngleDeg) || options.arcAngleDeg < 10 || options.arcAngleDeg > 150) {
      throw new RangeError('Curved glass arc angle must be between 10 and 150 degrees.');
    }
    arcAngleRad = THREE.MathUtils.degToRad(options.arcAngleDeg);
    const requestedRadius = options.bendRadiusM ?? 0;
    if (!Number.isFinite(requestedRadius) || requestedRadius <= t / 2) {
      throw new RangeError('Curved glass bend radius must exceed half the glass thickness.');
    }
    baseMidRadius = Math.max(requestedRadius, w / arcAngleRad);
  } else {
    baseMidRadius = Math.max(w * 0.6, options.bendRadiusM ?? Math.max(w * 1.15, 0.8));
    arcAngleRad = Math.min(Math.PI * 0.92, w / baseMidRadius);
  }

  const layerMidRadius = Math.max(0.05, baseMidRadius + radialOffset);
  const rOuter = layerMidRadius + t / 2;
  const rInner = Math.max(0.02, layerMidRadius - t / 2);
  const halfAngle = arcAngleRad / 2;
  const hh = h / 2;

  // Anchor Z relative to shared baseMidRadius so concentric layers share exact cylinder axis
  const zOffset = -baseMidRadius * Math.cos(halfAngle * 0.5);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    u0: number,
    u1: number
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const a0 = -halfAngle + u0 * arcAngleRad;
    const a1 = -halfAngle + u1 * arcAngleRad;

    const sin0 = Math.sin(a0);
    const cos0 = Math.cos(a0);
    const sin1 = Math.sin(a1);
    const cos1 = Math.cos(a1);

    // Outer face (+normal outward)
    const oBL: [number, number, number] = [rOuter * sin0, -hh, rOuter * cos0 + zOffset];
    const oBR: [number, number, number] = [rOuter * sin1, -hh, rOuter * cos1 + zOffset];
    const oTR: [number, number, number] = [rOuter * sin1, hh, rOuter * cos1 + zOffset];
    const oTL: [number, number, number] = [rOuter * sin0, hh, rOuter * cos0 + zOffset];
    pushQuad(oBL, oBR, oTR, oTL, u0, u1);

    // Inner face (+normal inward)
    const iBL: [number, number, number] = [rInner * sin0, -hh, rInner * cos0 + zOffset];
    const iBR: [number, number, number] = [rInner * sin1, -hh, rInner * cos1 + zOffset];
    const iTR: [number, number, number] = [rInner * sin1, hh, rInner * cos1 + zOffset];
    const iTL: [number, number, number] = [rInner * sin0, hh, rInner * cos0 + zOffset];
    pushQuad(iBR, iBL, iTL, iTR, u1, u0);

    // Top edge cap
    pushQuad(oTL, oTR, iTR, iTL, u0, u1);

    // Bottom edge cap
    pushQuad(iBL, iBR, oBR, oBL, u0, u1);

    // Left vertical edge cap
    if (i === 0) {
      pushQuad(iBL, oBL, oTL, iTL, 0, 1);
    }
    // Right vertical edge cap
    if (i === segs - 1) {
      pushQuad(oBR, iBR, iTR, oTR, 0, 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Build an accurate single glass pane or interlayer BufferGeometry centered at Z=0.
 * - Supports RECTANGULAR (with real cornerRadiusMm), CIRCULAR (upright XY), OVAL (XY),
 *   CUSTOM architectural profiles & drilled holes, and CURVED cylindrical-arc glass.
 */
export function buildGlassPaneGeometry(options: {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  shape?: GlassShape;
  glassType?: string;
  cornerRadiusMm?: number;
  edgeType?: EdgeType | string;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  radialOffsetM?: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  isInterlayer?: boolean;
}): THREE.BufferGeometry {
  const widthM = Math.max(0.05, options.widthMm * MM_TO_M);
  const heightM = Math.max(0.05, options.heightMm * MM_TO_M);
  const thicknessM = Math.max(0.0005, options.thicknessMm * MM_TO_M);
  const isCurved =
    (options.glassType || '').toUpperCase() === 'CURVED' ||
    (typeof options.arcAngleDeg === 'number' && options.arcAngleDeg >= 10);

  if (isCurved) {
    return buildCurvedGlassGeometry({
      widthM,
      heightM,
      thicknessM,
      bendRadiusM: options.bendRadiusMm ? options.bendRadiusMm * MM_TO_M : undefined,
      arcAngleDeg: options.arcAngleDeg,
      radialOffsetM: options.radialOffsetM,
    });
  }

  const shape = buildGlassProfileShape({
    widthM,
    heightM,
    shape: options.shape || 'RECTANGULAR',
    cornerRadiusM: (options.cornerRadiusMm ?? 0) * MM_TO_M,
    customShapePreset: options.customShapePreset,
    drillHoles: options.drillHoles,
  });

  const bevel = options.isInterlayer
    ? { bevelEnabled: false, bevelThickness: 0, bevelSize: 0, bevelSegments: 1 }
    : getEdgeBevelSettings(options.edgeType, thicknessM);

  // Subtract 2 * bevelThickness from extrusion depth so total Z thickness equals thicknessM exactly
  const extrudeDepth = Math.max(
    0.0003,
    thicknessM - (bevel.bevelEnabled ? bevel.bevelThickness * 2 : 0)
  );

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    curveSegments: 48,
    steps: 1,
    bevelEnabled: bevel.bevelEnabled,
    bevelThickness: bevel.bevelThickness,
    bevelSize: bevel.bevelSize,
    bevelSegments: bevel.bevelSegments,
  });

  // Center strictly on Z=0 so z spans [-thicknessM/2, +thicknessM/2]
  geometry.translate(0, 0, -extrudeDepth / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Build a hollow perimeter spacer frame geometry for Double/Triple Glazed IGU cavities.
 * Inset slightly from the outer edge for secondary polysulfide/silicone seal sightline.
 */
export function buildSpacerFrameGeometry(options: {
  widthMm: number;
  heightMm: number;
  spacerThicknessMm: number;
  shape?: GlassShape;
  glassType?: string;
  cornerRadiusMm?: number;
  customShapePreset?: CustomShapePreset;
  spacerBarWidthMm?: number;
  edgeInsetMm?: number;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  radialOffsetM?: number;
}): THREE.BufferGeometry {
  const widthM = Math.max(0.05, options.widthMm * MM_TO_M);
  const heightM = Math.max(0.05, options.heightMm * MM_TO_M);
  const depthM = Math.max(0.004, options.spacerThicknessMm * MM_TO_M);
  const edgeInsetM = Math.min(
    Math.min(widthM, heightM) * 0.08,
    (options.edgeInsetMm ?? 6) * MM_TO_M
  );
  const barWidthM = Math.min(
    Math.min(widthM, heightM) * 0.12,
    (options.spacerBarWidthMm ?? 12) * MM_TO_M
  );

  const isCurved =
    (options.glassType || '').toUpperCase() === 'CURVED' ||
    (typeof options.arcAngleDeg === 'number' && options.arcAngleDeg >= 10);

  if (isCurved) {
    // Build a true concentric curved perimeter spacer frame (top, bottom, left, right curved bars)
    const arcDeg = options.arcAngleDeg ?? 32;
    if (!Number.isFinite(arcDeg) || arcDeg < 10 || arcDeg > 150) {
      throw new RangeError('Curved glass arc angle must be between 10 and 150 degrees.');
    }
    const arcRad = THREE.MathUtils.degToRad(arcDeg);
    const baseMidRadius = Math.max(
      options.bendRadiusMm ? options.bendRadiusMm * MM_TO_M : 0,
      widthM / arcRad
    );
    const layerMid = Math.max(0.05, baseMidRadius + (options.radialOffsetM ?? 0));
    const rOuter = layerMid + depthM / 2;
    const rInner = Math.max(0.02, layerMid - depthM / 2);
    const halfAngle = arcRad / 2;
    const zOffset = -baseMidRadius * Math.cos(halfAngle * 0.5);
    const hh = heightM / 2;

    const angleInset = edgeInsetM / Math.max(0.1, baseMidRadius);
    const angleBar = barWidthM / Math.max(0.1, baseMidRadius);
    const tMin = -halfAngle + angleInset;
    const tMax = halfAngle - angleInset;
    const yBot = -hh + edgeInsetM;
    const yTop = hh - edgeInsetM;

    const positions: number[] = [];
    const indices: number[] = [];

    const pushQuad = (
      p0: [number, number, number],
      p1: [number, number, number],
      p2: [number, number, number],
      p3: [number, number, number]
    ) => {
      const b = positions.length / 3;
      positions.push(...p0, ...p1, ...p2, ...p3);
      indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };

    const appendCurvedBar = (aStart: number, aEnd: number, y0: number, y1: number, segs: number) => {
      if (aEnd <= aStart || y1 <= y0) return;
      for (let i = 0; i < segs; i++) {
        const a0 = aStart + ((aEnd - aStart) * i) / segs;
        const a1 = aStart + ((aEnd - aStart) * (i + 1)) / segs;
        const s0 = Math.sin(a0), c0 = Math.cos(a0);
        const s1 = Math.sin(a1), c1 = Math.cos(a1);
        const o00: [number, number, number] = [rOuter * s0, y0, rOuter * c0 + zOffset];
        const o10: [number, number, number] = [rOuter * s1, y0, rOuter * c1 + zOffset];
        const o11: [number, number, number] = [rOuter * s1, y1, rOuter * c1 + zOffset];
        const o01: [number, number, number] = [rOuter * s0, y1, rOuter * c0 + zOffset];
        const i00: [number, number, number] = [rInner * s0, y0, rInner * c0 + zOffset];
        const i10: [number, number, number] = [rInner * s1, y0, rInner * c1 + zOffset];
        const i11: [number, number, number] = [rInner * s1, y1, rInner * c1 + zOffset];
        const i01: [number, number, number] = [rInner * s0, y1, rInner * c0 + zOffset];
        pushQuad(o00, o10, o11, o01);
        pushQuad(i10, i00, i01, i11);
        pushQuad(o01, o11, i11, i01);
        pushQuad(i00, i10, o10, o00);
        if (i === 0) pushQuad(i00, o00, o01, i01);
        if (i === segs - 1) pushQuad(o10, i10, i11, o11);
      }
    };

    appendCurvedBar(tMin, tMax, yTop - barWidthM, yTop, 28);
    appendCurvedBar(tMin, tMax, yBot, yBot + barWidthM, 28);
    appendCurvedBar(tMin, tMin + angleBar, yBot + barWidthM, yTop - barWidthM, 4);
    appendCurvedBar(tMax - angleBar, tMax, yBot + barWidthM, yTop - barWidthM, 4);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }

  const outerShape = buildGlassProfileShape({
    widthM,
    heightM,
    shape: options.shape || 'RECTANGULAR',
    cornerRadiusM: Math.max(0, (options.cornerRadiusMm ?? 0) * MM_TO_M - edgeInsetM),
    customShapePreset: options.customShapePreset,
    insetM: edgeInsetM,
  });

  const innerShape = buildGlassProfileShape({
    widthM,
    heightM,
    shape: options.shape || 'RECTANGULAR',
    cornerRadiusM: Math.max(
      0,
      (options.cornerRadiusMm ?? 0) * MM_TO_M - edgeInsetM - barWidthM
    ),
    customShapePreset: options.customShapePreset,
    insetM: edgeInsetM + barWidthM,
  });

  const innerHolePoints = innerShape.getPoints(48);
  const holePath = new THREE.Path(innerHolePoints);
  outerShape.holes.push(holePath);

  const geometry = new THREE.ExtrudeGeometry(outerShape, {
    depth: depthM,
    curveSegments: 48,
    bevelEnabled: false,
  });
  geometry.translate(0, 0, -depthM / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Build the subtle translucent gas cavity prism (or concentric curved shell) inside the perimeter spacer frame.
 */
export function buildGasCavityGeometry(options: {
  widthMm: number;
  heightMm: number;
  spacerThicknessMm: number;
  shape?: GlassShape;
  glassType?: string;
  cornerRadiusMm?: number;
  customShapePreset?: CustomShapePreset;
  spacerBarWidthMm?: number;
  edgeInsetMm?: number;
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  radialOffsetM?: number;
}): THREE.BufferGeometry {
  const widthM = Math.max(0.05, options.widthMm * MM_TO_M);
  const heightM = Math.max(0.05, options.heightMm * MM_TO_M);
  const depthM = Math.max(0.002, (options.spacerThicknessMm - 0.4) * MM_TO_M);
  const totalInsetM = Math.min(
    Math.min(widthM, heightM) * 0.2,
    ((options.edgeInsetMm ?? 6) + (options.spacerBarWidthMm ?? 12)) * MM_TO_M
  );

  const isCurved =
    (options.glassType || '').toUpperCase() === 'CURVED' ||
    (typeof options.arcAngleDeg === 'number' && options.arcAngleDeg >= 10);

  if (isCurved) {
    const innerW = Math.max(0.05, widthM - totalInsetM * 2);
    const innerH = Math.max(0.05, heightM - totalInsetM * 2);
    const fullArc = options.arcAngleDeg ?? 32;
    if (!Number.isFinite(fullArc) || fullArc < 10 || fullArc > 150) {
      throw new RangeError('Curved glass arc angle must be between 10 and 150 degrees.');
    }
    return buildCurvedGlassGeometry({
      widthM: innerW,
      heightM: innerH,
      thicknessM: depthM,
      bendRadiusM: options.bendRadiusMm ? options.bendRadiusMm * MM_TO_M : undefined,
      arcAngleDeg: fullArc * (innerW / widthM),
      radialOffsetM: options.radialOffsetM,
    });
  }

  const innerShape = buildGlassProfileShape({
    widthM,
    heightM,
    shape: options.shape || 'RECTANGULAR',
    cornerRadiusM: Math.max(0, (options.cornerRadiusMm ?? 0) * MM_TO_M - totalInsetM),
    customShapePreset: options.customShapePreset,
    insetM: totalInsetM,
  });

  const geometry = new THREE.ExtrudeGeometry(innerShape, {
    depth: depthM,
    curveSegments: 48,
    bevelEnabled: false,
  });
  geometry.translate(0, 0, -depthM / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
