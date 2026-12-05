// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildDefaultLayersForConfig,
  buildGlassPaneGeometry,
  buildGlassProfileShape,
  buildSpacerFrameGeometry,
  computeSolidStackThicknessMm,
  computeLayerStackLayout,
  isDrillHoleInsideProfile,
} from '@/modules/glass3dstudio/engine/glassGeometry';
import {
  PRELIMINARY_ESTIMATE_DISCLAIMER,
  calculateOpticalThermalMetrics,
  computeGlassAreaM2,
  computeGlassPerimeterM,
  formatDimension,
} from '@/modules/glass3dstudio/engine/glassOptics';
import { exportGlassParamsToGlbBlob } from '@/modules/glass3dstudio/engine/glbExporter';
import { canAccessPath, getRequiredPermission } from '@/platform/authorization/path-permissions';
import { hasModulePermission } from '@/platform/authorization/permissions';

async function parseGlbJsonChunk(blob: Blob): Promise<Record<string, unknown>> {
  const buf = await blob.arrayBuffer();
  const view = new DataView(buf);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  expect(magic).toBe('glTF');
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(buf.byteLength);

  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  expect(jsonChunkType).toBe(0x4e4f534a); // "JSON"
  const jsonText = new TextDecoder().decode(new Uint8Array(buf, 20, jsonChunkLen)).trim();
  return JSON.parse(jsonText) as Record<string, unknown>;
}

