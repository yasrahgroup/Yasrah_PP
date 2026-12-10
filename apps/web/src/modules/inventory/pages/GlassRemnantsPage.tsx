import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Scissors,
  QrCode,
  PackagePlus,
  BookmarkCheck,
  Recycle,
  Trash2,
  Search,
  BarChart3,
  Layers,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { glassRemnantsApi, inventoryExtApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { Button } from '../../../shared/components/ui/Button';
import { Modal } from '../../../shared/components/ui/Modal';
import { PermissionGate } from '../../../platform/authorization/PermissionGate';

type RemnantTab = 'stock' | 'matcher' | 'yield';

interface GlassRemnantRecord {
  id: string;
  remnantCode: string;
  qrPayload: string;
  glassType: string;
  thicknessMm: number;
  widthMm: number;
  heightMm: number;
  areaM2: number;
  status: 'IDENTIFIED' | 'REGISTERED' | 'RESERVED' | 'REUSED' | 'SCRAPPED';
  rackCode?: string | null;
  location: string;
  batchNo?: string | null;
  reservedBy?: string | null;
  reservedForOrderId?: string | null;
  reservedForJobId?: string | null;
  reusedAreaM2?: number | null;
  scrappedReason?: string | null;
  unitCostPerM2: number;
  estimatedValue: number;
  notes?: string | null;
  createdBy: string;
  createdAt: string;
}

interface RemnantMatch {
  remnant: GlassRemnantRecord;
  rotated: boolean;
  wasteAreaM2: number;
  fitUtilizationPct: number;
}

const STATUS_BADGE: Record<string, string> = {
  IDENTIFIED: 'badge-warning',
  REGISTERED: 'badge-success',
  RESERVED: 'badge-info',
  REUSED: 'badge-primary',
  SCRAPPED: 'badge-danger',
};

export function GlassRemnantsPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<RemnantTab>('stock');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedQr, setSelectedQr] = useState<GlassRemnantRecord | null>(null);
  const [registerTarget, setRegisterTarget] = useState<GlassRemnantRecord | null>(null);
  const [reserveTarget, setReserveTarget] = useState<GlassRemnantRecord | null>(null);
  const [reuseTarget, setReuseTarget] = useState<GlassRemnantRecord | null>(null);
  const [scrapTarget, setScrapTarget] = useState<GlassRemnantRecord | null>(null);

  const [newForm, setNewForm] = useState({
    glassType: '6mm Clear Float',
    thicknessMm: '6',
    widthMm: '900',
    heightMm: '1200',
    rackCode: 'REM-R1',
    location: 'REMNANT-ZONE',
    unitCostPerM2: '85',
    autoRegister: true,
    notes: '',
  });
  const [rackInput, setRackInput] = useState('REM-R1');
  const [locationInput, setLocationInput] = useState('REMNANT-ZONE');
  const [jobRefInput, setJobRefInput] = useState('');
  const [usedAreaInput, setUsedAreaInput] = useState('');
  const [scrapReasonInput, setScrapReasonInput] = useState('');

  const [matchForm, setMatchForm] = useState({
    glassType: '',
    thicknessMm: '6',
    requiredWidthMm: '600',
    requiredHeightMm: '900',
    allowRotation: true,
  });
  const [matchResults, setMatchResults] = useState<RemnantMatch[] | null>(null);

  const { data: remnants = [], isLoading } = useQuery<GlassRemnantRecord[]>({
    queryKey: ['glass-remnants', statusFilter],
    queryFn: () => glassRemnantsApi.list(statusFilter ? { status: statusFilter } : undefined),
  });

  const { data: yieldReport } = useQuery({
    queryKey: ['glass-remnants-yield'],
    queryFn: () => glassRemnantsApi.getYieldReport(),
  });

  const { data: racks = [] } = useQuery({
    queryKey: ['inventory-racks'],
    queryFn: () => inventoryExtApi.listRacks(),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['glass-remnants'] });
    void queryClient.invalidateQueries({ queryKey: ['glass-remnants-yield'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory-racks'] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      glassRemnantsApi.create({
        glassType: newForm.glassType.trim(),
        thicknessMm: Number(newForm.thicknessMm),
        widthMm: Number(newForm.widthMm),
        heightMm: Number(newForm.heightMm),
        rackCode: newForm.rackCode.trim() || undefined,
        location: newForm.location.trim() || 'REMNANT-ZONE',
        unitCostPerM2: Number(newForm.unitCostPerM2) || 85,
        autoRegister: newForm.autoRegister,
        notes: newForm.notes.trim() || undefined,
      }),
    onSuccess: (created) => {
      invalidateAll();
      setCreateOpen(false);
      toast.success('Glass remnant recorded', `${created.remnantCode} (${created.widthMm} × ${created.heightMm} mm)`);
    },
    onError: (err) => toast.error('Create failed', getApiErrorMessage(err, 'Could not create glass remnant')),
  });

  const registerMutation = useMutation({
    mutationFn: () =>
      glassRemnantsApi.register(registerTarget!.id, {
        rackCode: rackInput.trim() || 'REM-R1',
        location: locationInput.trim() || 'REMNANT-ZONE',
      }),
    onSuccess: (res) => {
      invalidateAll();
      setRegisterTarget(null);
      toast.success('Remnant registered to stock', `${res.remnantCode} assigned to rack ${res.rackCode}`);
    },
    onError: (err) => toast.error('Registration failed', getApiErrorMessage(err, 'Could not register remnant')),
  });

  const reserveMutation = useMutation({
    mutationFn: () =>
      glassRemnantsApi.reserve(reserveTarget!.id, {
        notes: jobRefInput.trim() || 'Reserved for production job',
      }),
    onSuccess: (res) => {
      invalidateAll();
      setReserveTarget(null);
      setJobRefInput('');
      toast.success('Remnant reserved', `${res.remnantCode} is now reserved`);
    },
    onError: (err) => toast.error('Reservation failed', getApiErrorMessage(err, 'Could not reserve remnant')),
  });

  const releaseMutation = useMutation({
    mutationFn: (id: string) => glassRemnantsApi.release(id, 'Released back to available remnant stock'),
    onSuccess: (res) => {
      invalidateAll();
      toast.success('Reservation released', `${res.remnantCode} returned to registered stock`);
    },
    onError: (err) => toast.error('Release failed', getApiErrorMessage(err, 'Could not release reservation')),
  });

  const reuseMutation = useMutation({
    mutationFn: () =>
      glassRemnantsApi.reuse(reuseTarget!.id, {
        usedAreaM2: usedAreaInput ? Number(usedAreaInput) : undefined,
        notes: jobRefInput.trim() || 'Consumed in cutting job',
      }),
    onSuccess: (res) => {
      invalidateAll();
      setReuseTarget(null);
      setUsedAreaInput('');
      setJobRefInput('');
      toast.success('Remnant reused', `${res.remnantCode} marked reused (${Number(res.reusedAreaM2 || res.areaM2).toFixed(2)} m²)`);
    },
    onError: (err) => toast.error('Reuse failed', getApiErrorMessage(err, 'Could not record reuse')),
  });

  const scrapMutation = useMutation({
    mutationFn: () => glassRemnantsApi.scrap(scrapTarget!.id, scrapReasonInput.trim()),
    onSuccess: (res) => {
      invalidateAll();
      setScrapTarget(null);
      setScrapReasonInput('');
      toast.success('Remnant scrapped', `${res.remnantCode} written off as scrap`);
    },
    onError: (err) => toast.error('Scrap failed', getApiErrorMessage(err, 'Could not scrap remnant')),
  });

  const matchMutation = useMutation({
    mutationFn: () =>
      glassRemnantsApi.match({
        glassType: matchForm.glassType.trim() || undefined,
        thicknessMm: matchForm.thicknessMm ? Number(matchForm.thicknessMm) : undefined,
        requiredWidthMm: Number(matchForm.requiredWidthMm),
        requiredHeightMm: Number(matchForm.requiredHeightMm),
        allowRotation: matchForm.allowRotation,
      }),
    onSuccess: (results: RemnantMatch[]) => {
      setMatchResults(results);
      if (results.length === 0) {
        toast.info('No matching remnants', 'No registered offcuts fit the requested dimensions.');
      }
    },
    onError: (err) => toast.error('Match search failed', getApiErrorMessage(err, 'Unable to match remnants')),
  });

  const filteredRemnants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return remnants;
    return remnants.filter(
      (r) =>
        r.remnantCode.toLowerCase().includes(q) ||
        r.glassType.toLowerCase().includes(q) ||
        (r.rackCode || '').toLowerCase().includes(q)
    );
  }, [remnants, search]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-[var(--color-brand-primary-text)]">
            <Scissors className="h-4 w-4" /> GLASS REMNANT LIFECYCLE
          </div>
          <h1 className="text-2xl font-bold page-title">Glass Remnants &amp; Yield Recovery</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Identify offcuts from cutting layouts, assign QR labels &amp; racks, reserve for orders, track reuse, and monitor recovered glass yield.
          </p>
        </div>
        <PermissionGate permissions="inventory:write">
          <Button type="button" leftIcon={<PackagePlus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Record Remnant
          </Button>
        </PermissionGate>
      </header>

      {yieldReport && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)]">Registered Available</div>
            <div className="mt-1 text-xl font-bold text-emerald-600">{yieldReport.registeredCount}</div>
            <div className="text-xs text-[var(--color-text-secondary)]">{Number(yieldReport.availableAreaM2 || 0).toFixed(2)} m² ready</div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)]">Reserved for Jobs</div>
            <div className="mt-1 text-xl font-bold text-blue-600">{yieldReport.reservedCount}</div>
            <div className="text-xs text-[var(--color-text-secondary)]">{Number(yieldReport.reservedAreaM2 || 0).toFixed(2)} m² allocated</div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)]">Reused Offcuts</div>
            <div className="mt-1 text-xl font-bold">{yieldReport.reusedCount}</div>
            <div className="text-xs text-[var(--color-text-secondary)]">{Number(yieldReport.reusedAreaM2 || 0).toFixed(2)} m² consumed</div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)]">Remnant Reuse Yield</div>
            <div className="mt-1 text-xl font-bold">{Number(yieldReport.reuseYieldPct || 0).toFixed(1)}%</div>
            <div className="text-xs text-[var(--color-text-secondary)]">of {Number(yieldReport.totalCapturedAreaM2 || 0).toFixed(2)} m² captured</div>
          </div>
          <div className="card-sm">
            <div className="text-xs text-[var(--color-text-muted)]">Recovered Value</div>
            <div className="mt-1 text-xl font-bold text-emerald-700">AED {Number(yieldReport.recoveredValue || 0).toLocaleString()}</div>
            <div className="text-xs text-[var(--color-text-secondary)]">Stock value: AED {Number(yieldReport.availableStockValue || 0).toLocaleString()}</div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
        {([
          ['stock', 'Remnant Stock & Lifecycle', Layers],
          ['matcher', 'Best-Fit Dimension Finder', Search],
          ['yield', 'Yield Recovery Report', BarChart3],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-[var(--color-brand-primary)] text-white'
                : 'border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="input w-64"
                placeholder="Search code, glass type, rack..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select className="input w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="IDENTIFIED">Identified (Unracked)</option>
                <option value="REGISTERED">Registered (Available)</option>
                <option value="RESERVED">Reserved</option>
                <option value="REUSED">Reused</option>
                <option value="SCRAPPED">Scrapped</option>
              </select>
            </div>
            <span className="text-xs text-[var(--color-text-muted)]">{filteredRemnants.length} remnant(s)</span>
          </div>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Remnant Code</th>
                  <th>Glass Specification</th>
                  <th>Dimensions (mm)</th>
                  <th>Area (m²)</th>
                  <th>Rack / Zone</th>
                  <th>Est. Value</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRemnants.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        type="button"
                        onClick={() => setSelectedQr(r)}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--color-brand-primary-text)] hover:underline"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {r.remnantCode}
                      </button>
                    </td>
                    <td>
                      <div className="font-medium">{r.glassType}</div>
                      <div className="text-xs text-[var(--color-text-muted)]">{r.thicknessMm} mm</div>
                    </td>
                    <td className="font-mono text-xs">{r.widthMm} × {r.heightMm}</td>
                    <td>{Number(r.areaM2).toFixed(2)} m²</td>
                    <td>
                      <span className="font-mono text-xs">{r.rackCode || 'Unassigned'}</span>
                      <div className="text-[11px] text-[var(--color-text-muted)]">{r.location}</div>
                    </td>
                    <td>AED {Number(r.estimatedValue || 0).toFixed(2)}</td>
                    <td>
                      <span className={STATUS_BADGE[r.status] || 'badge-neutral'}>{r.status}</span>
                    </td>
                    <td>
                      <PermissionGate permissions="inventory:write">
                        <div className="flex flex-wrap gap-1.5">
                          {r.status === 'IDENTIFIED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRegisterTarget(r);
                                setRackInput(r.rackCode || racks[0]?.rackCode || 'REM-R1');
                                setLocationInput(r.location || 'REMNANT-ZONE');
                              }}
                            >
                              Register Rack
                            </Button>
                          )}
                          {r.status === 'REGISTERED' && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => setReserveTarget(r)}>
                                <BookmarkCheck className="mr-1 h-3.5 w-3.5" /> Reserve
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  setReuseTarget(r);
                                  setUsedAreaInput(String(r.areaM2));
                                }}
                              >
                                <Recycle className="mr-1 h-3.5 w-3.5" /> Reuse
                              </Button>
                            </>
                          )}
                          {r.status === 'RESERVED' && (
                            <>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  setReuseTarget(r);
                                  setUsedAreaInput(String(r.areaM2));
                                }}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Confirm Reuse
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => releaseMutation.mutate(r.id)}>
                                <XCircle className="mr-1 h-3.5 w-3.5" /> Release
                              </Button>
                            </>
                          )}
                          {(r.status === 'IDENTIFIED' || r.status === 'REGISTERED' || r.status === 'RESERVED') && (
                            <Button size="sm" variant="ghost" onClick={() => setScrapTarget(r)}>
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </PermissionGate>
                    </td>
                  </tr>
                ))}
                {!isLoading && filteredRemnants.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[var(--color-text-muted)]">
                      No glass remnants found. Register usable offcuts from Cutting Optimization or click &ldquo;Record Remnant&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'matcher' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Find Best-Fit Remnant</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Check registered offcuts before cutting a new jumbo glass sheet.
            </p>
            <div>
              <label className="label">Glass Type (optional)</label>
              <input
                className="input"
                placeholder="e.g. Clear Float, Low-E"
                value={matchForm.glassType}
                onChange={(e) => setMatchForm({ ...matchForm, glassType: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Thickness (mm)</label>
              <input
                type="number"
                className="input"
                value={matchForm.thicknessMm}
                onChange={(e) => setMatchForm({ ...matchForm, thicknessMm: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Required Width (mm)</label>
                <input
                  type="number"
                  className="input"
                  value={matchForm.requiredWidthMm}
                  onChange={(e) => setMatchForm({ ...matchForm, requiredWidthMm: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Required Height (mm)</label>
                <input
                  type="number"
                  className="input"
                  value={matchForm.requiredHeightMm}
                  onChange={(e) => setMatchForm({ ...matchForm, requiredHeightMm: e.target.value })}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={matchForm.allowRotation}
                onChange={(e) => setMatchForm({ ...matchForm, allowRotation: e.target.checked })}
              />
              Allow 90° rotation
            </label>
            <Button
              type="button"
              className="w-full"
              loading={matchMutation.isPending}
              onClick={() => matchMutation.mutate()}
            >
              Find Matching Remnants
            </Button>
          </div>

          <div className="card lg:col-span-2">
            <h2 className="mb-3 text-base font-semibold">Candidate Remnants (Sorted by Minimal Waste)</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Spec</th>
                    <th>Remnant Size</th>
                    <th>Rack</th>
                    <th>Orientation</th>
                    <th>Fit Yield</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(matchResults || []).map((m) => (
                    <tr key={m.remnant.id}>
                      <td className="font-mono text-xs font-semibold">{m.remnant.remnantCode}</td>
                      <td>{m.remnant.glassType} ({m.remnant.thicknessMm} mm)</td>
                      <td className="font-mono text-xs">{m.remnant.widthMm} × {m.remnant.heightMm} mm</td>
                      <td className="font-mono text-xs">{m.remnant.rackCode || '-'}</td>
                      <td>{m.rotated ? 'Rotated 90°' : 'Direct'}</td>
                      <td className="font-semibold text-emerald-700">{Number(m.fitUtilizationPct).toFixed(1)}%</td>
                      <td>
                        <PermissionGate permissions="inventory:write">
                          <Button size="sm" variant="primary" onClick={() => setReserveTarget(m.remnant)}>
                            Reserve
                          </Button>
                        </PermissionGate>
                      </td>
                    </tr>
                  ))}
                  {matchResults && matchResults.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--color-text-muted)]">
                        No registered remnants can satisfy this cut size.
                      </td>
                    </tr>
                  )}
                  {matchResults === null && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[var(--color-text-muted)]">
                        Enter cut dimensions and click &ldquo;Find Matching Remnants&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'yield' && yieldReport && (
        <div className="card">
          <h2 className="mb-3 text-base font-semibold">Yield Recovery Breakdown by Glass Specification</h2>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Glass Specification</th>
                  <th>Thickness</th>
                  <th>Total</th>
                  <th>Available</th>
                  <th>Reserved</th>
                  <th>Reused</th>
                  <th>Scrapped</th>
                  <th>Captured Area</th>
                  <th>Reused Area</th>
                  <th>Reuse Rate</th>
                  <th>Recovered Value</th>
                </tr>
              </thead>
              <tbody>
                {(yieldReport.byGlassSpec || []).map((row: {
                  glassType: string;
                  thicknessMm: number;
                  totalCount: number;
                  availableCount: number;
                  reservedCount: number;
                  reusedCount: number;
                  scrappedCount: number;
                  totalAreaM2: number;
                  reusedAreaM2: number;
                  reuseRatePct: number;
                  recoveredValue: number;
                }) => (
                  <tr key={`${row.glassType}-${row.thicknessMm}`}>
                    <td className="font-medium">{row.glassType}</td>
                    <td>{row.thicknessMm} mm</td>
                    <td>{row.totalCount}</td>
                    <td className="text-emerald-700">{row.availableCount}</td>
                    <td className="text-blue-700">{row.reservedCount}</td>
                    <td className="font-semibold">{row.reusedCount}</td>
                    <td className="text-red-600">{row.scrappedCount}</td>
                    <td>{Number(row.totalAreaM2).toFixed(2)} m²</td>
                    <td>{Number(row.reusedAreaM2).toFixed(2)} m²</td>
                    <td className="font-semibold">{Number(row.reuseRatePct).toFixed(1)}%</td>
                    <td className="font-semibold text-emerald-700">AED {Number(row.recoveredValue).toLocaleString()}</td>
                  </tr>
                ))}
                {(!yieldReport.byGlassSpec || yieldReport.byGlassSpec.length === 0) && (
                  <tr>
                    <td colSpan={11} className="py-6 text-center text-[var(--color-text-muted)]">
                      No remnant yield data yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Record Glass Remnant">
        <div className="space-y-3">
          <div>
            <label className="label">Glass Type / Spec</label>
            <input className="input" value={newForm.glassType} onChange={(e) => setNewForm({ ...newForm, glassType: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label">Thickness (mm)</label>
              <input type="number" className="input" value={newForm.thicknessMm} onChange={(e) => setNewForm({ ...newForm, thicknessMm: e.target.value })} />
            </div>
            <div>
              <label className="label">Width (mm)</label>
              <input type="number" className="input" value={newForm.widthMm} onChange={(e) => setNewForm({ ...newForm, widthMm: e.target.value })} />
            </div>
            <div>
              <label className="label">Height (mm)</label>
              <input type="number" className="input" value={newForm.heightMm} onChange={(e) => setNewForm({ ...newForm, heightMm: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Rack Code</label>
              <input className="input" value={newForm.rackCode} onChange={(e) => setNewForm({ ...newForm, rackCode: e.target.value })} />
            </div>
            <div>
              <label className="label">Unit Cost (AED/m²)</label>
              <input type="number" className="input" value={newForm.unitCostPerM2} onChange={(e) => setNewForm({ ...newForm, unitCostPerM2: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={newForm.autoRegister} onChange={(e) => setNewForm({ ...newForm, autoRegister: e.target.checked })} />
            Register directly into rack stock
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button loading={createMutation.isPending} onClick={() => createMutation.mutate()}>Save Remnant</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!registerTarget} onClose={() => setRegisterTarget(null)} title={`Register ${registerTarget?.remnantCode || ''} to Stock`}>
        <div className="space-y-3">
          <div>
            <label className="label">Rack Code</label>
            <input className="input" value={rackInput} onChange={(e) => setRackInput(e.target.value)} placeholder="REM-R1" />
          </div>
          <div>
            <label className="label">Zone / Location</label>
            <input className="input" value={locationInput} onChange={(e) => setLocationInput(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRegisterTarget(null)}>Cancel</Button>
            <Button loading={registerMutation.isPending} onClick={() => registerMutation.mutate()}>Confirm Registration</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!reserveTarget} onClose={() => setReserveTarget(null)} title={`Reserve ${reserveTarget?.remnantCode || ''}`}>
        <div className="space-y-3">
          <div>
            <label className="label">Reservation Reference / Notes</label>
            <input className="input" value={jobRefInput} onChange={(e) => setJobRefInput(e.target.value)} placeholder="e.g. Job Card JC-1042 / SO-2026-08" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReserveTarget(null)}>Cancel</Button>
            <Button loading={reserveMutation.isPending} onClick={() => reserveMutation.mutate()}>Reserve Remnant</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!reuseTarget} onClose={() => setReuseTarget(null)} title={`Consume & Reuse ${reuseTarget?.remnantCode || ''}`}>
        <div className="space-y-3">
          <div>
            <label className="label">Reused Area (m² — max {reuseTarget ? Number(reuseTarget.areaM2).toFixed(2) : '0'})</label>
            <input type="number" step="0.01" className="input" value={usedAreaInput} onChange={(e) => setUsedAreaInput(e.target.value)} />
          </div>
          <div>
            <label className="label">Job / Order Notes</label>
            <input className="input" value={jobRefInput} onChange={(e) => setJobRefInput(e.target.value)} placeholder="Cutting job or work order reference" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReuseTarget(null)}>Cancel</Button>
            <Button loading={reuseMutation.isPending} onClick={() => reuseMutation.mutate()}>Record Reuse</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!scrapTarget} onClose={() => setScrapTarget(null)} title={`Scrap ${scrapTarget?.remnantCode || ''}`}>
        <div className="space-y-3">
          <div>
            <label className="label">Scrap / Breakage Reason</label>
            <input className="input" value={scrapReasonInput} onChange={(e) => setScrapReasonInput(e.target.value)} placeholder="Edge chip during handling" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setScrapTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={!scrapReasonInput.trim()} loading={scrapMutation.isPending} onClick={() => scrapMutation.mutate()}>Confirm Scrap</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!selectedQr} onClose={() => setSelectedQr(null)} title={`Remnant Identification Tag — ${selectedQr?.remnantCode || ''}`}>
        {selectedQr && (
          <div className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-lg font-bold">{selectedQr.remnantCode}</span>
              <span className={STATUS_BADGE[selectedQr.status] || 'badge-neutral'}>{selectedQr.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-[var(--color-text-muted)]">Spec:</span> {selectedQr.glassType}</div>
              <div><span className="text-[var(--color-text-muted)]">Thickness:</span> {selectedQr.thicknessMm} mm</div>
              <div><span className="text-[var(--color-text-muted)]">Dimensions:</span> {selectedQr.widthMm} × {selectedQr.heightMm} mm</div>
              <div><span className="text-[var(--color-text-muted)]">Area:</span> {Number(selectedQr.areaM2).toFixed(2)} m²</div>
              <div><span className="text-[var(--color-text-muted)]">Rack:</span> {selectedQr.rackCode || 'Unassigned'}</div>
              <div><span className="text-[var(--color-text-muted)]">Location:</span> {selectedQr.location}</div>
            </div>
            <div className="rounded bg-slate-900 p-3 font-mono text-xs text-emerald-300 break-all">
              {selectedQr.qrPayload}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
