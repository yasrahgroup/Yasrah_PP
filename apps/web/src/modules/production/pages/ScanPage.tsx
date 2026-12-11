import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import type { ScanAction, ScanLookupResponse, ScanRequest, ScanResponse, JobCardResponse } from '@yasrah/api-client';
import { workCentersApi, scansApi, jobCardsApi } from '../../../shared/api/endpoints';
import { QRScanner, ManualQRInput } from '../../../shared/components/QRScanner';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { QuantityInput } from '../../../shared/components/QuantityInput';
import { CopyButton } from '../../../shared/components/CopyButton';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { offlineQueue } from '../../../shared/utilities/offlineQueue';
import { useAuth } from '../../../platform/authentication/auth-context';
import { usePermissions } from '../../../platform/authorization/PermissionContext';
import { canAccessPath } from '../../../platform/authorization/path-permissions';
import { hasModulePermission } from '../../../platform/authorization/permissions';
import {
  CheckCircle,
  XCircle,
  Camera,
  Wifi,
  WifiOff,
  Loader2,
  RefreshCw,
  FileText,
  AlertTriangle,
  History,
  Sparkles,
} from 'lucide-react';

interface ScanResultState {
  success: boolean;
  message: string;
  data?: ScanResponse;
}

const MANUFACTURING_STAGES = [
  { code: 'CUTTING', label: 'Cutting', step: 3 },
  { code: 'EDGE_GRINDING', label: 'Grinding', step: 4 },
  { code: 'TEMPERING', label: 'Tempering', step: 5 },
  { code: 'IGU_ASSEMBLY', label: 'Assembly', step: 6 },
  { code: 'QUALITY_CONTROL', label: 'QC', step: 7 },
  { code: 'PACKING', label: 'Packing', step: 8 },
] as const;