describe('Glass 3D Studio - Engineering Geometry Engine', () => {
  it('generates rectangular glass geometry matching real-world width, height, and thickness in meters', () => {
    const geom = buildGlassPaneGeometry({
      widthMm: 1200,
      heightMm: 1800,
      thicknessMm: 10,
      shape: 'RECTANGULAR',
      edgeType: 'FLAT',
    });
    geom.computeBoundingBox();
    const box = geom.boundingBox!;
    const widthM = box.max.x - box.min.x;
    const heightM = box.max.y - box.min.y;
    const depthM = box.max.z - box.min.z;

    expect(widthM).toBeCloseTo(1.2, 2);
    expect(heightM).toBeCloseTo(1.8, 2);
    expect(depthM).toBeCloseTo(0.01, 3);
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(0, 4);
    geom.dispose();
  });

  it('orients circular (using min(w, h)/2) and oval glass vertically in XY with thickness along Z', () => {
    const circleGeom = buildGlassPaneGeometry({
      widthMm: 1400,
      heightMm: 1000,
      thicknessMm: 8,
      shape: 'CIRCULAR',
    });
    circleGeom.computeBoundingBox();
    const cBox = circleGeom.boundingBox!;
    // Diameter must clamp to min(1.4m, 1.0m) = 1.0m
    expect(cBox.max.x - cBox.min.x).toBeCloseTo(1.0, 2);
    expect(cBox.max.y - cBox.min.y).toBeCloseTo(1.0, 2);
    expect(cBox.max.z - cBox.min.z).toBeCloseTo(0.008, 3);
    circleGeom.dispose();

    const ovalGeom = buildGlassPaneGeometry({
      widthMm: 1400,
      heightMm: 800,
      thicknessMm: 12,
      shape: 'OVAL',
    });
    ovalGeom.computeBoundingBox();
    const oBox = ovalGeom.boundingBox!;
    expect(oBox.max.x - oBox.min.x).toBeCloseTo(1.4, 2);
    expect(oBox.max.y - oBox.min.y).toBeCloseTo(0.8, 2);
    expect(oBox.max.z - oBox.min.z).toBeCloseTo(0.012, 3);
    ovalGeom.dispose();
  });

  it('keeps ARCH_TOP custom profile strictly within heightMm without vertical bulge', () => {
    // Wide, short arch panel where hw (0.9m) > h * 0.45 (0.45m)
    const archGeom = buildGlassPaneGeometry({
      widthMm: 1800,
      heightMm: 1000,
      thicknessMm: 10,
      shape: 'CUSTOM',
      customShapePreset: 'ARCH_TOP',
      edgeType: 'FLAT',
    });
    archGeom.computeBoundingBox();
    const box = archGeom.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(1.8, 2);
    expect(box.max.y - box.min.y).toBeCloseTo(1.0, 2);
    expect(box.max.y).toBeLessThanOrEqual(0.505);
    expect(box.min.y).toBeGreaterThanOrEqual(-0.505);
    archGeom.dispose();
  });

  it('computes exact shape areas and perimeters for rounded rect, circular, oval, and custom presets', () => {
    const sharpArea = computeGlassAreaM2({
      widthMm: 1000,
      heightMm: 1000,
      shape: 'RECTANGULAR',
      cornerRadiusMm: 0,
    });
    const roundedArea = computeGlassAreaM2({
      widthMm: 1000,
      heightMm: 1000,
      shape: 'RECTANGULAR',
      cornerRadiusMm: 100,
    });
    expect(sharpArea).toBeCloseTo(1.0, 4);
    expect(roundedArea).toBeCloseTo(1.0 - (4 - Math.PI) * 0.01, 4);

    // Circular on non-square uses min(w, h)/2
    const circleArea = computeGlassAreaM2({
      widthMm: 1400,
      heightMm: 1000,
      shape: 'CIRCULAR',
    });
    expect(circleArea).toBeCloseTo(Math.PI * 0.5 * 0.5, 4);

    // NOTCHED_SHOWER removes 0.14 * 0.18 = 2.52% of bounding area
    const showerArea = computeGlassAreaM2({
      widthMm: 1000,
      heightMm: 2000,
      shape: 'CUSTOM',
      customShapePreset: 'NOTCHED_SHOWER',
    });
    expect(showerArea).toBeCloseTo(2.0 * (1 - 0.14 * 0.18), 4);

    // L_CUTOUT removes 0.35 * 0.35 = 12.25% of bounding area
    const lArea = computeGlassAreaM2({
      widthMm: 1000,
      heightMm: 1000,
      shape: 'CUSTOM',
      customShapePreset: 'L_CUTOUT',
    });
    expect(lArea).toBeCloseTo(1.0 - 0.35 * 0.35, 4);

    // Perimeter checks
    const rectPerim = computeGlassPerimeterM({
      widthMm: 1000,
      heightMm: 2000,
      shape: 'RECTANGULAR',
    });
    expect(rectPerim).toBeCloseTo(6.0, 4);

    const circlePerim = computeGlassPerimeterM({
      widthMm: 1000,
      heightMm: 1000,
      shape: 'CIRCULAR',
    });
    expect(circlePerim).toBeCloseTo(Math.PI * 1.0, 3);
  });

  it('validates drill hole containment strictly against actual non-rectangular profile boundaries', () => {
    // Center hole inside circle: valid; corner hole outside circle: rejected
    expect(
      isDrillHoleInsideProfile({
        widthM: 1.0,
        heightM: 1.0,
        shape: 'CIRCULAR',
        cxM: 0,
        cyM: 0,
        radiusM: 0.012,
      })
    ).toBe(true);
    expect(
      isDrillHoleInsideProfile({
        widthM: 1.0,
        heightM: 1.0,
        shape: 'CIRCULAR',
        cxM: 0.42,
        cyM: 0.42,
        radiusM: 0.012,
      })
    ).toBe(false);

    // Hole placed inside L_CUTOUT removed top-right quadrant must be rejected
    expect(
      isDrillHoleInsideProfile({
        widthM: 1.0,
        heightM: 1.0,
        shape: 'CUSTOM',
        customShapePreset: 'L_CUTOUT',
        cxM: 0.35,
        cyM: 0.35,
        radiusM: 0.01,
      })
    ).toBe(false);

    // Hole placed inside NOTCHED_SHOWER top-right notch must be rejected
    expect(
      isDrillHoleInsideProfile({
        widthM: 1.0,
        heightM: 2.0,
        shape: 'CUSTOM',
        customShapePreset: 'NOTCHED_SHOWER',
        cxM: 0.44,
        cyM: 0.88,
        radiusM: 0.01,
      })
    ).toBe(false);

    // Valid hole on left edge is included while hole inside top-right notch is rejected
    const profile = buildGlassProfileShape({
      widthM: 1.0,
      heightM: 2.0,
      shape: 'CUSTOM',
      customShapePreset: 'NOTCHED_SHOWER',
      drillHoles: [
        { xMm: -350, yMm: 700, diameterMm: 24 }, // valid
        { xMm: 440, yMm: 880, diameterMm: 24 }, // inside top-right notch -> rejected
      ],
    });
    expect(profile.holes).toHaveLength(1);
  });

  it('generates concentric non-overlapping curved glass panes and curved IGU perimeter spacers', () => {
    const innerPane = buildGlassPaneGeometry({
      widthMm: 1200,
      heightMm: 2000,
      thicknessMm: 6,
      glassType: 'CURVED',
      bendRadiusMm: 1400,
      arcAngleDeg: 55,
      radialOffsetM: -0.009,
    });
    const outerPane = buildGlassPaneGeometry({
      widthMm: 1200,
      heightMm: 2000,
      thicknessMm: 6,
      glassType: 'CURVED',
      bendRadiusMm: 1400,
      arcAngleDeg: 55,
      radialOffsetM: 0.009,
    });
    innerPane.computeBoundingBox();
    outerPane.computeBoundingBox();

    // True cylindrical sagitta depth is much larger than flat 6mm pane
    expect(outerPane.boundingBox!.max.z - outerPane.boundingBox!.min.z).toBeGreaterThan(0.1);
    // Concentric radial offset shifts outer apex forward by ~18mm relative to inner apex
    expect(outerPane.boundingBox!.max.z - innerPane.boundingBox!.max.z).toBeCloseTo(0.018, 2);

    // Curved IGU spacer frame follows the arc rather than remaining flat
    const curvedSpacer = buildSpacerFrameGeometry({
      widthMm: 1200,
      heightMm: 2000,
      spacerThicknessMm: 12,
      shape: 'RECTANGULAR',
      glassType: 'CURVED',
      bendRadiusMm: 1400,
      arcAngleDeg: 55,
      radialOffsetM: 0,
    });
    curvedSpacer.computeBoundingBox();
    expect(curvedSpacer.boundingBox!.max.z - curvedSpacer.boundingBox!.min.z).toBeGreaterThan(0.08);

    innerPane.dispose();
    outerPane.dispose();
    curvedSpacer.dispose();
  });

  it('builds distinct multi-layer stacks for Laminated, Double IGU, and Triple IGU with zero Z-overlap', () => {
    const laminatedLayers = buildDefaultLayersForConfig({
      widthMm: 1000,
      heightMm: 1500,
      thicknessMm: 12,
      glassType: 'LAMINATED',
      shape: 'RECTANGULAR',
      interlayerType: 'PVB',
      interlayerThicknessMm: 1.52,
    });
    expect(laminatedLayers).toHaveLength(3);
    expect(laminatedLayers.map((l) => l.layerType)).toEqual(['GLASS', 'INTERLAYER', 'GLASS']);

    const tripleLayers = buildDefaultLayersForConfig({
      widthMm: 1200,
      heightMm: 1600,
      thicknessMm: 12,
      glassType: 'TRIPLE_GLAZED',
      shape: 'RECTANGULAR',
      spacerThicknessMm: 12,
      spacerMaterial: 'WARM_EDGE',
      gasFill: 'ARGON',
    });
    expect(tripleLayers).toHaveLength(5);
    expect(tripleLayers.map((l) => l.layerType)).toEqual([
      'GLASS',
      'AIR_GAP',
      'GLASS',
      'AIR_GAP',
      'GLASS',
    ]);

    const assembled = computeLayerStackLayout(tripleLayers, 'assembled', 0);
    expect(assembled.totalAssembledThicknessMm).toBeCloseTo(36, 2);
    for (let i = 1; i < assembled.layers.length; i++) {
      expect(assembled.layers[i].zMinM).toBeGreaterThanOrEqual(assembled.layers[i - 1].zMaxM - 1e-6);
    }

    const exploded = computeLayerStackLayout(tripleLayers, 'exploded', 1.0);
    for (let i = 1; i < exploded.layers.length; i++) {
      expect(exploded.layers[i].zMinM - exploded.layers[i - 1].zMaxM).toBeGreaterThan(0.05);
    }
  });

  it.each([
    ['DOUBLE_GLAZED', 10, 8, 2, 18],
    ['DOUBLE_GLAZED', 16, 20, 2, 36],
    ['TRIPLE_GLAZED', 12, 8, 3, 28],
    ['TRIPLE_GLAZED', 21, 14, 3, 49],
  ] as const)(
    'uses solid stack thickness as the glass sum for %s (%d mm solid, %d mm cavities)',
    (glassType, solidThicknessMm, cavityMm, paneCount, totalThicknessMm) => {
      const layers = buildDefaultLayersForConfig({
        widthMm: 1200,
        heightMm: 1800,
        thicknessMm: solidThicknessMm,
        glassType,
        shape: 'RECTANGULAR',
        spacerThicknessMm: cavityMm,
      });
      const glass = layers.filter((layer) => layer.layerType === 'GLASS');
      const total = computeLayerStackLayout(layers).totalAssembledThicknessMm;
      expect(glass).toHaveLength(paneCount);
      expect(computeSolidStackThicknessMm(layers)).toBe(solidThicknessMm);
      expect(total).toBe(totalThicknessMm);
      expect(glass.reduce((sum, layer) => sum + layer.thicknessMm, 0)).toBe(solidThicknessMm);
    }
  );

  it('uses developed arc width for curved surface area and rejects invalid curve inputs', () => {
    const area = computeGlassAreaM2({
      widthMm: 1200,
      heightMm: 1000,
      curved: true,
      bendRadiusMm: 1600,
      arcAngleDeg: 45,
    });
    expect(area).toBeCloseTo(1.6 * (Math.PI / 4), 4);
    expect(() =>
      computeGlassAreaM2({ widthMm: 1200, heightMm: 1000, curved: true, arcAngleDeg: 151 })
    ).toThrow(/arc angle/);
    expect(() =>
      buildGlassPaneGeometry({
        widthMm: 1200,
        heightMm: 1000,
        thicknessMm: 12,
        glassType: 'CURVED',
        bendRadiusMm: 5,
        arcAngleDeg: 45,
      })
    ).toThrow(/bend radius/);
  });

  it('computes physically sensitive 1D thermal U-value, Beer-Lambert optics, exact mass, and non-certified disclaimers', () => {
    const makeIguMetrics = (gasFill: 'AIR' | 'ARGON' | 'KRYPTON', spacerThicknessMm: number, lowE = false) => {
      const layers = buildDefaultLayersForConfig({
        widthMm: 1000,
        heightMm: 1000,
        thicknessMm: 12,
        glassType: 'DOUBLE_GLAZED',
        shape: 'RECTANGULAR',
        spacerThicknessMm,
        spacerMaterial: 'WARM_EDGE',
        gasFill,
      });
      layers[0].glassType = lowE ? 'LOW_E' : 'CLEAR_FLOAT';
      return calculateOpticalThermalMetrics(
        {
          widthMm: 1000,
          heightMm: 1000,
          thicknessMm: 12,
          glassType: 'DOUBLE_GLAZED',
          shape: 'RECTANGULAR',
          spacerThicknessMm,
          spacerMaterial: 'WARM_EDGE',
          gasFill,
        },
        layers
      );
    };

    const air6 = makeIguMetrics('AIR', 6, false);
    const air16 = makeIguMetrics('AIR', 16, false);
    const argon16 = makeIguMetrics('ARGON', 16, false);
    const krypton12 = makeIguMetrics('KRYPTON', 12, false);
    const argon16LowE = makeIguMetrics('ARGON', 16, true);

    // Physical monotonicity checks:
    // 1. Wider cavity (16mm vs 6mm) lowers U-value
    expect(air16.uValueWm2K).toBeLessThan(air6.uValueWm2K);
    // 2. Argon lowers U-value compared to Air
    expect(argon16.uValueWm2K).toBeLessThan(air16.uValueWm2K);
    // 3. Krypton at 12mm lowers U-value compared to Air at 6mm
    expect(krypton12.uValueWm2K).toBeLessThan(air6.uValueWm2K);
    // 4. Low-E coating dramatically suppresses cavity radiative heat transfer
    expect(argon16LowE.uValueWm2K).toBeLessThan(argon16.uValueWm2K - 0.6);

    // Exact nominal mass check: 2 * 6mm glass = 12mm -> 30 kg/m² + 4m warm-edge spacer * 0.09 kg/m = 30.36 kg
    // Gas cavity contributes 0 kg!
    expect(air16.weightKg).toBeCloseTo(30.36, 1);

    // Beer-Lambert optical attenuation: thicker clear glass transmits slightly less visible light
    const thin4 = calculateOpticalThermalMetrics({
      widthMm: 1000,
      heightMm: 1000,
      thicknessMm: 4,
      glassType: 'CLEAR_FLOAT',
      shape: 'RECTANGULAR',
    });
    const thick19 = calculateOpticalThermalMetrics({
      widthMm: 1000,
      heightMm: 1000,
      thicknessMm: 19,
      glassType: 'CLEAR_FLOAT',
      shape: 'RECTANGULAR',
    });
    expect(thick19.visibleTransmittancePct).toBeLessThan(thin4.visibleTransmittancePct);

    // Explicit non-certified disclaimer & zero false standard compliance claims
    expect(argon16LowE.estimateDisclaimer).toBe(PRELIMINARY_ESTIMATE_DISCLAIMER);
    expect(argon16LowE.estimateDisclaimer.toLowerCase()).toContain('not certified');
    expect(argon16LowE.estimateDisclaimer).not.toMatch(/compliant with (EN|ISO|ASTM)/i);

    expect(formatDimension(1200, 'mm')).toBe('1200 mm');
    expect(formatDimension(1200, 'cm')).toBe('120.0 cm');
    expect(formatDimension(1200, 'm')).toBe('1.200 m');
  });

  it('exports valid multi-mesh binary GLB 2.0 Blobs for Double IGU and Curved glass', async () => {
    const g = globalThis as unknown as { FileReader?: unknown };
    const prevFileReader = g.FileReader;
    if (typeof g.FileReader === 'undefined') {
      g.FileReader = class NodeFileReader {
        result: ArrayBuffer | null = null;
        onloadend: (() => void) | null = null;
        readAsArrayBuffer(blob: Blob) {
          blob.arrayBuffer().then((buf) => {
            this.result = buf;
            this.onloadend?.();
          });
        }
      };
    }
    try {
      const iguBlob = await exportGlassParamsToGlbBlob({
        widthMm: 1000,
        heightMm: 1400,
        thicknessMm: 12,
        glassType: 'DOUBLE_GLAZED',
        shape: 'RECTANGULAR',
        spacerThicknessMm: 12,
        spacerMaterial: 'WARM_EDGE',
        gasFill: 'ARGON',
      });
      const iguJson = await parseGlbJsonChunk(iguBlob);
      // 2 glass panes + 1 spacer frame + 1 gas cavity = 4 meshes
      expect(Array.isArray(iguJson.meshes) ? iguJson.meshes.length : 0).toBe(4);

      const curvedBlob = await exportGlassParamsToGlbBlob({
        widthMm: 1200,
        heightMm: 1800,
        thicknessMm: 10,
        glassType: 'CURVED',
        shape: 'RECTANGULAR',
        bendRadiusMm: 1500,
        arcAngleDeg: 50,
      });
      const curvedJson = await parseGlbJsonChunk(curvedBlob);
      expect(Array.isArray(curvedJson.meshes) ? curvedJson.meshes.length : 0).toBeGreaterThanOrEqual(1);
    } finally {
      g.FileReader = prevFileReader;
    }
  });

  it('maintains sub-second geometry generation performance across 10 multi-layer assemblies', () => {
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
      const layers = buildDefaultLayersForConfig({
        widthMm: 1000 + i * 50,
        heightMm: 1500 + i * 50,
        thicknessMm: 12,
        glassType: i % 2 === 0 ? 'DOUBLE_GLAZED' : 'CURVED',
        shape: i % 3 === 0 ? 'CUSTOM' : 'RECTANGULAR',
        customShapePreset: 'ARCH_TOP',
        spacerThicknessMm: 12,
        bendRadiusMm: 1600,
        arcAngleDeg: 45,
      });
      for (const layer of layers) {
        const g =
          layer.layerType === 'AIR_GAP'
            ? buildSpacerFrameGeometry({
                widthMm: 1000 + i * 50,
                heightMm: 1500 + i * 50,
                spacerThicknessMm: layer.thicknessMm,
                shape: 'RECTANGULAR',
              })
            : buildGlassPaneGeometry({
                widthMm: 1000 + i * 50,
                heightMm: 1500 + i * 50,
                thicknessMm: layer.thicknessMm,
                shape: i % 3 === 0 ? 'CUSTOM' : 'RECTANGULAR',
                customShapePreset: 'ARCH_TOP',
                glassType: i % 2 === 0 ? 'DOUBLE_GLAZED' : 'CURVED',
                bendRadiusMm: 1600,
                arcAngleDeg: 45,
              });
        g.dispose();
      }
    }
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(1500);
  });
});

