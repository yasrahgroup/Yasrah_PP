import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  CameraPreset,
  CustomShapePreset,
  EdgeType,
  GasFillType,
  Glass3dLayer,
  GlassDrillHole,
  GlassEngineeringParams,
  GlassShape,
  GlassType,
  InterlayerType,
  MeasurementUnit,
  SpacerMaterial,
  SurfaceTreatment,
  ViewerMode,
} from '../types';
import {
  MM_TO_M,
  buildDefaultLayersForConfig,
  buildGasCavityGeometry,
  buildGlassPaneGeometry,
  buildSpacerFrameGeometry,
  computeLayerStackLayout,
} from '../engine/glassGeometry';
import {
  formatDimension,
  getGasCavitySpec,
  getGlassMaterialSpec,
  getInterlayerMaterialSpec,
  getSpacerMaterialSpec,
} from '../engine/glassOptics';
import { exportGlassParamsToGlbBlob } from '../engine/glbExporter';
import {
  CameraPresetController,
  ProceduralStudioEnvironment,
  detectSoftwareWebGL,
} from './StudioEnvironment';

export interface Glass3DViewerHandle {
  captureSnapshot: () => string | null;
  exportGlb: () => Promise<Blob>;
  setCameraPreset: (preset: CameraPreset) => void;
}

export interface Glass3DViewerProps {
  widthMm?: number;
  heightMm?: number;
  thicknessMm?: number;
  glassType?: GlassType | string;
  colorHex?: string;
  transparency?: number;
  shape?: GlassShape;
  cornerRadiusMm?: number;
  edgeType?: EdgeType | string;
  surfaceTreatment?: SurfaceTreatment | string;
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
  viewMode?: ViewerMode;
  explosionFactor?: number;
  showDimensions?: boolean;
  unit?: MeasurementUnit;
  autoRotate?: boolean;
  wireframe?: boolean;
  /** Optional URL or Blob URL of an uploaded .glb / .gltf asset to render via GLTFLoader */
  modelUrl?: string | null;
  /** Optional raw ArrayBuffer / Blob of an uploaded GLB asset */
  modelBlob?: Blob | null;
  className?: string;
  showCameraToolbar?: boolean;
  onModelLoaded?: (info: { meshCount: number; boundingSizeMm: [number, number, number] }) => void;
  onModelError?: (message: string) => void;
}

interface ParametricAssemblyProps {
  params: GlassEngineeringParams;
  viewMode: ViewerMode;
  explosionFactor: number;
  wireframe: boolean;
  isSoftwareGl: boolean;
}

