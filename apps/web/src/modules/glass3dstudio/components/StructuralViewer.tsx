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
import type {
  CustomShapePreset,
  EdgeType,
  GasFillType,
  Glass3dLayer,
  GlassDrillHole,
  GlassShape,
  InterlayerType,
  MeasurementUnit,
  SpacerMaterial,
  ViewerMode,
} from '../types';
import {
  MM_TO_M,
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
import {
  ProceduralStudioEnvironment,
  detectSoftwareWebGL,
} from './StudioEnvironment';

export interface StructuralViewerHandle {
  captureSnapshot: () => string | null;
}

export interface StructuralViewerProps {
  layers: Glass3dLayer[];
  widthMm?: number;
  heightMm?: number;
  shape?: GlassShape;
  glassType?: string;
  cornerRadiusMm?: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  edgeType?: EdgeType | string;
  viewMode: ViewerMode;
  explosionFactor?: number;
  unit?: MeasurementUnit;
  selectedLayerSequence?: number | null;
  onSelectLayer?: (layer: Glass3dLayer) => void;
  className?: string;
}

interface LayerStackSceneProps {
  layers: Glass3dLayer[];
  widthMm: number;
  heightMm: number;
  shape: GlassShape;
  glassType?: string;
  cornerRadiusMm: number;
  customShapePreset?: CustomShapePreset;
  drillHoles?: GlassDrillHole[];
  bendRadiusMm?: number;
  arcAngleDeg?: number;
  edgeType?: EdgeType | string;
  viewMode: ViewerMode;
  explosionFactor: number;
  unit: MeasurementUnit;
  selectedLayerSequence: number | null;
  onSelectLayer?: (layer: Glass3dLayer) => void;
  isSoftwareGl: boolean;
}

const LayerStackScene: React.FC<LayerStackSceneProps> = ({
  layers,
  widthMm,
  heightMm,
  shape,
  glassType,
  cornerRadiusMm,
  customShapePreset,
  drillHoles,
  bendRadiusMm,
  arcAngleDeg,
  edgeType,
  viewMode,
  explosionFactor,
  unit,
  selectedLayerSequence,
  onSelectLayer,
  isSoftwareGl,
}) => {
  const { gl } = useThree();
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const [hoveredSeq, setHoveredSeq] = useState<number | null>(null);

  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);

  const clipPlanes = useMemo(() => {
    if (viewMode !== 'cross-section') return [];
    // Clean vertical section cut at X = 0 exposing true internal layer stack
    return [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)];
  }, [viewMode]);

  const layout = useMemo(
    () => computeLayerStackLayout(layers, viewMode, explosionFactor),
    [layers, viewMode, explosionFactor]
  );

  const isCurved =
    (glassType || '').toUpperCase() === 'CURVED' ||
    (typeof arcAngleDeg === 'number' && arcAngleDeg >= 10);

  const items = useMemo(() => {
    return layout.layers.map((pos) => {
      const { layer } = pos;
      const isSelected = selectedLayerSequence === layer.layerSequence;
      const isHovered = hoveredSeq === layer.layerSequence;
      const highlightEmissive = isSelected
        ? new THREE.Color('#1d4ed8')
        : isHovered
          ? new THREE.Color('#0284c7')
          : new THREE.Color('#000000');
      const emissiveIntensity = isSelected ? 0.28 : isHovered ? 0.16 : 0;

      if (layer.layerType === 'AIR_GAP' || layer.layerType === 'SPACER') {
        const spacerSpec = getSpacerMaterialSpec((layer.spacerMaterial || 'ALUMINUM') as SpacerMaterial);
        const spacerGeom = buildSpacerFrameGeometry({
          widthMm,
          heightMm,
          spacerThicknessMm: layer.thicknessMm,
          shape,
          glassType,
          cornerRadiusMm,
          customShapePreset,
          bendRadiusMm,
          arcAngleDeg,
          radialOffsetM: isCurved && viewMode !== 'exploded' ? pos.zCenterM : 0,
        });
        const spacerMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(spacerSpec.color),
          metalness: spacerSpec.metalness,
          roughness: spacerSpec.roughness,
          emissive: highlightEmissive,
          emissiveIntensity,
          clippingPlanes: clipPlanes,
          clipShadows: true,
          side: THREE.DoubleSide,
        });

        const gasSpec = getGasCavitySpec((layer.gasFill || 'ARGON') as GasFillType);
        const gasGeom = buildGasCavityGeometry({
          widthMm,
          heightMm,
          spacerThicknessMm: layer.thicknessMm,
          shape,
          glassType,
          cornerRadiusMm,
          customShapePreset,
          bendRadiusMm,
          arcAngleDeg,
          radialOffsetM: isCurved && viewMode !== 'exploded' ? pos.zCenterM : 0,
        });
        const gasMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(gasSpec.color),
          transparent: true,
          opacity: isSelected ? 0.25 : gasSpec.opacity,
          roughness: 0.12,
          metalness: 0,
          depthWrite: false,
          clippingPlanes: clipPlanes,
          side: THREE.DoubleSide,
        });

        return {
          pos,
          kind: 'cavity' as const,
          label: layer.label || `${layer.gasFill || 'ARGON'} Cavity + Spacer`,
          geometries: [spacerGeom, gasGeom],
          materials: [spacerMat, gasMat],
        };
      }

      if (layer.layerType === 'INTERLAYER') {
        const ilSpec = getInterlayerMaterialSpec((layer.interlayerType || 'PVB') as InterlayerType);
        const geom = buildGlassPaneGeometry({
          widthMm,
          heightMm,
          thicknessMm: layer.thicknessMm,
          shape,
          glassType,
          cornerRadiusMm,
          customShapePreset,
          drillHoles,
          bendRadiusMm,
          arcAngleDeg,
          radialOffsetM: isCurved && viewMode !== 'exploded' ? pos.zCenterM : 0,
          isInterlayer: true,
        });
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.colorHex || ilSpec.color),
          transparent: true,
          opacity: isSelected ? 0.72 : ilSpec.opacity,
          roughness: ilSpec.roughness,
          metalness: 0.05,
          emissive: highlightEmissive,
          emissiveIntensity,
          clippingPlanes: clipPlanes,
          side: THREE.DoubleSide,
        });

        return {
          pos,
          kind: 'single' as const,
          label: layer.label || `${layer.interlayerType || 'PVB'} Interlayer`,
          geometries: [geom],
          materials: [mat],
        };
      }

      if (layer.layerType === 'COATING') {
        const geom = buildGlassPaneGeometry({
          widthMm,
          heightMm,
          thicknessMm: Math.max(0.4, layer.thicknessMm),
          shape,
          glassType,
          cornerRadiusMm,
          customShapePreset,
          bendRadiusMm,
          arcAngleDeg,
          radialOffsetM: isCurved && viewMode !== 'exploded' ? pos.zCenterM : 0,
          isInterlayer: true,
        });
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.colorHex || '#38bdf8'),
          transparent: true,
          opacity: 0.42,
          metalness: 0.75,
          roughness: 0.15,
          emissive: highlightEmissive,
          emissiveIntensity,
          clippingPlanes: clipPlanes,
          side: THREE.DoubleSide,
        });

        return {
          pos,
          kind: 'single' as const,
          label: layer.label || 'Low-E Coating',
          geometries: [geom],
          materials: [mat],
        };
      }

      // Standard GLASS pane
      const optical = getGlassMaterialSpec(
        layer.glassType || 'CLEAR_FLOAT',
        layer.colorHex,
        layer.transparency
      );
      const geom = buildGlassPaneGeometry({
        widthMm,
        heightMm,
        thicknessMm: layer.thicknessMm,
        shape,
        glassType: isCurved ? 'CURVED' : layer.glassType,
        cornerRadiusMm,
        customShapePreset,
        drillHoles,
        bendRadiusMm,
        arcAngleDeg,
        radialOffsetM: isCurved && viewMode !== 'exploded' ? pos.zCenterM : 0,
        edgeType: edgeType || 'POLISHED',
      });
      const mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(optical.color),
        attenuationColor: new THREE.Color(optical.attenuationColor),
        attenuationDistance: optical.attenuationDistance,
        transmission: isSoftwareGl ? 0 : optical.transmission * 0.68,
        transparent: true,
        opacity: isSoftwareGl ? 0.5 : Math.max(0.36, optical.opacity),
        roughness: optical.roughness,
        metalness: optical.metalness,
        ior: optical.ior,
        reflectivity: optical.reflectivity,
        clearcoat: optical.clearcoat,
        thickness: Math.max(0.004, layer.thicknessMm * MM_TO_M),
        emissive: highlightEmissive,
        emissiveIntensity,
        clippingPlanes: clipPlanes,
        clipShadows: true,
        side: THREE.DoubleSide,
      });

      const edgeGeom = new THREE.EdgesGeometry(geom, 24);
      const edgeMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(isSelected ? '#2563eb' : optical.edgeTint),
        transparent: true,
        opacity: isSelected ? 0.95 : 0.65,
        clippingPlanes: clipPlanes,
      });

      return {
        pos,
        kind: 'glass' as const,
        label: layer.label || `${(layer.glassType || 'GLASS').replace(/_/g, ' ')} Lite`,
        geometries: [geom, edgeGeom],
        materials: [mat, edgeMat],
      };
    });
  }, [
    layout,
    widthMm,
    heightMm,
    shape,
    glassType,
    isCurved,
    cornerRadiusMm,
    customShapePreset,
    drillHoles,
    bendRadiusMm,
    arcAngleDeg,
    edgeType,
    viewMode,
    clipPlanes,
    selectedLayerSequence,
    hoveredSeq,
    isSoftwareGl,
  ]);

  useEffect(() => {
    return () => {
      for (const item of items) {
        item.geometries.forEach((g) => g.dispose());
        item.materials.forEach((m) => m.dispose());
      }
    };
  }, [items]);

  // Smooth Z-axis explosion interpolation without React re-render snapping
  useFrame((_, delta) => {
    const alpha = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    items.forEach((item, idx) => {
      const grp = groupRefs.current[idx];
      if (!grp) return;
      const targetZ = isCurved && viewMode !== 'exploded' ? 0 : item.pos.zCenterM;
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, alpha);
    });
  });

  const hM = Math.max(0.1, heightMm * MM_TO_M);
  const wM = Math.max(0.1, widthMm * MM_TO_M);

  return (
    <group>
      {items.map((item, idx) => {
        const { layer } = item.pos;
        const calloutX = viewMode === 'cross-section' ? 0.08 : wM / 2 + 0.08;
        const calloutY =
          hM / 2 - (idx + 0.5) * (hM / Math.max(items.length, 1));

        return (
          <group
            key={`${layer.layerSequence}-${layer.layerType}`}
            ref={(el) => {
              groupRefs.current[idx] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectLayer?.(layer);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredSeq(layer.layerSequence);
            }}
            onPointerOut={() => setHoveredSeq(null)}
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

            {/* Leader line & engineering callout in exploded or cross-section view */}
            {(viewMode === 'exploded' || viewMode === 'cross-section') && (
              <>
                <Line
                  points={[
                    [viewMode === 'cross-section' ? 0 : wM / 2, calloutY, 0],
                    [calloutX + 0.12, calloutY, 0],
                  ]}
                  color={selectedLayerSequence === layer.layerSequence ? '#2563eb' : '#475569'}
                  lineWidth={1.25}
                />
                <Html position={[calloutX + 0.24, calloutY, 0]} center distanceFactor={3.4}>
                  <button
                    type="button"
                    onClick={() => onSelectLayer?.(layer)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono whitespace-nowrap border shadow-sm transition-colors ${
                      selectedLayerSequence === layer.layerSequence
                        ? 'bg-blue-600 text-white border-blue-400'
                        : 'bg-slate-900/92 text-slate-100 border-slate-600 hover:bg-slate-800'
                    }`}
                  >
                    L{layer.layerSequence}: {item.label} ({formatDimension(layer.thicknessMm, unit)})
                  </button>
                </Html>
              </>
            )}
          </group>
        );
      })}

      {/* Section cut plane outline indicator */}
      {viewMode === 'cross-section' && (
        <Line
          points={[
            [0, -hM / 2 - 0.04, -layout.totalDisplayDepthM / 2 - 0.03],
            [0, hM / 2 + 0.04, -layout.totalDisplayDepthM / 2 - 0.03],
            [0, hM / 2 + 0.04, layout.totalDisplayDepthM / 2 + 0.03],
            [0, -hM / 2 - 0.04, layout.totalDisplayDepthM / 2 + 0.03],
            [0, -hM / 2 - 0.04, -layout.totalDisplayDepthM / 2 - 0.03],
          ]}
          color="#ef4444"
          lineWidth={1.5}
          dashed
          dashSize={0.03}
          gapSize={0.02}
        />
      )}
    </group>
  );
};

export const StructuralViewer = forwardRef<StructuralViewerHandle, StructuralViewerProps>(
  (
    {
      layers,
      widthMm = 900,
      heightMm = 1200,
      shape = 'RECTANGULAR',
      glassType,
      cornerRadiusMm = 0,
      customShapePreset,
      drillHoles,
      bendRadiusMm,
      arcAngleDeg,
      edgeType,
      viewMode,
      explosionFactor = 1.0,
      unit = 'mm',
      selectedLayerSequence = null,
      onSelectLayer,
      className = '',
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

    const layout = useMemo(
      () => computeLayerStackLayout(layers, viewMode, explosionFactor),
      [layers, viewMode, explosionFactor]
    );

    const maxExtentM = Math.max(widthMm * MM_TO_M, heightMm * MM_TO_M, 0.8);
    const camDist = Math.max(1.6, maxExtentM * 1.55);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        if (!canvasRef.current) return null;
        try {
          return canvasRef.current.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }));

    return (
      <div
        className={`relative w-full h-full min-h-[400px] rounded-xl overflow-hidden bg-gradient-to-b from-slate-100 to-slate-200 border border-slate-200 ${className}`}
      >
        <Canvas
          camera={{
            position: [camDist * 0.72, camDist * 0.25, camDist * 0.72],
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

          <gridHelper
            args={[4, 16, '#94a3b8', '#cbd5e1']}
            position={[0, -(heightMm * MM_TO_M) / 2 - 0.14, 0]}
          />

          <LayerStackScene
            layers={layers}
            widthMm={widthMm}
            heightMm={heightMm}
            shape={shape}
            glassType={glassType}
            cornerRadiusMm={cornerRadiusMm}
            customShapePreset={customShapePreset}
            drillHoles={drillHoles}
            bendRadiusMm={bendRadiusMm}
            arcAngleDeg={arcAngleDeg}
            edgeType={edgeType}
            viewMode={viewMode}
            explosionFactor={explosionFactor}
            unit={unit}
            selectedLayerSequence={selectedLayerSequence}
            onSelectLayer={onSelectLayer}
            isSoftwareGl={isSoftwareGl}
          />

          <OrbitControls
            enablePan
            enableZoom
            enableRotate
            minDistance={0.25}
            maxDistance={12}
            enableDamping
            dampingFactor={0.07}
          />
        </Canvas>

        {/* Bottom engineering legend bar */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="bg-slate-900/90 text-slate-100 rounded-lg px-3 py-1.5 text-[11px] font-mono border border-slate-700">
            Mode: <span className="text-sky-300 uppercase">{viewMode}</span> • Stack:{' '}
            {formatDimension(layout.totalAssembledThicknessMm, unit)} ({layers.length} layers)
          </div>
          <div className="bg-slate-900/85 text-slate-200 rounded-lg px-2.5 py-1 text-[11px] border border-slate-700">
            Click any layer to inspect • Drag to orbit • Scroll to zoom
          </div>
        </div>
      </div>
    );
  }
);

StructuralViewer.displayName = 'StructuralViewer';

export default StructuralViewer;
