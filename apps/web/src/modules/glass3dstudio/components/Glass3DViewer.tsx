import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Float } from '@react-three/drei';
import { useRef, useState } from 'react';
import * as THREE from 'three';

interface Glass3DViewerProps {
  width?: number;
  height?: number;
  thickness?: number;
  color?: string;
  transparency?: number;
  shape?: 'RECTANGULAR' | 'CIRCULAR' | 'OVAL' | 'CUSTOM';
  cornerRadius?: number;
  showGrid?: boolean;
  showMeasurements?: boolean;
  autoRotate?: boolean;
}

export default function Glass3DViewer({
  width = 1,
  height = 1,
  thickness = 0.006,
  color = '#FFFFFF',
  transparency = 0.9,
  shape = 'RECTANGULAR',
  cornerRadius = 0,
  showGrid = true,
  showMeasurements = true,
  autoRotate = false,
}: Glass3DViewerProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [isDragging, setIsDragging] = useState(false);
  void cornerRadius; // Used for future rounded corner implementation

  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity: transparency,
    roughness: 0.05,
    metalness: 0.1,
    transmission: 0.9,
    thickness: thickness * 1000,
    ior: 1.5,
    envMapIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });

  const renderGlassShape = () => {
    switch (shape) {
      case 'CIRCULAR':
        return (
          <mesh ref={meshRef} material={glassMaterial}>
            <cylinderGeometry args={[width / 2, width / 2, thickness, 64]} />
          </mesh>
        );
      case 'OVAL':
        return (
          <mesh ref={meshRef} material={glassMaterial} scale={[1, height / width, 1]}>
            <cylinderGeometry args={[width / 2, width / 2, thickness, 64]} />
          </mesh>
        );
      case 'CUSTOM':
        return (
          <mesh ref={meshRef} material={glassMaterial}>
            <boxGeometry args={[width, height, thickness]} />
          </mesh>
        );
      case 'RECTANGULAR':
      default:
        return (
          <mesh ref={meshRef} material={glassMaterial}>
            <boxGeometry args={[width, height, thickness]} />
          </mesh>
        );
    }
  };

  return (
    <div className="w-full h-full relative">
      <Canvas
        camera={{ position: [2, 2, 2], fov: 50 }}
        onPointerDown={() => setIsDragging(true)}
        onPointerUp={() => setIsDragging(false)}
        style={{ background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)' }}
      >
        {/* Lighting */}
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 5]} intensity={1} castShadow />
        <pointLight position={[-10, -10, -5]} intensity={0.5} />
        
        {/* Environment for reflections */}
        <Environment preset="city" />
        
        {/* Glass Model */}
        <Float speed={isDragging ? 0 : 2} rotationIntensity={0.5} floatIntensity={0.5}>
          {renderGlassShape()}
        </Float>
        
        {/* Grid */}
        {showGrid && (
          <gridHelper args={[10, 10, '#444444', '#222222']} position={[0, -0.5, 0]} />
        )}
        
        {/* Contact Shadows */}
        <ContactShadows position={[0, -0.5, 0]} opacity={0.4} scale={10} blur={2} far={4} />
        
        {/* Controls */}
        <OrbitControls
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          autoRotate={autoRotate}
          autoRotateSpeed={2}
          minDistance={1}
          maxDistance={10}
        />
        
        {/* Measurements */}
        {showMeasurements && (
          <>
            {/* Width measurement */}
            <mesh position={[0, -height / 2 - 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.005, 0.005, width, 8]} />
              <meshBasicMaterial color="#00ff00" />
            </mesh>
            {/* Height measurement */}
            <mesh position={[-width / 2 - 0.1, 0, 0]} rotation={[0, 0, 0]}>
              <cylinderGeometry args={[0.005, 0.005, height, 8]} />
              <meshBasicMaterial color="#00ff00" />
            </mesh>
          </>
        )}
      </Canvas>
    </div>
  );
}