const ParametricGlassAssembly: React.FC<ParametricAssemblyProps> = ({
  params,
  viewMode,
  explosionFactor,
  wireframe,
  isSoftwareGl,
}) => {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const layerRefs = useRef<Array<THREE.Group | null>>([]);

  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);

  const clipPlanes = useMemo(() => {
    if (viewMode !== 'cross-section') return [];
    // Slice cleanly at X = 0 so the right half exposes the true cross-sectional layer stack
    return [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)];
  }, [viewMode]);

  const resolvedLayers = useMemo(() => buildDefaultLayersForConfig(params), [params]);

  const layout = useMemo(
    () => computeLayerStackLayout(resolvedLayers, viewMode, explosionFactor),
    [resolvedLayers, viewMode, explosionFactor]
  );

  // Build geometries and materials memoized with strict disposal on change/unmount
  const layerRenderData = useMemo(() => {
    const isCurved = params.glassType === 'CURVED';

    return layout.layers.map((item) => {
      const { layer } = item;
      const radialOffsetM = isCurved ? item.zCenterM : 0;

      if (layer.layerType === 'AIR_GAP' || layer.layerType === 'SPACER') {
        const spacerSpec = getSpacerMaterialSpec(layer.spacerMaterial || params.spacerMaterial);
        const spacerGeom = buildSpacerFrameGeometry({
          widthMm: params.widthMm,
          heightMm: params.heightMm,
          spacerThicknessMm: layer.thicknessMm,
          shape: params.shape,
          glassType: params.glassType,
          cornerRadiusMm: params.cornerRadiusMm,
          bendRadiusMm: params.bendRadiusMm,
          arcAngleDeg: params.arcAngleDeg,
          radialOffsetM,
          customShapePreset: params.customShapePreset,
        });
        const spacerMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(spacerSpec.color),
          metalness: spacerSpec.metalness,
          roughness: spacerSpec.roughness,
          wireframe,
          clippingPlanes: clipPlanes,
          clipShadows: true,
          side: THREE.DoubleSide,
        });

        const gasSpec = getGasCavitySpec(layer.gasFill || params.gasFill);
        const gasGeom = buildGasCavityGeometry({
          widthMm: params.widthMm,
          heightMm: params.heightMm,
          spacerThicknessMm: layer.thicknessMm,
          shape: params.shape,
          glassType: params.glassType,
          cornerRadiusMm: params.cornerRadiusMm,
          bendRadiusMm: params.bendRadiusMm,
          arcAngleDeg: params.arcAngleDeg,
          radialOffsetM,
          customShapePreset: params.customShapePreset,
        });
        const gasMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(gasSpec.color),
          transparent: true,
          opacity: gasSpec.opacity,
          roughness: 0.15,
          metalness: 0,
          depthWrite: false,
          wireframe,
          clippingPlanes: clipPlanes,
          side: THREE.DoubleSide,
        });

        return {
          key: `${layer.layerSequence}-cavity`,
          kind: 'cavity' as const,
          zTarget: isCurved ? 0 : item.zCenterM,
          geometries: [spacerGeom, gasGeom],
          materials: [spacerMat, gasMat],
          label: layer.label || `${layer.layerType} (${layer.thicknessMm}mm)`,
        };
      }

      if (layer.layerType === 'INTERLAYER') {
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
          radialOffsetM,
          customShapePreset: params.customShapePreset,
          drillHoles: params.drillHoles,
          isInterlayer: true,
        });
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.colorHex || ilSpec.color),
          transparent: true,
          opacity: ilSpec.opacity,
          roughness: ilSpec.roughness,
          metalness: 0.02,
          wireframe,
          clippingPlanes: clipPlanes,
          side: THREE.DoubleSide,
        });

        return {
          key: `${layer.layerSequence}-interlayer`,
          kind: 'single' as const,
          zTarget: isCurved ? 0 : item.zCenterM,
          geometries: [geom],
          materials: [mat],
          label: layer.label || `${layer.interlayerType || 'Interlayer'} (${layer.thicknessMm}mm)`,
        };
      }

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
        radialOffsetM,
        customShapePreset: params.customShapePreset,
        drillHoles: params.drillHoles,
      });

      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(optical.color),
        attenuationColor: new THREE.Color(optical.attenuationColor),
        attenuationDistance: optical.attenuationDistance,
        transmission: isSoftwareGl ? 0 : optical.transmission * 0.72,
        transparent: true,
        opacity: isSoftwareGl ? Math.max(0.42, optical.opacity) : Math.max(0.32, optical.opacity),
        roughness: optical.roughness,
        metalness: optical.metalness,
        ior: optical.ior,
        reflectivity: optical.reflectivity,
        clearcoat: optical.clearcoat,
        clearcoatRoughness: optical.clearcoatRoughness,
        thickness: Math.max(0.005, layer.thicknessMm * MM_TO_M),
        envMapIntensity: 1.15,
        wireframe,
        clippingPlanes: clipPlanes,
        clipShadows: true,
        side: THREE.DoubleSide,
      });

      const edgeGeom = new THREE.EdgesGeometry(geom, 24);
      const edgeMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(optical.edgeTint),
        transparent: true,
        opacity: 0.65,
        clippingPlanes: clipPlanes,
      });

      return {
        key: `${layer.layerSequence}-glass`,
        kind: 'glass' as const,
        zTarget: isCurved ? 0 : item.zCenterM,
        geometries: [geom, edgeGeom],
        materials: [mat, edgeMat],
        label: layer.label || `${layer.glassType || 'Glass'} (${layer.thicknessMm}mm)`,
      };
    });
  }, [layout, params, wireframe, clipPlanes, isSoftwareGl]);

  // Dispose geometries and materials whenever recreated or unmounted
  useEffect(() => {
    return () => {
      for (const item of layerRenderData) {
        item.geometries.forEach((g) => g.dispose());
        item.materials.forEach((m) => m.dispose());
      }
    };
  }, [layerRenderData]);

  // Smoothly animate Z positions between assembled and exploded views
  useFrame((_, delta) => {
    const alpha = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    layerRenderData.forEach((item, idx) => {
      const ref = layerRefs.current[idx];
      if (!ref) return;
      ref.position.z = THREE.MathUtils.lerp(ref.position.z, item.zTarget, alpha);
    });
  });

  return (
    <group ref={groupRef}>
      {layerRenderData.map((item, idx) => (
        <group
          key={item.key}
          ref={(el) => {
            if (el && !layerRefs.current[idx]) {
              el.position.z = item.zTarget;
            }
            layerRefs.current[idx] = el;
          }}
        >
          {item.kind === 'cavity' ? (
            <>
              <mesh geometry={item.geometries[0]} material={item.materials[0]} />
              <mesh geometry={item.geometries[1]} material={item.materials[1]} />
            </>
          ) : item.kind === 'glass' ? (
            <>
              <mesh geometry={item.geometries[0]} material={item.materials[0]} />
              <lineSegments
                geometry={item.geometries[1] as THREE.EdgesGeometry}
                material={item.materials[1] as THREE.LineBasicMaterial}
              />
            </>
          ) : (
            <mesh geometry={item.geometries[0]} material={item.materials[0]} />
          )}
          <Html
            position={[0, (params.heightMm * MM_TO_M) / 2 + 0.05, 0]}
            center
            distanceFactor={4}
            zIndexRange={[100, 0]}
          >
            <div className="px-2 py-1 rounded bg-slate-900/90 text-white text-[11px] font-medium whitespace-nowrap border border-blue-400/50 shadow-lg pointer-events-none">
              {item.label}
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
};

interface UploadedGlbModelProps {
  modelUrl?: string | null;
  modelBlob?: Blob | null;
  wireframe: boolean;
  onLoaded?: (info: { meshCount: number; boundingSizeMm: [number, number, number] }) => void;
  onError?: (message: string) => void;
}

const UploadedGlbModel: React.FC<UploadedGlbModelProps> = ({
  modelUrl,
  modelBlob,
  wireframe,
  onLoaded,
  onError,
}) => {
  const [sceneGroup, setSceneGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();

    const load = async () => {
      try {
        let gltfScene: THREE.Group;
        if (modelBlob) {
          const buffer = await modelBlob.arrayBuffer();
          const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
            loader.parse(buffer, '', resolve, reject);
          });
          gltfScene = gltf.scene;
        } else if (modelUrl) {
          const gltf = await loader.loadAsync(modelUrl);
          gltfScene = gltf.scene;
        } else {
          return;
        }

        if (!active) return;

        // Normalize model: center at origin and scale to fit comfortably within ~1.4m viewport
        const box = new THREE.Box3().setFromObject(gltfScene);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetSize = 1.4;
        const scaleFactor = maxDim > 4 || maxDim < 0.2 ? targetSize / maxDim : 1;

        gltfScene.position.sub(center.multiplyScalar(scaleFactor));
        gltfScene.scale.setScalar(scaleFactor);

        let meshCount = 0;
        gltfScene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            meshCount += 1;
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => {
                if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
              });
            } else if (obj.material && 'wireframe' in obj.material) {
              (obj.material as THREE.MeshStandardMaterial).wireframe = wireframe;
            }
          }
        });

        setSceneGroup(gltfScene);
        onLoaded?.({
          meshCount,
          boundingSizeMm: [
            Math.round(size.x * 1000),
            Math.round(size.y * 1000),
            Math.round(size.z * 1000),
          ],
        });
      } catch (err) {
        if (!active) return;
        const message = err instanceof Error ? err.message : 'Failed to parse 3D GLB/glTF asset';
        onError?.(message);
        setSceneGroup(null);
      }
    };

    void load();

    return () => {
      active = false;
      if (sceneGroup) {
        sceneGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material?.dispose();
            }
          }
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl, modelBlob]);

  useEffect(() => {
    if (!sceneGroup) return;
    sceneGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m && 'wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [sceneGroup, wireframe]);

  if (!sceneGroup) return null;
  return <primitive object={sceneGroup} />;
};

interface DimensionLinesProps {
  widthMm: number;
  heightMm: number;
  totalThicknessMm: number;
  displayDepthM: number;
  unit: MeasurementUnit;
}

const EngineeringDimensionAnnotations: React.FC<DimensionLinesProps> = ({
  widthMm,
  heightMm,
  totalThicknessMm,
  displayDepthM,
  unit,
}) => {
  const wM = Math.max(0.05, widthMm * MM_TO_M);
  const hM = Math.max(0.05, heightMm * MM_TO_M);
  const hw = wM / 2;
  const hh = hM / 2;
  const offset = Math.max(0.08, Math.min(wM, hM) * 0.1);
  const tick = Math.max(0.02, offset * 0.25);
  const halfD = Math.max(0.008, displayDepthM / 2);

  return (
    <group>
      {/* Width dimension line (bottom) */}
      <Line
        points={[
          [-hw, -hh - offset, halfD],
          [hw, -hh - offset, halfD],
        ]}
        color="#2563eb"
        lineWidth={1.5}
      />
      <Line
        points={[
          [-hw, -hh - 0.015, halfD],
          [-hw, -hh - offset - tick, halfD],
        ]}
        color="#64748b"
        lineWidth={1}
      />
      <Line
        points={[
          [hw, -hh - 0.015, halfD],
          [hw, -hh - offset - tick, halfD],
        ]}
        color="#64748b"
        lineWidth={1}
      />
      <Html position={[0, -hh - offset - 0.035, halfD]} center distanceFactor={3.5}>
        <div className="px-1.5 py-0.5 rounded bg-slate-900/90 text-white text-[10px] font-mono whitespace-nowrap border border-blue-400/50 shadow-sm pointer-events-none">
          W: {formatDimension(widthMm, unit)}
        </div>
      </Html>

      {/* Height dimension line (right) */}
      <Line
        points={[
          [hw + offset, -hh, halfD],
          [hw + offset, hh, halfD],
        ]}
        color="#2563eb"
        lineWidth={1.5}
      />
      <Line
        points={[
          [hw + 0.015, -hh, halfD],
          [hw + offset + tick, -hh, halfD],
        ]}
        color="#64748b"
        lineWidth={1}
      />
      <Line
        points={[
          [hw + 0.015, hh, halfD],
          [hw + offset + tick, hh, halfD],
        ]}
        color="#64748b"
        lineWidth={1}
      />
      <Html position={[hw + offset + 0.07, 0, halfD]} center distanceFactor={3.5}>
        <div className="px-1.5 py-0.5 rounded bg-slate-900/90 text-white text-[10px] font-mono whitespace-nowrap border border-blue-400/50 shadow-sm pointer-events-none">
          H: {formatDimension(heightMm, unit)}
        </div>
      </Html>

      {/* Total Thickness dimension callout (top-left edge) */}
      <Line
        points={[
          [-hw - offset * 0.6, hh + 0.02, -halfD],
          [-hw - offset * 0.6, hh + 0.02, halfD],
        ]}
        color="#059669"
        lineWidth={2}
      />
      <Html position={[-hw - offset * 0.6, hh + 0.075, 0]} center distanceFactor={3.5}>
        <div className="px-1.5 py-0.5 rounded bg-emerald-950/90 text-emerald-100 text-[10px] font-mono whitespace-nowrap border border-emerald-400/50 shadow-sm pointer-events-none">
          T: {formatDimension(totalThicknessMm, unit)}
        </div>
      </Html>
    </group>
  );
};

export const Glass3DViewer = forwardRef<Glass3DViewerHandle, Glass3DViewerProps>(
  (
    {
      widthMm = 1000,
      heightMm = 1500,
      thicknessMm = 10,
      glassType = 'TEMPERED',
      colorHex = '#d8edf5',
      transparency = 0.88,
      shape = 'RECTANGULAR',
      cornerRadiusMm = 0,
      edgeType = 'POLISHED',
      surfaceTreatment = 'NONE',
      interlayerType = 'PVB',
      interlayerThicknessMm = 1.52,
      spacerThicknessMm = 12,
      spacerMaterial = 'ALUMINUM',
      gasFill = 'ARGON',
      bendRadiusMm,
      arcAngleDeg,
      customShapePreset = 'ARCH_TOP',
      drillHoles,
      layers,
      viewMode = 'assembled',
      explosionFactor = 1,
      showDimensions = true,
      unit = 'mm',
      autoRotate = false,
      wireframe = false,
      modelUrl = null,
      modelBlob = null,
      className = '',
      showCameraToolbar = true,
      onModelLoaded,
      onModelError,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
    const [cameraPreset, setCameraPresetState] = useState<CameraPreset>('isometric');
    const [presetVersion, setPresetVersion] = useState(0);
    const [glbError, setGlbError] = useState<string | null>(null);
    const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

    const params: GlassEngineeringParams = useMemo(
      () => ({
        widthMm: Math.max(100, Number(widthMm) || 1000),
        heightMm: Math.max(100, Number(heightMm) || 1500),
        thicknessMm: Math.max(2, Number(thicknessMm) || 10),
        glassType,
        colorHex,
        transparency,
        shape,
        cornerRadiusMm,
        edgeType,
        surfaceTreatment,
        interlayerType,
        interlayerThicknessMm,
        spacerThicknessMm,
        spacerMaterial,
        gasFill,
        bendRadiusMm,
        arcAngleDeg,
        customShapePreset,
        drillHoles,
        layers,
      }),
      [
        widthMm,
        heightMm,
        thicknessMm,
        glassType,
        colorHex,
        transparency,
        shape,
        cornerRadiusMm,
        edgeType,
        surfaceTreatment,
        interlayerType,
        interlayerThicknessMm,
        spacerThicknessMm,
        spacerMaterial,
        gasFill,
        bendRadiusMm,
        arcAngleDeg,
        customShapePreset,
        drillHoles,
        layers,
      ]
    );

    const resolvedLayers = useMemo(() => buildDefaultLayersForConfig(params), [params]);
    const layout = useMemo(
      () => computeLayerStackLayout(resolvedLayers, viewMode, explosionFactor),
      [resolvedLayers, viewMode, explosionFactor]
    );

    const maxExtentM = Math.max(params.widthMm * MM_TO_M, params.heightMm * MM_TO_M, 0.8);
    const cameraDistance = Math.max(1.8, maxExtentM * 1.65);

    const applyPreset = (preset: CameraPreset) => {
      setCameraPresetState(preset);
      setPresetVersion((v) => v + 1);
    };

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        if (!canvasRef.current) return null;
        try {
          return canvasRef.current.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      exportGlb: () => exportGlassParamsToGlbBlob(params),
      setCameraPreset: applyPreset,
    }));

    const hasExternalModel = Boolean((modelUrl || modelBlob) && !glbError);

    useEffect(() => {
      setGlbError(null);
    }, [modelUrl, modelBlob]);

    return (
      <div
        className={`relative w-full h-full min-h-[380px] rounded-xl overflow-hidden bg-gradient-to-b from-slate-100 to-slate-200 border border-slate-200 ${className}`}
      >
        <Canvas
          camera={{
            position: [cameraDistance * 0.62, cameraDistance * 0.34, cameraDistance * 0.78],
            fov: 42,
            near: 0.01,
            far: 100,
          }}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          gl={{
            antialias: !isSoftwareGl,
            alpha: true,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            canvasRef.current = gl.domElement;
            gl.localClippingEnabled = true;
          }}
        >
          <ProceduralStudioEnvironment intensity={0.95} />

          {/* Studio reference grid */}
          <gridHelper
            args={[
              Math.max(4, Math.ceil(maxExtentM * 2.5)),
              16,
              '#94a3b8',
              '#cbd5e1',
            ]}
            position={[0, -(params.heightMm * MM_TO_M) / 2 - 0.14, 0]}
          />

          {hasExternalModel ? (
            <UploadedGlbModel
              modelUrl={modelUrl}
              modelBlob={modelBlob}
              wireframe={wireframe}
              onLoaded={onModelLoaded}
              onError={(msg) => {
                setGlbError(msg);
                onModelError?.(msg);
              }}
            />
          ) : (
            <ParametricGlassAssembly
              params={params}
              viewMode={viewMode}
              explosionFactor={explosionFactor}
              wireframe={wireframe}
              isSoftwareGl={isSoftwareGl}
            />
          )}

          {showDimensions && !hasExternalModel && (
            <EngineeringDimensionAnnotations
              widthMm={params.widthMm}
              heightMm={params.heightMm}
              totalThicknessMm={layout.totalAssembledThicknessMm}
              displayDepthM={layout.totalDisplayDepthM}
              unit={unit}
            />
          )}

          <CameraPresetController
            preset={cameraPreset}
            presetVersion={presetVersion}
            distance={cameraDistance}
            controlsRef={controlsRef}
          />

          <OrbitControls
            ref={controlsRef}
            enablePan
            enableZoom
            enableRotate
            autoRotate={autoRotate}
            autoRotateSpeed={1.6}
            minDistance={0.3}
            maxDistance={18}
            enableDamping
            dampingFactor={0.07}
          />
        </Canvas>

        {/* Camera Presets Toolbar */}
        {showCameraToolbar && (
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-slate-900/90 text-white rounded-lg p-1 border border-slate-700 shadow-sm">
            {(
              [
                ['isometric', 'Iso'],
                ['front', 'Front'],
                ['edge', 'Edge'],
                ['side', 'Side'],
                ['top', 'Top'],
              ] as Array<[CameraPreset, string]>
            ).map(([presetKey, label]) => (
              <button
                key={presetKey}
                type="button"
                onClick={() => applyPreset(presetKey)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                  cameraPreset === presetKey
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Model Info Badge */}
        <div className="absolute bottom-3 left-3 bg-slate-900/88 text-slate-100 rounded-lg px-3 py-1.5 text-[11px] font-mono border border-slate-700 pointer-events-none">
          {hasExternalModel ? (
            <span>GLB/glTF 3D Asset Viewer • Drag to orbit, scroll to zoom</span>
          ) : (
            <span>
              {String(params.glassType).replace(/_/g, ' ')} • {params.shape} •{' '}
              {formatDimension(params.widthMm, unit)} × {formatDimension(params.heightMm, unit)} ×{' '}
              {formatDimension(layout.totalAssembledThicknessMm, unit)} ({resolvedLayers.length}{' '}
              {resolvedLayers.length === 1 ? 'layer' : 'layers'})
            </span>
          )}
        </div>

        {glbError && (
          <div className="absolute top-3 left-3 max-w-xs bg-amber-950/95 text-amber-100 border border-amber-500/60 rounded-lg px-3 py-2 text-xs">
            <p className="font-semibold">GLB Preview Fallback</p>
            <p className="text-amber-200/90 mt-0.5">{glbError}. Showing parametric representation.</p>
          </div>
        )}
      </div>
    );
  }
);

Glass3DViewer.displayName = 'Glass3DViewer';

export default Glass3DViewer;
