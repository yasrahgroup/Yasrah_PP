import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CameraPreset } from '../types';

/**
 * Detect software WebGL renderers (SwiftShader / llvmpipe / Mesa) to cap DPR and shader cost.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Procedural RoomEnvironment IBL via PMREMGenerator.
 * Eliminates external CDN HDR fetches while giving architectural glass crisp specular reflections.
 */
export const ProceduralStudioEnvironment: React.FC<{ intensity?: number }> = ({
  intensity = 0.9,
}) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const renderTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;
    scene.environment = renderTarget.texture;
    scene.environmentIntensity = intensity;

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      renderTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
  }, [gl, scene, intensity]);

  return (
    <>
      <ambientLight intensity={0.45} color="#f5f8fc" />
      <directionalLight
        position={[4.5, 6.0, 5.5]}
        intensity={1.35}
        color="#ffffff"
      />
      <directionalLight
        position={[-4.5, 3.0, -3.5]}
        intensity={0.75}
        color="#cfe5ff"
      />
      <directionalLight
        position={[0, -3.0, 4.0]}
        intensity={0.35}
        color="#d9f0ec"
      />
    </>
  );
};

interface CameraPresetControllerProps {
  preset: CameraPreset;
  presetVersion: number;
  distance: number;
  controlsRef: React.RefObject<{ target: THREE.Vector3; update: () => void } | null>;
}

/**
 * Smoothly moves the camera when a user selects a camera preset,
 * stopping immediately if the user manually orbits.
 */
export const CameraPresetController: React.FC<CameraPresetControllerProps> = ({
  preset,
  presetVersion,
  distance,
  controlsRef,
}) => {
  const { camera } = useThree();
  const targetPosRef = useRef<THREE.Vector3 | null>(null);
  const lastVersionRef = useRef<number>(-1);

  useEffect(() => {
    if (lastVersionRef.current === presetVersion) return;
    lastVersionRef.current = presetVersion;

    const d = Math.max(1.2, distance);
    switch (preset) {
      case 'front':
        targetPosRef.current = new THREE.Vector3(0, 0, d);
        break;
      case 'side':
        targetPosRef.current = new THREE.Vector3(d, 0, 0.01);
        break;
      case 'edge':
        targetPosRef.current = new THREE.Vector3(d * 0.65, d * 0.15, d * 0.35);
        break;
      case 'top':
        targetPosRef.current = new THREE.Vector3(0, d, 0.01);
        break;
      case 'isometric':
      default:
        targetPosRef.current = new THREE.Vector3(d * 0.62, d * 0.34, d * 0.78);
        break;
    }
  }, [preset, presetVersion, distance]);

  useFrame((_, delta) => {
    if (!targetPosRef.current) return;
    const alpha = 1 - Math.exp(-8 * Math.min(delta, 0.05));
    camera.position.lerp(targetPosRef.current, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(new THREE.Vector3(0, 0, 0), alpha);
      controlsRef.current.update();
    } else {
      camera.lookAt(0, 0, 0);
    }
    if (camera.position.distanceTo(targetPosRef.current) < 0.015) {
      camera.position.copy(targetPosRef.current);
      targetPosRef.current = null;
    }
  });

  return null;
};