export function ScanPage() {
  const navigate = useNavigate();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { checkModulePermission } = usePermissions();
  const [searchParams] = useSearchParams();
  const stationFromUrl = searchParams.get('station') || '';

  const [action, setAction] = useState<ScanAction>('START');
  const [scannedToken, setScannedToken] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<string>(stationFromUrl);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queueCount, setQueueCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [jobCardInfo, setJobCardInfo] = useState<ScanLookupResponse | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanResultState | null>(null);
  const [showRecentJobCards, setShowRecentJobCards] = useState(false);

  const [closeFormData, setCloseFormData] = useState({
    completed_qty: 0,
    rejected_qty: 0,
    breakage_qty: 0,
    batch_no: '',
    comments: '',
  });
  const [closeErrors, setCloseErrors] = useState<Record<string, string>>({});
  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  useEffect(() => {
    if (stationFromUrl) {
      setSelectedStation(stationFromUrl);
    }
  }, [stationFromUrl]);

  // Fetch recent job cards for quick access
  const { data: recentJobCards = [] } = useQuery({
    queryKey: ['recent-job-cards-quick-scan'],
    queryFn: () => jobCardsApi.list('IN_PRODUCTION'),
    staleTime: 60_000,
  });

  const syncOfflineScans = useCallback(async (forceOnline = false) => {
    if (!forceOnline && !isOnlineRef.current) return;

    try {
      setIsSyncing(true);
      const readyScans = await offlineQueue.getReadyScans();
      if (readyScans.length === 0) {
        setIsSyncing(false);
        return;
      }

      let deadLettered = 0;
      for (const scan of readyScans) {
        try {
          await scansApi.submit({
            qr_token: scan.qr_token,
            station_code: scan.station_code,
            action: scan.action,
            completed_qty: scan.completed_qty,
            rejected_qty: scan.rejected_qty,
            breakage_qty: scan.breakage_qty,
            batch_no: scan.batch_no,
            comments: scan.comments,
          });
          await offlineQueue.removeScan(scan.id);
        } catch {
          const res = await offlineQueue.recordFailure(scan.id, scan.retryCount);
          if (res.deadLetter) deadLettered += 1;
        }
      }

      const remainingCount = await offlineQueue.getQueueCount();
      setQueueCount(remainingCount);

      if (remainingCount === 0) {
        toast.success('Sync Complete', 'All offline scans synced to manufacturing ledger');
      } else if (deadLettered > 0) {
        toast.error('Sync Alert', `${deadLettered} scan(s) exceeded retry limit`);
      } else {
        toast.warning('Sync Partial', `${remainingCount} scans awaiting sync`);
      }

      void queryClient.invalidateQueries({ queryKey: ['job-card'] });
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
    } catch {
      toast.error('Sync Error', 'Could not sync offline scans');
    } finally {
      setIsSyncing(false);
    }
  }, [toast, queryClient]);

  useEffect(() => {
    void offlineQueue.init().then(() => offlineQueue.getQueueCount().then(setQueueCount));

    const handleOnline = () => {
      setIsOnline(true);
      toast.info('Connection Restored', 'Syncing offline shop-floor scans...');
      void syncOfflineScans(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast.warning('Offline Mode', 'Scans will be stored locally and synced when connection returns');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [toast, syncOfflineScans]);

  const { data: workCenters } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });

  const scanMutation = useMutation({
    mutationFn: async (data: ScanRequest) => {
      if (!isOnlineRef.current) {
        await offlineQueue.addScan(data);
        const count = await offlineQueue.getQueueCount();
        return { queued: true as const, count };
      }
      const response = await scansApi.submit(data);
      return { queued: false as const, response };
    },
    onSuccess: (result) => {
      if (!result.queued) {
        setScanResult({ success: true, message: 'Scan recorded successfully', data: result.response });
        toast.success('Scan Accepted', `${result.response.job_card_no} · ${result.response.stage}`);
        setScannedToken(null);
        setJobCardInfo(null);
        setCloseFormData({ completed_qty: 0, rejected_qty: 0, breakage_qty: 0, batch_no: '', comments: '' });
        void queryClient.invalidateQueries({ queryKey: ['job-card'] });
        void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
      } else {
        setQueueCount(result.count);
        setScanResult({ success: true, message: `Scan stored offline (${result.count} queued)` });
        toast.info('Scan Queued', `${result.count} scans queued locally`);
      }
    },
    onError: (error: unknown) => {
      const msg = getApiErrorMessage(error, 'Scan operation failed');
      setScanResult({ success: false, message: msg });
      toast.error('Scan Failed', msg);
    },
  });

  useEffect(() => {
    if (!scannedToken) {
      setIsLookingUp(false);
      setLookupError(null);
      return;
    }

    let isCancelled = false;
    setIsLookingUp(true);
    setLookupError(null);

    const timer = setTimeout(() => {
      scansApi
        .lookup(scannedToken, selectedStation || undefined)
        .then((data) => {
          if (isCancelled) return;
          setJobCardInfo(data);
          if (data.suggested_action === 'START' || data.suggested_action === 'CLOSE') {
            setAction(data.suggested_action);
          }
          if (!selectedStation && data.current_step?.work_center_code) {
            setSelectedStation(data.current_step.work_center_code);
          }
          const plannedQty = data.current_step?.planned_qty;
          if (plannedQty) {
            setCloseFormData((prev) =>
              prev.completed_qty > 0 ? prev : { ...prev, completed_qty: plannedQty }
            );
          }
        })
        .catch((err: unknown) => {
          if (isCancelled) return;
          setJobCardInfo(null);
          if (isOnlineRef.current) {
            const msg = getApiErrorMessage(err, 'Could not load job card details');
            setLookupError(msg);
            toast.error('Lookup Failed', msg);
          }
        })
        .finally(() => {
          if (!isCancelled) setIsLookingUp(false);
        });
    }, 250);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [scannedToken, selectedStation, toast]);

  const handleScan = (token: string) => {
    setScannedToken(token);
    setScanResult(null);
  };

  const handleSelectRecentJobCard = (jc: JobCardResponse) => {
    if (jc.qr_token) {
      setScannedToken(jc.qr_token);
      setScanResult(null);
      setShowRecentJobCards(false);
      toast.info('Job Card Loaded', jc.job_card_no);
    } else {
      toast.warning('No QR Token', `Job card ${jc.job_card_no} does not have an active QR token.`);
    }
  };

  const handleAutoFillPlanned = () => {
    const planned = jobCardInfo?.current_step?.planned_qty || 1;
    setCloseFormData((prev) => ({
      ...prev,
      completed_qty: planned,
      rejected_qty: 0,
      breakage_qty: 0,
    }));
    setCloseErrors({});
    toast.info('Planned Qty Filled', `${planned} PCS auto-filled`);
  };

  const handleSubmit = useCallback(() => {
    if (!scannedToken || !selectedStation) {
      setScanResult({ success: false, message: 'Please scan a QR code and select a work station' });
      return;
    }

    const payload: ScanRequest = {
      qr_token: scannedToken,
      station_code: selectedStation,
      action,
    };

    if (action === 'CLOSE') {
      const errors: Record<string, string> = {};
      if (!closeFormData.completed_qty || closeFormData.completed_qty <= 0) {
        errors.completed_qty = 'Completed quantity is required and must be > 0';
      }
      if (Object.keys(errors).length > 0) {
        setCloseErrors(errors);
        return;
      }
      setCloseErrors({});

      payload.completed_qty = closeFormData.completed_qty;
      payload.rejected_qty = closeFormData.rejected_qty;
      payload.breakage_qty = closeFormData.breakage_qty;
      payload.batch_no = closeFormData.batch_no || undefined;
      payload.comments = closeFormData.comments || undefined;
    }

    scanMutation.mutate(payload);
  }, [scannedToken, selectedStation, action, closeFormData, scanMutation]);

  const handleCloseChange = (field: 'completed_qty' | 'rejected_qty' | 'breakage_qty', value: number) => {
    setCloseFormData((prev) => ({ ...prev, [field]: value }));
    if (closeErrors[field]) {
      setCloseErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Enter' && target instanceof HTMLInputElement && target.type === 'number') {
          e.preventDefault();
          handleSubmit();
        }
        return;
      }

      switch (e.key) {
        case '1':
          e.preventDefault();
          setAction('START');
          setScanResult(null);
          break;
        case '2':
          e.preventDefault();
          setAction('CLOSE');
          setScanResult(null);
          break;
        case 'Enter':
          e.preventDefault();
          handleSubmit();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit]);

  const canCutting = canAccessPath('/scan?station=WC-CUT-01', user?.role, user?.username, checkModulePermission);
  const canGrinding = canAccessPath('/scan?station=WC-EDG-01', user?.role, user?.username, checkModulePermission);
  const canTempering = canAccessPath('/scan?station=WC-TMP-01', user?.role, user?.username, checkModulePermission);
  const canAssembly = canAccessPath('/scan?station=WC-IGU-01', user?.role, user?.username, checkModulePermission);
  const hasFullProduction = hasModulePermission(user?.role, 'production:execute', user?.username);

  const availableStations = (workCenters?.filter((wc) => wc.active) || []).filter((wc) => {
    if (hasFullProduction) return true;
    if (wc.code === 'WC-CUT-01') return canCutting;
    if (wc.code === 'WC-EDG-01') return canGrinding;
    if (wc.code === 'WC-TMP-01') return canTempering;
    if (wc.code === 'WC-IGU-01') return canAssembly;
    return false;
  });

  useEffect(() => {
    if (availableStations.length > 0) {
      if (!selectedStation || !availableStations.some((wc) => wc.code === selectedStation)) {
        setSelectedStation(availableStations[0].code);
      }
    }
  }, [availableStations, selectedStation]);

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-12">
      {/* Shop-Floor Header with High-Contrast Online/Offline Telemetry */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-xs font-bold uppercase tracking-wider font-mono">
              MES Terminal
            </span>
            <span className="text-xs text-slate-400">Touch & QR Station</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Shop-Floor Production Scan</h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {queueCount > 0 && (
            <button
              type="button"
              onClick={() => syncOfflineScans(true)}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-xl text-xs font-semibold text-amber-800 shadow-sm transition active:scale-95"
              title="Click to manually sync offline scans"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-700 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{queueCount} Scans Queued</span>
              <span className="underline font-bold text-amber-900">Sync</span>
            </button>
          )}

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-sm ${
              isOnline
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-300 text-rose-800'
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-600 animate-pulse" />
                <span>Station Online</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-rose-600" />
                <span>Offline (Local Queue Active)</span>
              </>
            )}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<History className="w-4 h-4" />}
            onClick={() => setShowRecentJobCards(!showRecentJobCards)}
          >
            Recent Job Cards
          </Button>
        </div>
      </div>

      {/* Offline Alert Banner */}
      {!isOnline && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <strong className="text-amber-900">Terminal is operating in offline mode.</strong>
            <p className="text-amber-700 text-xs mt-0.5">
              Production scans and quantity confirmations are safely written to the local indexed storage and will automatically synchronize with the central manufacturing server as soon as connection is re-established.
            </p>
          </div>
        </div>
      )}

      {/* Recent Job Cards Quick Access Drawer */}
      {showRecentJobCards && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-inner space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <History className="w-4 h-4 text-blue-600" />
              <span>Recent In-Production Job Cards (Touch to Load)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowRecentJobCards(false)}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium"
            >
              Close
            </button>
          </div>

          {recentJobCards.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center">No active job cards found.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {recentJobCards.slice(0, 9).map((jc) => (
                <button
                  key={jc.id}
                  type="button"
                  onClick={() => handleSelectRecentJobCard(jc)}
                  className="flex flex-col items-start p-3 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl text-left shadow-sm transition active:scale-95 group"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-mono font-bold text-sm text-slate-900 group-hover:text-blue-700">
                      {jc.job_card_no}
                    </span>
                    <StatusBadge status={jc.status} size="sm" />
                  </div>
                  <span className="text-xs text-slate-500 mt-1 truncate w-full">
                    Status: <strong className="text-slate-700">{jc.status || 'IN_PROGRESS'}</strong>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 1: Action Selector (Large 60px Touch Targets for Operator Gloves) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Step 1 · Choose Operation Action
          </span>
          <span className="text-xs text-slate-400 font-mono hidden sm:inline">Shortcuts: [1] Start · [2] Close</span>
        </div>

        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Scan action">
          <button
            type="button"
            onClick={() => {
              setAction('START');
              setScanResult(null);
            }}
            role="radio"
            aria-checked={action === 'START'}
            className={`min-h-[58px] flex items-center justify-center gap-3 py-3 px-5 rounded-xl border-2 font-bold transition-all shadow-sm active:scale-95 ${
              action === 'START'
                ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <CheckCircle className={`w-6 h-6 ${action === 'START' ? 'text-blue-600' : 'text-slate-400'}`} />
            <div className="text-left">
              <div className="text-base font-bold">Start Operation</div>
              <div className="text-xs font-normal text-slate-500">Record check-in & run timer</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setAction('CLOSE');
              setScanResult(null);
            }}
            role="radio"
            aria-checked={action === 'CLOSE'}
            className={`min-h-[58px] flex items-center justify-center gap-3 py-3 px-5 rounded-xl border-2 font-bold transition-all shadow-sm active:scale-95 ${
              action === 'CLOSE'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <XCircle className={`w-6 h-6 ${action === 'CLOSE' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <div className="text-left">
              <div className="text-base font-bold">Close Operation</div>
              <div className="text-xs font-normal text-slate-500">Log yields, scrap & completion</div>
            </div>
          </button>
        </div>
      </div>

      {/* Step 2: Work Station Selector (Touch Chips & Dropdown) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Step 2 · Work Station Assignment
          </span>
          {selectedStation && (
            <span className="text-xs font-mono font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
              Active: {selectedStation}
            </span>
          )}
        </div>

        {/* Quick Touch Station Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {availableStations.slice(0, 8).map((wc) => {
            const isSelected = selectedStation === wc.code;
            return (
              <button
                key={wc.id}
                type="button"
                onClick={() => setSelectedStation(wc.code)}
                className={`min-h-[46px] p-2.5 rounded-xl border text-left transition-all active:scale-95 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="font-mono font-bold text-xs truncate">{wc.code}</div>
                <div className={`text-[11px] truncate ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                  {wc.name}
                </div>
              </button>
            );
          })}
        </div>

        {availableStations.length > 8 && (
          <div className="pt-2">
            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose another work station...</option>
              {availableStations.map((wc) => (
                <option key={wc.id} value={wc.code}>
                  {wc.code} - {wc.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Step 3: Fast QR Scanning & Manual Input */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Step 3 · Scan Job Card QR Code</h2>
          </div>
          <span className="text-xs text-slate-400">Camera / Barcode Scanner Support</span>
        </div>

        <QRScanner onScan={handleScan} disabled={!selectedStation} />
        <ManualQRInput onScan={handleScan} disabled={!selectedStation} />

        {scannedToken && (
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl">
            <div className="flex items-center justify-between gap-2 text-blue-900 mb-1.5">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>QR Token Captured</span>
              </div>
              <CopyButton text={scannedToken} label="Copy Token" />
            </div>
            <p className="font-mono text-xs text-blue-800 break-all bg-white p-2 rounded border border-blue-100">
              {scannedToken}
            </p>
          </div>
        )}
      </div>

      {/* Loading state for Job Card Lookup */}
      {isLookingUp && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-center gap-3 text-sm text-slate-600 shadow-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Validating job card credentials and current routing stage...</span>
        </div>
      )}

      {/* Lookup Error Banner */}
      {lookupError && !isLookingUp && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-800 flex items-start gap-3 shadow-sm">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">Job Card Lookup Failed</div>
            <div className="text-xs mt-0.5">{lookupError}</div>
          </div>
        </div>
      )}

      {/* Clear Production Status Display & Stage Lifecycle Strip */}
      {jobCardInfo && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Job Card Verified</div>
              <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">{jobCardInfo.job_card_no}</div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={jobCardInfo.status} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate(`/job-cards`)}
                leftIcon={<FileText className="w-3.5 h-3.5" />}
              >
                View Job Card
              </Button>
            </div>
          </div>

          {/* 10-Step Stage Progression Strip */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Manufacturing Routing Lifecycle
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-xs">
              {MANUFACTURING_STAGES.map((stg) => {
                const currentStageCode = (jobCardInfo.current_step?.stage || jobCardInfo.stage || '').toUpperCase();
                const isCurrent = currentStageCode.includes(stg.code) || currentStageCode.includes(stg.label.toUpperCase());
                return (
                  <div
                    key={stg.code}
                    className={`p-2 rounded-xl border transition-all ${
                      isCurrent
                        ? 'bg-blue-600 border-blue-700 text-white font-bold shadow-md scale-105'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] opacity-75">Step {stg.step}</div>
                    <div className="truncate font-semibold">{stg.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl text-xs">
            <div>
              <dt className="text-slate-400 font-medium">Order Number</dt>
              <dd className="font-mono font-bold text-slate-800 mt-0.5">{jobCardInfo.order_no || 'None'}</dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium">Planned Qty</dt>
              <dd className="font-bold text-slate-800 mt-0.5">
                {jobCardInfo.current_step?.planned_qty ?? '—'} PCS
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium">Target Station</dt>
              <dd className="font-mono text-slate-800 mt-0.5">
                {jobCardInfo.current_step?.work_center_code || selectedStation || 'Auto'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 font-medium">Suggested Action</dt>
              <dd className="font-bold text-blue-700 mt-0.5">{jobCardInfo.suggested_action || action}</dd>
            </div>
          </dl>
        </div>
      )}

      {/* Step 4 (For CLOSE): Minimal Data Entry with Touch Steppers & Auto-Fill */}
      {action === 'CLOSE' && scannedToken && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Step 4 · Confirm Quantity & Yields</h2>
              <p className="text-xs text-slate-500">Touch +1, +5 or auto-fill planned yield for fast logging</p>
            </div>

            {jobCardInfo?.current_step?.planned_qty && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Sparkles className="w-3.5 h-3.5 text-blue-600" />}
                onClick={handleAutoFillPlanned}
              >
                Auto-fill Planned ({jobCardInfo.current_step.planned_qty} PCS)
              </Button>
            )}
          </div>

          <div className="space-y-4">
            <QuantityInput
              label="Completed Good Quantity"
              unit="PCS"
              value={closeFormData.completed_qty}
              onChange={(v) => handleCloseChange('completed_qty', v)}
              required
              min={1}
              max={jobCardInfo?.current_step?.planned_qty ? jobCardInfo.current_step.planned_qty * 2 : 1000}
              error={closeErrors.completed_qty}
              touchControls={true}
              quickSteps={[1, 5, 10]}
            />

            <div className="grid gap-4 sm:grid-cols-2 pt-2">
              <QuantityInput
                label="Rejected Qty (NCR)"
                unit="PCS"
                value={closeFormData.rejected_qty}
                onChange={(v) => handleCloseChange('rejected_qty', v)}
                min={0}
                touchControls={true}
                quickSteps={[1, 2, 5]}
              />
              <QuantityInput
                label="Breakage Qty (Scrap)"
                unit="PCS"
                value={closeFormData.breakage_qty}
                onChange={(v) => handleCloseChange('breakage_qty', v)}
                min={0}
                touchControls={true}
                quickSteps={[1, 2, 5]}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 pt-2">
              <div>
                <label htmlFor="batch_no" className="block text-xs font-semibold text-slate-700 mb-1">
                  Batch / Lot Number (Optional)
                </label>
                <input
                  id="batch_no"
                  type="text"
                  value={closeFormData.batch_no}
                  onChange={(e) => setCloseFormData((prev) => ({ ...prev, batch_no: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                  placeholder="e.g. LOT-2026-B1"
                />
              </div>

              <div>
                <label htmlFor="comments" className="block text-xs font-semibold text-slate-700 mb-1">
                  Operator Notes (Optional)
                </label>
                <input
                  id="comments"
                  type="text"
                  value={closeFormData.comments}
                  onChange={(e) => setCloseFormData((prev) => ({ ...prev, comments: e.target.value }))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                  placeholder="e.g. Clean edge cut verified"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Scan Result Feedback Banner */}
      {scanResult && (
        <div
          className={`p-4 rounded-2xl border shadow-sm flex items-start gap-3 ${
            scanResult.success ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
          role="alert"
          aria-live="polite"
        >
          {scanResult.success ? (
            <CheckCircle className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="text-sm">
            <div className="font-bold">{scanResult.success ? 'Operation Recorded' : 'Operation Failed'}</div>
            <div className="mt-0.5">{scanResult.message}</div>
            {scanResult.data && (
              <div className="mt-2 text-xs font-mono text-emerald-800 space-y-0.5">
                <div>Job Card: {scanResult.data.job_card_no}</div>
                <div>Stage: {scanResult.data.stage} · {scanResult.data.status}</div>
                <div>Server Time: {format(new Date(scanResult.data.server_time), 'MMM d, yyyy HH:mm:ss')}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Primary Touch Submission Action (60px Height) */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          disabled={!scannedToken || !selectedStation || scanMutation.isPending}
          onClick={handleSubmit}
          className={`w-full sm:w-auto min-w-[280px] min-h-[56px] px-8 rounded-2xl font-bold text-lg text-white shadow-lg transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-3 ${
            action === 'START' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          {scanMutation.isPending ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : action === 'START' ? (
            <CheckCircle className="w-6 h-6" />
          ) : (
            <XCircle className="w-6 h-6" />
          )}
          <span>{action === 'START' ? 'Submit Start Scan' : 'Submit Close & Complete'}</span>
        </button>
      </div>
    </div>
  );
}
