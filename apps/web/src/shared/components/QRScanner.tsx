import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import { Camera, CameraOff, CheckCircle, AlertCircle, RefreshCw, Clock } from 'lucide-react';
import { Button } from './ui/Button';

interface QRScannerProps {
  onScan: (qrToken: string) => void;
  onError?: (error: string) => void;
  disabled?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_EXTRACT_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function QRScanner({ onScan, onError, disabled }: QRScannerProps) {
  const rawId = useId();
  const readerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [cameraActive, setCameraActive] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isCoolingDown, setIsCoolingDown] = useState(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const mountedRef = useRef(true);
  const lastScanTime = useRef<number>(0);

  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  onScanRef.current = onScan;
  onErrorRef.current = onError;

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
      } catch {
        // Ignore stop errors when camera was not active
      }
      scannerRef.current = null;
    }
    if (mountedRef.current) {
      setIsScanning(false);
    }
  }, []);

  const startScanner = useCallback(async (deviceId?: string) => {
    if (disabled || !mountedRef.current) return;

    await stopScanner();
    setScanError(null);

    try {
      const availableCameras = await Html5Qrcode.getCameras().catch(() => []);
      if (!mountedRef.current) return;
      setCameras(availableCameras);

      const targetDevice =
        deviceId ||
        selectedCameraId ||
        availableCameras.find((c) => /back|rear|environment/i.test(c.label))?.id ||
        availableCameras[0]?.id;

      if (targetDevice && !selectedCameraId) {
        setSelectedCameraId(targetDevice);
      }

      const scanner = new Html5Qrcode(readerId);
      scannerRef.current = scanner;

      const cameraConfig: string | MediaTrackConstraints = targetDevice
        ? targetDevice
        : { facingMode: 'environment' };

      await scanner.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        (decodedText: string) => {
          const now = Date.now();
          if (now - lastScanTime.current < 2000) {
            setIsCoolingDown(true);
            return;
          }
          lastScanTime.current = now;
          setIsCoolingDown(true);
          setTimeout(() => {
            if (mountedRef.current) setIsCoolingDown(false);
          }, 2000);

          const match = decodedText.trim().match(UUID_EXTRACT_REGEX);
          if (!match || !UUID_REGEX.test(match[0])) {
            const msg = 'Scanned QR code does not contain a valid job card token.';
            setScanError(msg);
            onErrorRef.current?.(msg);
            return;
          }

          const qrToken = match[0];
          setLastScanned(qrToken);
          setScanError(null);
          onScanRef.current(qrToken);
        },
        () => {
          // Normal frame misses when no QR is in view
        }
      );

      if (mountedRef.current) {
        setIsScanning(true);
      } else {
        await stopScanner();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const rawMsg = err instanceof Error ? err.message : 'Failed to start camera';
      const isPermissionDenied = /permission|denied|notallowederror|not allowed/i.test(rawMsg);
      const errorMsg = isPermissionDenied
        ? 'Camera access denied. Allow camera permissions in your browser site settings and retry, or enter the token manually below.'
        : `Could not start camera: ${rawMsg}`;
      setScanError(errorMsg);
      setCameraActive(false);
      onErrorRef.current?.(errorMsg);
    }
  }, [disabled, readerId, selectedCameraId, stopScanner]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void stopScanner();
    };
  }, [stopScanner]);

  useEffect(() => {
    if (disabled && cameraActive) {
      setCameraActive(false);
      void stopScanner();
    }
  }, [disabled, cameraActive, stopScanner]);

  useEffect(() => {
    if (lastScanned) {
      const timer = setTimeout(() => setLastScanned(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [lastScanned]);

  const handleToggleCamera = () => {
    if (cameraActive) {
      setCameraActive(false);
      void stopScanner();
    } else {
      setCameraActive(true);
      void startScanner();
    }
  };

  if (disabled) {
    return (
      <div className="bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] rounded-lg p-6 text-center">
        <Camera className="w-10 h-10 text-[var(--color-text-muted)] mx-auto mb-2" aria-hidden="true" />
        <p className="text-body-sm text-[var(--color-text-secondary)]">Select a work station to enable scanning</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={cameraActive ? 'secondary' : 'primary'}
          size="sm"
          leftIcon={cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
          onClick={handleToggleCamera}
        >
          {cameraActive ? 'Stop Camera' : 'Start Camera'}
        </Button>

        {cameras.length > 1 && cameraActive && (
          <div className="flex items-center gap-2">
            <label htmlFor={`${readerId}-camera`} className="sr-only">
              Select camera
            </label>
            <select
              id={`${readerId}-camera`}
              value={selectedCameraId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCameraId(nextId);
                void startScanner(nextId);
              }}
              className="input py-1.5 text-caption w-auto"
            >
              {cameras.map((cam, idx) => (
                <option key={cam.id} value={cam.id}>
                  {cam.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {cameraActive && (
        <div
          id={readerId}
          className="w-full max-w-md aspect-[4/3] sm:aspect-square mx-auto bg-[var(--color-neutral-900)] rounded-lg overflow-hidden border border-[var(--color-border-default)]"
        />
      )}

      {isCoolingDown && isScanning && (
        <div
          className="p-2.5 bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-lg flex items-center gap-2 text-[var(--color-status-info-text)] text-caption"
          role="status"
        >
          <Clock className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
          <span>Scanning… please wait before next scan</span>
        </div>
      )}

      {scanError && (
        <div
          className="p-3 bg-[var(--color-status-danger-bg)] border border-[var(--color-status-danger-border)] rounded-lg flex items-center gap-2 text-[var(--color-status-danger-text)]"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <span className="text-body-sm flex-1">{scanError}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => {
              setScanError(null);
              setCameraActive(true);
              void startScanner();
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {lastScanned && (
        <div className="p-3 bg-[var(--color-status-success-bg)] border border-[var(--color-status-success-border)] rounded-lg flex items-center gap-2 text-[var(--color-status-success-text)]">
          <CheckCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <span className="font-mono text-caption truncate flex-1">{lastScanned}</span>
        </div>
      )}
    </div>
  );
}

const JOB_CARD_NO_REGEX = /^JC-\d{4}-\d+$/i;

export function ManualQRInput({ onScan, disabled }: { onScan: (token: string) => void; disabled?: boolean }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) return;
    if (!UUID_REGEX.test(trimmed) && !JOB_CARD_NO_REGEX.test(trimmed)) {
      setError('Enter a valid job card QR token (UUID) or job card number (e.g. JC-2026-1048)');
      return;
    }
    setError(null);
    onScan(trimmed);
    setToken('');
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-1.5">
      <div className="flex gap-2">
        <input
          type="text"
          value={token}
          onChange={(e) => {
            setToken(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Enter job card QR token or number (e.g. JC-2026-1048)"
          data-manual-qr-input="true"
          className={`input flex-1 font-mono text-body-sm ${error ? 'input-error' : ''}`}
          disabled={disabled}
          aria-label="Manual QR token"
          aria-invalid={!!error}
        />
        <Button type="submit" variant="primary" disabled={disabled || !token.trim()}>
          Load Token
        </Button>
      </div>
      {error && (
        <p className="text-caption text-[var(--color-status-danger-text)]" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