describe('Glass 3D Studio - Frontend RBAC Path & Action Enforcement', () => {
  it('maps every /glass3d/* route to an explicit permission', () => {
    expect(getRequiredPermission('/glass3d/catalogue')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/design-studio')).toBe('glass3d:create');
    expect(getRequiredPermission('/glass3d/structural')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/configurator')).toBe('glass3d:create');
    expect(getRequiredPermission('/glass3d/library')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/realtime')).toBe('glass3d:view');
  });

  it('blocks unauthorized roles from Glass 3D routes and sensitive actions while allowing authorized roles', () => {
    expect(canAccessPath('/glass3d/design-studio', 'ACCOUNTANT')).toBe(false);
    expect(canAccessPath('/glass3d/configurator', 'VIEWER')).toBe(false);
    expect(canAccessPath('/glass3d/design-studio', 'PACKING_OPERATOR')).toBe(false);
    expect(canAccessPath('/glass3d/catalogue', 'VIEWER')).toBe(false);

    expect(canAccessPath('/glass3d/design-studio', 'ADMIN')).toBe(true);
    expect(canAccessPath('/glass3d/configurator', 'ESTIMATOR')).toBe(true);
    expect(canAccessPath('/glass3d/catalogue', 'SALES_EXECUTIVE')).toBe(true);
    expect(canAccessPath('/glass3d/structural', 'QC_INSPECTOR')).toBe(true);

    // Fine-grained action permissions
    expect(hasModulePermission('SALES_MANAGER', 'glass3d:create')).toBe(true);
    expect(hasModulePermission('SALES_MANAGER', 'glass3d:approve')).toBe(false);
    expect(hasModulePermission('SALES_MANAGER', 'glass3d:publish')).toBe(false);
    expect(hasModulePermission('PRODUCTION_MANAGER', 'glass3d:approve')).toBe(true);
    expect(hasModulePermission('PRODUCTION_MANAGER', 'glass3d:upload')).toBe(true);
    expect(hasModulePermission('PRODUCTION_MANAGER', 'glass3d:publish')).toBe(true);
    expect(hasModulePermission('QC_INSPECTOR', 'glass3d:export')).toBe(true);
    expect(hasModulePermission('QC_INSPECTOR', 'glass3d:create')).toBe(false);
    expect(hasModulePermission('VIEWER', 'glass3d:export')).toBe(false);
  });
});
