import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { GlassEngineeringParams } from '../types';
import {
  buildDefaultLayersForConfig,
  buildGasCavityGeometry,
  buildGlassPaneGeometry,
  buildSpacerFrameGeometry,
  computeLayerStackLayout,
} from './glassGeometry';
import {
  getGasCavitySpec,
  getGlassMaterialSpec,
  getInterlayerMaterialSpec,
  getSpacerMaterialSpec,
} from './glassOptics';

/**
 * Assemble a complete, exportable Three.js Group for any parametric glass configuration.
 * All geometries and materials created here can be serialized directly to a valid GLB 2.0 binary.
 */
export function buildExportableGlassGroup(params: GlassEngineeringParams): THREE.Group {
  const group = new THREE.Group();
  group.name = `GlassAssembly_${params.glassType}_${params.widthMm}x${params.heightMm}`;

  const layers = buildDefaultLayersForConfig(params);
  const layout = computeLayerStackLayout(layers, 'assembled', 0);
  const isCurved =
    (params.glassType || '').toUpperCase() === 'CURVED' ||
    (typeof params.arcAngleDeg === 'number' && params.arcAngleDeg >= 10);

  for (const item of layout.layers) {
    const { layer, zCenterM } = item;

    if (layer.layerType === 'AIR_GAP' || layer.layerType === 'SPACER') {
      const spacerSpec = getSpacerMaterialSpec(layer.spacerMaterial || params.spacerMaterial);
      const spacerGeom = buildSpacerFrameGeometry({
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        spacerThicknessMm: layer.thicknessMm,
        shape: params.shape,
        glassType: params.glassType,
        cornerRadiusMm: params.cornerRadiusMm,
        customShapePreset: params.customShapePreset,
        bendRadiusMm: params.bendRadiusMm,
        arcAngleDeg: params.arcAngleDeg,
        radialOffsetM: isCurved ? zCenterM : 0,
      });
      const spacerMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(spacerSpec.color),
        metalness: spacerSpec.metalness,
        roughness: spacerSpec.roughness,
      });
      const spacerMesh = new THREE.Mesh(spacerGeom, spacerMat);
      spacerMesh.name = `Spacer_L${layer.layerSequence}`;
      spacerMesh.position.z = isCurved ? 0 : zCenterM;
      group.add(spacerMesh);

      const gasSpec = getGasCavitySpec(layer.gasFill || params.gasFill);
      const gasGeom = buildGasCavityGeometry({
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        spacerThicknessMm: layer.thicknessMm,
        shape: params.shape,
        glassType: params.glassType,
        cornerRadiusMm: params.cornerRadiusMm,
        customShapePreset: params.customShapePreset,
        bendRadiusMm: params.bendRadiusMm,
        arcAngleDeg: params.arcAngleDeg,
        radialOffsetM: isCurved ? zCenterM : 0,
      });
      const gasMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(gasSpec.color),
        transparent: true,
        opacity: gasSpec.opacity,
        roughness: 0.1,
        metalness: 0.0,
      });
      const gasMesh = new THREE.Mesh(gasGeom, gasMat);
      gasMesh.name = `Cavity_L${layer.layerSequence}`;
      gasMesh.position.z = isCurved ? 0 : zCenterM;
      group.add(gasMesh);
    } else if (layer.layerType === 'INTERLAYER') {
      const ilSpec = getInterlayerMaterialSpec(layer.interlayerType || params.interlayerType);
      const geom = buildGlassPaneGeometry({
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        thicknessMm: layer.thicknessMm,
        shape: params.shape,
        glassType: params.glassType,
        cornerRadiusMm: params.cornerRadiusMm,
        bendRadiusMm: params.bendRadiusMm,
        arcAngleDeg: params.arcAngleDeg,
        radialOffsetM: isCurved ? zCenterM : 0,
        customShapePreset: params.customShapePreset,
        drillHoles: params.drillHoles,
        isInterlayer: true,
      });
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(layer.colorHex || ilSpec.color),
        transparent: true,
        opacity: ilSpec.opacity,
        roughness: ilSpec.roughness,
        metalness: 0.0,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `Interlayer_L${layer.layerSequence}`;
      mesh.position.z = isCurved ? 0 : zCenterM;
      group.add(mesh);
    } else {
      const optical = getGlassMaterialSpec(
        layer.glassType || params.glassType,
        layer.colorHex || params.colorHex,
        layer.transparency ?? params.transparency,
        params.surfaceTreatment
      );
      const geom = buildGlassPaneGeometry({
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        thicknessMm: layer.thicknessMm,
        shape: params.shape,
        glassType: params.glassType,
        cornerRadiusMm: params.cornerRadiusMm,
        edgeType: params.edgeType,
        bendRadiusMm: params.bendRadiusMm,
        arcAngleDeg: params.arcAngleDeg,
        radialOffsetM: isCurved ? zCenterM : 0,
        customShapePreset: params.customShapePreset,
        drillHoles: params.drillHoles,
      });
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(optical.color),
        transparent: true,
        opacity: optical.opacity,
        roughness: optical.roughness,
        metalness: optical.metalness,
        ior: optical.ior,
        reflectivity: optical.reflectivity,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `GlassPane_L${layer.layerSequence}`;
      mesh.position.z = isCurved ? 0 : zCenterM;
      group.add(mesh);
    }
  }

  return group;
}

/**
 * Export any configured glass assembly as a real binary GLB 2.0 Blob (starts with magic "glTF").
 */
export async function exportGlassParamsToGlbBlob(params: GlassEngineeringParams): Promise<Blob> {
  const group = buildExportableGlassGroup(params);
  try {
    const exporter = new GLTFExporter();
    const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        group,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            const json = JSON.stringify(result);
            resolve(new TextEncoder().encode(json).buffer);
          }
        },
        (error) => reject(error),
        { binary: true }
      );
    });
    return new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  } finally {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}

/**
 * Trigger a browser file download from a Blob without using window.open.
 */
export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
