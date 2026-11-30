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
 * Build an accurate engineering layer stack for a glass product configuration.
 * Ensures Laminated, Double Glazed / IGU, and Triple Glazed products have physically
 * distinct glass lites, PVB/SGP/EVA interlayers, and perimeter spacer / gas cavities.
 */
export function buildDefaultLayersForConfig(params: GlassEngineeringParams): Glass3dLayer[] {
  if (params.layers && params.layers.length > 0) {
    return [...params.layers]
      .sort((a, b) => a.layerSequence - b.layerSequence)
      .map((l, idx) => ({
        ...l,
        layerSequence: idx + 1,
        thicknessMm: Math.max(0.1, Number(l.thicknessMm) || 6),
      }));
  }

  const glassType = (params.glassType || 'CLEAR_FLOAT').toUpperCase();
  const baseThick = Math.max(2, Number(params.thicknessMm) || 10);
  const interlayerType = (params.interlayerType || 'PVB') as InterlayerType;
  const interlayerThick = Math.max(0.38, Number(params.interlayerThicknessMm) || 1.52);
  const spacerThick = Math.max(6, Number(params.spacerThicknessMm) || 12);
  const spacerMaterial = (params.spacerMaterial || 'ALUMINUM') as SpacerMaterial;
  const gasFill = (params.gasFill || 'ARGON') as GasFillType;
  const colorHex = params.colorHex || '#d8edf5';
  const transparency = params.transparency ?? 0.88;

  if (glassType === 'LAMINATED') {
    const paneThickness = Math.max(3, Number(((baseThick - interlayerThick) / 2).toFixed(2)));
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
    const paneThickness = Math.max(4, Math.min(12, Math.round((baseThick / 2) * 10) / 10));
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
    const paneThickness = Math.max(4, Math.min(10, Math.round((baseThick / 3) * 10) / 10));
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
  const totalAssembledThicknessMm = ordered.reduce(
    (sum, l) => sum + Math.max(0.1, l.thicknessMm || 0),
    0
  );

  // Gap between layers in meters when exploded
  const clampedExplosion = Math.max(0, Math.min(2, explosionFactor));
  const gapM = viewMode === 'exploded' ? 0.08 * clampedExplosion : 0;

  const totalThicknessM = totalAssembledThicknessMm * MM_TO_M;
  const totalGapM = Math.max(0, ordered.length - 1) * gapM;
  const totalDisplayDepthM = totalThicknessM + totalGapM;

  let cursorZ = -totalDisplayDepthM / 2;
  const positioned: PositionedLayer[] = ordered.map((layer, index) => {
    const thicknessM = Math.max(0.0005, (layer.thicknessMm || 1) * MM_TO_M);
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
      // True upright circular glass plate in XY plane (diameter = widthM)
      const r = hw;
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
        profile.absarc(0, springY, hw, 0, Math.PI, false);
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

  // Add optional drilled hardware holes (only if they fit inside the glass)
  if (options.drillHoles && options.drillHoles.length > 0 && inset === 0) {
    for (const hole of options.drillHoles) {
      const rM = Math.max(0.003, (hole.diameterMm / 2) * MM_TO_M);
      const cx = hole.xMm * MM_TO_M;
      const cy = hole.yMm * MM_TO_M;
      if (Math.abs(cx) + rM < hw * 0.94 && Math.abs(cy) + rM < hh * 0.94) {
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
}): THREE.BufferGeometry {
  const w = Math.max(0.05, options.widthM);
  const h = Math.max(0.05, options.heightM);
  const t = Math.max(0.001, options.thicknessM);
  const segs = Math.max(16, Math.min(96, options.radialSegments ?? 48));

  // Derive consistent radius & central angle
  let arcAngleRad: number;
  let midRadius: number;
  if (options.arcAngleDeg && options.arcAngleDeg > 5) {
    arcAngleRad = THREE.MathUtils.degToRad(Math.min(165, Math.max(10, options.arcAngleDeg)));
    midRadius = w / arcAngleRad;
  } else {
    midRadius = Math.max(w * 0.6, options.bendRadiusM ?? Math.max(w * 1.15, 0.8));
    arcAngleRad = Math.min(Math.PI * 0.92, w / midRadius);
  }

  const rOuter = midRadius + t / 2;
  const rInner = Math.max(0.02, midRadius - t / 2);
  const halfAngle = arcAngleRad / 2;
  const hh = h / 2;

  // Offset Z so the center of the arc sits at Z=0
  const zOffset = -midRadius * Math.cos(halfAngle * 0.5);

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
  cornerRadiusMm?: number;
  customShapePreset?: CustomShapePreset;
  spacerBarWidthMm?: number;
  edgeInsetMm?: number;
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
 * Build the subtle translucent gas cavity prism inside the perimeter spacer frame.
 */
export function buildGasCavityGeometry(options: {
  widthMm: number;
  heightMm: number;
  spacerThicknessMm: number;
  shape?: GlassShape;
  cornerRadiusMm?: number;
  customShapePreset?: CustomShapePreset;
  spacerBarWidthMm?: number;
  edgeInsetMm?: number;
}): THREE.BufferGeometry {
  const widthM = Math.max(0.05, options.widthMm * MM_TO_M);
  const heightM = Math.max(0.05, options.heightMm * MM_TO_M);
  const depthM = Math.max(0.002, (options.spacerThicknessMm - 0.4) * MM_TO_M);
  const totalInsetM = Math.min(
    Math.min(widthM, heightM) * 0.2,
    ((options.edgeInsetMm ?? 6) + (options.spacerBarWidthMm ?? 12)) * MM_TO_M
  );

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
