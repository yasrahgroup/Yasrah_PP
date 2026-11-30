// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildDefaultLayersForConfig,
  buildGlassPaneGeometry,
  buildGlassProfileShape,
  buildSpacerFrameGeometry,
  computeLayerStackLayout,
} from '@/modules/glass3dstudio/engine/glassGeometry';
import {
  calculateOpticalThermalMetrics,
  computeGlassAreaM2,
  formatDimension,
} from '@/modules/glass3dstudio/engine/glassOptics';
import { exportGlassParamsToGlbBlob } from '@/modules/glass3dstudio/engine/glbExporter';
import { canAccessPath, getRequiredPermission } from '@/platform/authorization/path-permissions';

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
    // Centered on Z = 0
    expect((box.max.z + box.min.z) / 2).toBeCloseTo(0, 4);
    geom.dispose();
  });

  it('orients circular and oval glass vertically in the XY plane with thickness along Z', () => {
    const circleGeom = buildGlassPaneGeometry({
      widthMm: 1000,
      heightMm: 1000,
      thicknessMm: 8,
      shape: 'CIRCULAR',
    });
    circleGeom.computeBoundingBox();
    const cBox = circleGeom.boundingBox!;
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

  it('applies cornerRadiusMm to rectangular profiles and reduces surface area accurately', () => {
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
    expect(roundedArea).toBeLessThan(sharpArea);
    expect(roundedArea).toBeCloseTo(1.0 - (4 - Math.PI) * 0.01, 3);

    const sharpShape = buildGlassProfileShape({
      widthM: 1,
      heightM: 1,
      shape: 'RECTANGULAR',
      cornerRadiusM: 0,
    });
    const roundedShape = buildGlassProfileShape({
      widthM: 1,
      heightM: 1,
      shape: 'RECTANGULAR',
      cornerRadiusM: 0.1,
    });
    expect(roundedShape.curves.length).toBeGreaterThan(sharpShape.curves.length);
  });

  it('generates true non-planar cylindrical-arc curved glass geometry', () => {
    const curvedGeom = buildGlassPaneGeometry({
      widthMm: 1200,
      heightMm: 2000,
      thicknessMm: 10,
      glassType: 'CURVED',
      bendRadiusMm: 1400,
      arcAngleDeg: 55,
    });
    curvedGeom.computeBoundingBox();
    const box = curvedGeom.boundingBox!;
    const depthM = box.max.z - box.min.z;

    // A 55-degree curved arc over 1.2m width has substantial sagitta depth (> 0.12m), far greater than flat 0.01m thickness
    expect(depthM).toBeGreaterThan(0.1);
    expect(box.max.y - box.min.y).toBeCloseTo(2.0, 2);
    curvedGeom.dispose();
  });

  it('supports custom architectural profiles and drilled hardware holes', () => {
    const profile = buildGlassProfileShape({
      widthM: 1.0,
      heightM: 2.0,
      shape: 'CUSTOM',
      customShapePreset: 'NOTCHED_SHOWER',
      drillHoles: [
        { xMm: -350, yMm: 700, diameterMm: 24 },
        { xMm: -350, yMm: -700, diameterMm: 24 },
      ],
    });
    expect(profile.holes).toHaveLength(2);
    expect(profile.curves.length).toBeGreaterThanOrEqual(6);
  });

  it('builds distinct multi-layer stacks for Laminated, Double Glazed IGU, and Triple Glazed IGU with zero Z-overlap', () => {
    const laminatedLayers = buildDefaultLayersForConfig({
      widthMm: 1000,
      heightMm: 1500,
      thicknessMm: 13.52,
      glassType: 'LAMINATED',
      shape: 'RECTANGULAR',
      interlayerType: 'PVB',
      interlayerThicknessMm: 1.52,
    });
    expect(laminatedLayers).toHaveLength(3);
    expect(laminatedLayers.map((l) => l.layerType)).toEqual(['GLASS', 'INTERLAYER', 'GLASS']);

    const iguLayers = buildDefaultLayersForConfig({
      widthMm: 1200,
      heightMm: 1600,
      thicknessMm: 12,
      glassType: 'DOUBLE_GLAZED',
      shape: 'RECTANGULAR',
      spacerThicknessMm: 12,
      spacerMaterial: 'WARM_EDGE',
      gasFill: 'ARGON',
    });
    expect(iguLayers).toHaveLength(3);
    expect(iguLayers.map((l) => l.layerType)).toEqual(['GLASS', 'AIR_GAP', 'GLASS']);

    // Verify assembled Z-axis layout has ZERO overlap between consecutive layers
    const assembled = computeLayerStackLayout(iguLayers, 'assembled', 0);
    for (let i = 1; i < assembled.layers.length; i++) {
      const prev = assembled.layers[i - 1];
      const curr = assembled.layers[i];
      expect(curr.zMinM).toBeGreaterThanOrEqual(prev.zMaxM - 1e-6);
    }

    // Verify exploded Z-axis layout strictly separates every layer along Z
    const exploded = computeLayerStackLayout(iguLayers, 'exploded', 1.0);
    for (let i = 1; i < exploded.layers.length; i++) {
      const prev = exploded.layers[i - 1];
      const curr = exploded.layers[i];
      expect(curr.zMinM - prev.zMaxM).toBeGreaterThan(0.05);
    }

    // Verify hollow spacer frame geometry has cavity depth matching spacerThicknessMm
    const spacerGeom = buildSpacerFrameGeometry({
      widthMm: 1200,
      heightMm: 1600,
      spacerThicknessMm: 12,
      shape: 'RECTANGULAR',
    });
    spacerGeom.computeBoundingBox();
    expect(spacerGeom.boundingBox!.max.z - spacerGeom.boundingBox!.min.z).toBeCloseTo(0.012, 4);
    spacerGeom.dispose();
  });

  it('computes physically consistent thermal U-value, mass, and engineering unit formatting', () => {
    const singleLayers = buildDefaultLayersForConfig({
      widthMm: 1000,
      heightMm: 1000,
      thicknessMm: 6,
      glassType: 'CLEAR_FLOAT',
      shape: 'RECTANGULAR',
    });
    const singleMetrics = calculateOpticalThermalMetrics(
      {
        widthMm: 1000,
        heightMm: 1000,
        thicknessMm: 6,
        glassType: 'CLEAR_FLOAT',
        shape: 'RECTANGULAR',
      },
      singleLayers
    );

    const doubleLayers = buildDefaultLayersForConfig({
      widthMm: 1000,
      heightMm: 1000,
      thicknessMm: 12,
      glassType: 'DOUBLE_GLAZED',
      shape: 'RECTANGULAR',
      spacerThicknessMm: 12,
      gasFill: 'ARGON',
    });
    const doubleMetrics = calculateOpticalThermalMetrics(
      {
        widthMm: 1000,
        heightMm: 1000,
        thicknessMm: 12,
        glassType: 'DOUBLE_GLAZED',
        shape: 'RECTANGULAR',
        spacerThicknessMm: 12,
        gasFill: 'ARGON',
      },
      doubleLayers
    );

    expect(doubleMetrics.uValueWm2K).toBeLessThan(singleMetrics.uValueWm2K);
    expect(singleMetrics.weightKg).toBeCloseTo(15, 1); // 1m² * 0.006m * 2500 kg/m³ = 15 kg
    expect(formatDimension(1200, 'mm')).toBe('1200 mm');
    expect(formatDimension(1200, 'cm')).toBe('120.0 cm');
    expect(formatDimension(1200, 'm')).toBe('1.200 m');
  });

  it('exports a valid binary GLB 2.0 Blob starting with the glTF magic header', async () => {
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
      const blob = await exportGlassParamsToGlbBlob({
        widthMm: 1000,
        heightMm: 1400,
        thicknessMm: 10,
        glassType: 'DOUBLE_GLAZED',
        shape: 'RECTANGULAR',
        spacerThicknessMm: 12,
      });
      expect(blob.size).toBeGreaterThan(64);
      const headerBytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
      const magic = String.fromCharCode(
        headerBytes[0],
        headerBytes[1],
        headerBytes[2],
        headerBytes[3]
      );
      const version = new DataView(headerBytes.buffer).getUint32(4, true);
      expect(magic).toBe('glTF');
      expect(version).toBe(2);
    } finally {
      g.FileReader = prevFileReader;
    }
  });
});

describe('Glass 3D Studio - Frontend RBAC Path Enforcement', () => {
  it('maps every /glass3d/* route to an explicit permission', () => {
    expect(getRequiredPermission('/glass3d/catalogue')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/design-studio')).toBe('glass3d:create');
    expect(getRequiredPermission('/glass3d/structural')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/configurator')).toBe('glass3d:create');
    expect(getRequiredPermission('/glass3d/library')).toBe('glass3d:view');
    expect(getRequiredPermission('/glass3d/realtime')).toBe('glass3d:view');
  });

  it('blocks unauthorized roles from Design Studio & Configurator while allowing authorized roles', () => {
    expect(canAccessPath('/glass3d/design-studio', 'ACCOUNTANT')).toBe(false);
    expect(canAccessPath('/glass3d/configurator', 'VIEWER')).toBe(false);
    expect(canAccessPath('/glass3d/design-studio', 'PACKING_OPERATOR')).toBe(false);

    expect(canAccessPath('/glass3d/design-studio', 'ADMIN')).toBe(true);
    expect(canAccessPath('/glass3d/configurator', 'ESTIMATOR')).toBe(true);
    expect(canAccessPath('/glass3d/catalogue', 'SALES_EXECUTIVE')).toBe(true);
  });
});
