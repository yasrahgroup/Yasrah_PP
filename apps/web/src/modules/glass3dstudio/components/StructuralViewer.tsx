import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows } from '@react-three/drei';
import { useRef } from 'react';
import * as THREE from 'three';

interface GlassLayer {
  thickness: number;
  color: string;
  transparency: number;
  type: 'glass' | 'interlayer' | 'spacer';
}

interface StructuralViewerProps {
  layers: GlassLayer[];
  viewMode: 'assembled' | 'exploded' | 'cross-section';
  width?: number;
  height?: number;
}

export default function StructuralViewer({
  layers,
  viewMode,
  width = 1,
  height = 1,
}: StructuralViewerProps) {
  const groupRef = useRef<THREE.Group>(null);

  const getLayerOffset = (index: number) => {
    if (viewMode === 'assembled') return 0;
    if (viewMode === 'exploded') return index * 0.2;
    return 0;
  };

  const renderLayer = (layer: GlassLayer, index: number) => {
    const offset = getLayerOffset(index);
    const material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(layer.color),
      transparent: true,
      opacity: layer.transparency,
      roughness: layer.type === 'glass' ? 0.05 : 0.3,
      metalness: layer.type === 'spacer' ? 0.8 : 0.1,
      transmission: layer.type === 'glass' ? 0.9 : 0,
      thickness: layer.thickness * 1000,
      ior: 1.5,
    });

    return (
      <mesh
        key={index}
        position={[0, offset, 0]}
        material={material}
      >
        <boxGeometry args={[width, height, layer.thickness]} />
      </mesh>
    );
  };

  return (
    <div className="w-full h-full relative">
      <Canvas
        camera={{ position: [2, 2, 2], fov: 50 }}
        style={{ background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)' }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 5]} intensity={1} castShadow />
        <pointLight position={[-10, -10, -5]} intensity={0.5} />
        
        {/* Environment */}
        <Environment preset="city" />
        
        {/* Layers */}
        <group ref={groupRef}>
          {layers.map((layer, index) => renderLayer(layer, index))}
        </group>
        
        {/* Contact Shadows */}
        <ContactShadows position={[0, -1, 0]} opacity={0.4} scale={10} blur={2} far={4} />
        
        {/* Controls */}
        <OrbitControls
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          minDistance={1}
          maxDistance={10}
        />
      </Canvas>
    </div>
  );
}
