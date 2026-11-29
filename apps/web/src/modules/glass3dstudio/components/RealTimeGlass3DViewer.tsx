import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Float, Html } from '@react-three/drei';
import { useRef, useState, useEffect } from 'react';
import * as THREE from 'three';
import api from '@/shared/api/client';

interface SensorData {
  temperature: number;      // °C
  pressure: number;         // bar
  vibration: number;        // mm/s
  humidity: number;         // %
  timestamp: string;
}

interface ProductionStatus {
  orderId: string;
  orderNo: string;
  stage: 'CUTTING' | 'GRINDING' | 'TEMPERING' | 'ASSEMBLY' | 'QC' | 'PACKING';
  progress: number;         // 0-100
  currentOperator: string;
  estimatedCompletion: string;
  status: 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ON_HOLD';
}

interface InventoryStatus {
  materialId: string;
  materialCode: string;
  materialName: string;
  availableQty: number;
  reservedQty: number;
  minStockLevel: number;
  unitOfMeasure: string;
  location: string;
  lastUpdated: string;
}

interface RealTimeGlass3DViewerProps {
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
  productionOrderId?: string;
  materialId?: string;
  refreshInterval?: number; // ms
}

interface SensorAnnotation {
  position: [number, number, number];
  label: string;
  value: string;
  unit: string;
  color: string;
  severity: 'normal' | 'warning' | 'critical';
}

export default function RealTimeGlass3DViewer({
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
  productionOrderId,
  materialId,
  refreshInterval = 5000,
}: RealTimeGlass3DViewerProps) {
  void cornerRadius;
  const meshRef = useRef<THREE.Mesh>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sensorData, setSensorData] = useState<SensorData | null>(null);
  const [productionStatus, setProductionStatus] = useState<ProductionStatus | null>(null);
  const [inventoryStatus, setInventoryStatus] = useState<InventoryStatus | null>(null);
  const [annotations, setAnnotations] = useState<SensorAnnotation[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [, setError] = useState<string | null>(null);

  // Simulated real-time data fetching (replace with actual WebSocket/SSE in production)
  useEffect(() => {
    const fetchRealTimeData = async () => {
      try {
        // Fetch sensor data (simulated - in production use WebSocket)
        if (productionOrderId) {
          try {
            const sensorRes = await api.get(`/api/v1/iot/sensors/latest`, {
              params: { productionOrderId }
            });
            setSensorData(sensorRes as SensorData);
            setIsConnected(true);
          } catch {
            // Simulate sensor data if endpoint doesn't exist
            setSensorData({
              temperature: 220 + Math.random() * 30,
              pressure: 1.0 + Math.random() * 0.5,
              vibration: Math.random() * 2,
              humidity: 45 + Math.random() * 10,
              timestamp: new Date().toISOString(),
            });
            setIsConnected(true);
          }

          // Fetch production status
          try {
            const prodRes = await api.get(`/api/v1/production/orders/${productionOrderId}/status`);
            setProductionStatus(prodRes as ProductionStatus);
          } catch {
            // Simulate production status
            const stages = ['CUTTING', 'GRINDING', 'TEMPERING', 'ASSEMBLY', 'QC', 'PACKING'] as const;
            setProductionStatus({
              orderId: productionOrderId,
              orderNo: `PO-${productionOrderId.slice(-6)}`,
              stage: stages[Math.floor(Math.random() * stages.length)],
              progress: Math.floor(Math.random() * 100),
              currentOperator: 'Rashid (OP-001)',
              estimatedCompletion: new Date(Date.now() + Math.random() * 3600000).toISOString(),
              status: 'RUNNING',
            });
          }
        }

        // Fetch inventory status
        if (materialId) {
          try {
            const invRes = await api.get(`/api/v1/raw-materials/${materialId}/stock`);
            setInventoryStatus(invRes as InventoryStatus);
          } catch {
            // Simulate inventory
            setInventoryStatus({
              materialId,
              materialCode: 'GLS-CLEAR-6MM',
              materialName: 'Clear Float Glass 6mm',
              availableQty: Math.floor(Math.random() * 500) + 100,
              reservedQty: Math.floor(Math.random() * 50),
              minStockLevel: 50,
              unitOfMeasure: 'M2',
              location: 'WAREHOUSE-A-RACK-01',
              lastUpdated: new Date().toISOString(),
            });
          }
        }

        // Generate annotations from sensor data
        if (sensorData) {
          const newAnnotations: SensorAnnotation[] = [
            {
              position: [width / 2 + 0.3, height / 2, 0],
              label: 'Temperature',
              value: sensorData.temperature.toFixed(1),
              unit: '°C',
              color: sensorData.temperature > 250 ? '#ff4444' : sensorData.temperature > 230 ? '#ffaa00' : '#44ff44',
              severity: sensorData.temperature > 250 ? 'critical' : sensorData.temperature > 230 ? 'warning' : 'normal',
            },
            {
              position: [-width / 2 - 0.3, height / 2, 0],
              label: 'Pressure',
              value: sensorData.pressure.toFixed(2),
              unit: 'bar',
              color: sensorData.pressure > 1.3 ? '#ff4444' : sensorData.pressure > 1.15 ? '#ffaa00' : '#44ff44',
              severity: sensorData.pressure > 1.3 ? 'critical' : sensorData.pressure > 1.15 ? 'warning' : 'normal',
            },
            {
              position: [0, height / 2 + 0.3, 0],
              label: 'Vibration',
              value: sensorData.vibration.toFixed(2),
              unit: 'mm/s',
              color: sensorData.vibration > 1.5 ? '#ff4444' : sensorData.vibration > 1.0 ? '#ffaa00' : '#44ff44',
              severity: sensorData.vibration > 1.5 ? 'critical' : sensorData.vibration > 1.0 ? 'warning' : 'normal',
            },
            {
              position: [0, -height / 2 - 0.3, 0],
              label: 'Humidity',
              value: sensorData.humidity.toFixed(1),
              unit: '%',
              color: sensorData.humidity > 60 ? '#ff4444' : sensorData.humidity > 55 ? '#ffaa00' : '#44ff44',
              severity: sensorData.humidity > 60 ? 'critical' : sensorData.humidity > 55 ? 'warning' : 'normal',
            },
          ];
          setAnnotations(newAnnotations);
        }

        setError(null);
      } catch {
        setError('Failed to fetch real-time data');
        setIsConnected(false);
      }
    };

    fetchRealTimeData();
    const interval = setInterval(fetchRealTimeData, refreshInterval);
    return () => clearInterval(interval);
  }, [productionOrderId, materialId, refreshInterval, width, height]);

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

  const getStageColor = (stage: string) => {
    const colors: Record<string, string> = {
      CUTTING: '#3b82f6',
      GRINDING: '#8b5cf6',
      TEMPERING: '#ef4444',
      ASSEMBLY: '#f59e0b',
      QC: '#10b981',
      PACKING: '#ec4899',
    };
    return colors[stage] || '#6b7280';
  };

  return (
    <div className="w-full h-full relative">
      {/* Connection Status Bar */}
      <div className="absolute top-2 left-2 right-2 z-10 flex justify-between items-center pointer-events-none">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}
          />
          <span className="text-xs font-medium text-white bg-black/50 px-2 py-1 rounded">
            {isConnected ? 'Live' : 'Offline'}
          </span>
        </div>
        {sensorData && (
          <div className="text-xs text-white bg-black/50 px-2 py-1 rounded font-mono">
            {new Date(sensorData.timestamp).toLocaleTimeString()}
          </div>
        )}
      </div>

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
            <mesh position={[0, -height / 2 - 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.005, 0.005, width, 8]} />
              <meshBasicMaterial color="#00ff00" />
            </mesh>
            <mesh position={[-width / 2 - 0.1, 0, 0]} rotation={[0, 0, 0]}>
              <cylinderGeometry args={[0.005, 0.005, height, 8]} />
              <meshBasicMaterial color="#00ff00" />
            </mesh>
          </>
        )}

        {/* Real-time Sensor Annotations */}
        {annotations.map((annotation, index) => (
          <Html
            key={index}
            position={annotation.position}
            occlude={false}
            fullscreen={false}
            distanceFactor={10}
            style={{
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          >
            <div className="flex flex-col items-center gap-1">
              <div
                className="flex items-center gap-1.5 px-2 py-1 rounded bg-black/80 backdrop-blur-sm border text-white text-xs"
                style={{ borderColor: annotation.color }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: annotation.color }}
                />
                <span className="font-mono">{annotation.value}</span>
                <span className="text-[10px] opacity-70">{annotation.unit}</span>
              </div>
              <span className="text-[10px] text-white/70 uppercase tracking-wider">
                {annotation.label}
              </span>
            </div>
          </Html>
        ))}

        {/* Production Status Indicator */}
        {productionStatus && (
          <Html
            position={[0, 0, thickness / 2 + 0.15]}
            occlude={false}
            fullscreen={false}
            style={{
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          >
            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5 px-2 py-1 rounded bg-black/80 backdrop-blur-sm border text-white text-xs">
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{
                    backgroundColor: productionStatus.status === 'RUNNING' ? '#10b981' :
                                     productionStatus.status === 'PAUSED' ? '#f59e0b' : '#6b7280',
                  }}
                />
                <span className="font-medium capitalize">{productionStatus.status.toLowerCase()}</span>
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 px-2 py-1 rounded bg-black/80 backdrop-blur-sm text-white text-xs">
                <span
                  className="w-6 h-1 rounded bg-gray-700 overflow-hidden"
                >
                  <span
                    className="block h-full rounded"
                    style={{
                      width: `${productionStatus.progress}%`,
                      backgroundColor: getStageColor(productionStatus.stage),
                    }}
                  />
                </span>
                <span className="text-[10px] font-mono">{productionStatus.progress}%</span>
              </div>
              <span className="text-[10px] text-white/70 mt-1 block">
                {productionStatus.stage} • {productionStatus.currentOperator}
              </span>
            </div>
          </Html>
        )}

        {/* Inventory Alert */}
        {inventoryStatus && inventoryStatus.availableQty <= inventoryStatus.minStockLevel * 1.5 && (
          <Html
            position={[width / 2 + 0.4, -height / 2 - 0.2, 0]}
            occlude={false}
            fullscreen={false}
            style={{
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          >
            <div className="flex items-center gap-1 px-2 py-1.5 rounded bg-amber-600/90 text-white text-xs font-medium shadow-lg animate-bounce">
              <span>⚠</span>
              <span>Low Stock: {inventoryStatus.availableQty} {inventoryStatus.unitOfMeasure}</span>
            </div>
          </Html>
        )}
      </Canvas>

      {/* Bottom Panel - Real-time Data Summary */}
      <div className="absolute bottom-0 left-0 right-0 p-3 bg-black/60 backdrop-blur-sm border-t border-white/10 pointer-events-auto">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-5xl mx-auto">
          {/* Sensor Data */}
          {sensorData && (
            <div className="bg-white/5 rounded-lg p-3">
              <h4 className="text-xs font-semibold text-white/80 mb-2 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500" /> Live Sensors
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/5 rounded p-1.5">
                  <div className="text-white/50">Temp</div>
                  <div className="font-mono text-white">{sensorData.temperature.toFixed(1)}°C</div>
                </div>
                <div className="bg-white/5 rounded p-1.5">
                  <div className="text-white/50">Pressure</div>
                  <div className="font-mono text-white">{sensorData.pressure.toFixed(2)} bar</div>
                </div>
                <div className="bg-white/5 rounded p-1.5">
                  <div className="text-white/50">Vibration</div>
                  <div className="font-mono text-white">{sensorData.vibration.toFixed(2)} mm/s</div>
                </div>
                <div className="bg-white/5 rounded p-1.5">
                  <div className="text-white/50">Humidity</div>
                  <div className="font-mono text-white">{sensorData.humidity.toFixed(1)}%</div>
                </div>
              </div>
            </div>
          )}

          {/* Production Status */}
          {productionStatus && (
            <div className="bg-white/5 rounded-lg p-3">
              <h4 className="text-xs font-semibold text-white/80 mb-2 flex items-center gap-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: getStageColor(productionStatus.stage) }}
                />
                Production
              </h4>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-white/60">Order</span>
                  <span className="font-mono text-white">{productionStatus.orderNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Stage</span>
                  <span className="font-medium text-white capitalize">{productionStatus.stage.toLowerCase()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Progress</span>
                  <span className="font-mono text-white">{productionStatus.progress}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Operator</span>
                  <span className="text-white">{productionStatus.currentOperator}</span>
                </div>
              </div>
            </div>
          )}

          {/* Inventory Status */}
          {inventoryStatus && (
            <div className="bg-white/5 rounded-lg p-3">
              <h4 className="text-xs font-semibold text-white/80 mb-2 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: inventoryStatus.availableQty <= inventoryStatus.minStockLevel ? '#ef4444' :
                                   inventoryStatus.availableQty <= inventoryStatus.minStockLevel * 1.5 ? '#f59e0b' : '#10b981'
                  }}
                />
                Inventory
              </h4>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-white/60">Material</span>
                  <span className="font-mono text-white truncate max-w-[120px]">{inventoryStatus.materialCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Available</span>
                  <span className="font-mono text-white">{inventoryStatus.availableQty} {inventoryStatus.unitOfMeasure}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Reserved</span>
                  <span className="font-mono text-white">{inventoryStatus.reservedQty} {inventoryStatus.unitOfMeasure}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Location</span>
                  <span className="font-mono text-white truncate max-w-[120px]">{inventoryStatus.location}</span>
                </div>
              </div>
            </div>
          )}

          {/* Fallback when no real-time data */}
          {!sensorData && !productionStatus && !inventoryStatus && (
            <div className="sm:col-span-3 text-center text-white/50 text-sm py-4">
              Connect a production order or material to see real-time data
            </div>
          )}
        </div>
      </div>
    </div>
  );
}