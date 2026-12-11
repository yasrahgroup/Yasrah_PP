import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Warehouse, Package, Layers3, Grid3x3, PackageCheck, RefreshCw, Search, ArrowLeftRight, TrendingUp, BarChart3 } from 'lucide-react';
import { jobCardsApi, packingApi, rawMaterialsApi, reportsApi, type StockAvailabilityItem } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Modal } from '../../../shared/components/ui/Modal';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

type InventoryTab = 'overview' | 'glass-stock' | 'finished-goods' | 'racks';

export function InventoryPage({ defaultTab = 'overview' }: { defaultTab?: InventoryTab }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const tabParam = searchParams.get('tab');
  const activeTab: InventoryTab =
    tabParam === 'finished-goods'
      ? 'finished-goods'
      : tabParam === 'racks'
      ? 'racks'
      : tabParam === 'glass-stock'
      ? 'glass-stock'
      : defaultTab;

  const [search, setSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<StockAvailabilityItem | null>(null);
  const [moveType, setMoveType] = useState<'ADJUSTMENT' | 'RETURN' | 'TRANSFER'>('ADJUSTMENT');
  const [moveQty, setMoveQty] = useState('1');
  const [moveNotes, setMoveNotes] = useState('');

  const { data: availability, isLoading: stockLoading, isError: stockError, refetch: refetchStock } = useQuery({
    queryKey: ['inventory-availability'],
    queryFn: () => rawMaterialsApi.getAvailability(),
  });

  const { data: materials } = useQuery({
    queryKey: ['raw-materials-catalog'],
    queryFn: () => rawMaterialsApi.list(),
  });

  const { data: summary, isLoading: summaryLoading, refetch: refetchSummary } = useQuery({
    queryKey: ['production-summary'],
    queryFn: () => reportsApi.getProductionSummary(),
    enabled: activeTab === 'finished-goods' || activeTab === 'overview',
  });

  const { data: jobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
    enabled: activeTab === 'racks',
  });

  const [selectedRackJobCard, setSelectedRackJobCard] = useState<string>('');
  const effectiveRackJobCard = selectedRackJobCard || jobCards?.[0]?.id || '';

  const { data: packingBatches, isLoading: batchesLoading } = useQuery({
    queryKey: ['packing-batches-rack', effectiveRackJobCard],
    queryFn: () => (effectiveRackJobCard ? packingApi.listBatches(effectiveRackJobCard) : Promise.resolve([])),
    enabled: activeTab === 'racks' && !!effectiveRackJobCard,
  });

  const movementMutation = useMutation({
    mutationFn: () => {
      if (!adjustTarget) throw new Error('No material selected');
      const qty = Number(moveQty);
      if (!qty || qty <= 0) throw new Error('Quantity must be positive');
      return rawMaterialsApi.createMovement({
        material_id: adjustTarget.material_id,
        movement_type: moveType,
        quantity: qty,
        notes: moveNotes.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Stock Updated', 'Inventory movement recorded');
      void queryClient.invalidateQueries({ queryKey: ['inventory-availability'] });
      void queryClient.invalidateQueries({ queryKey: ['raw-materials-availability'] });
      setAdjustTarget(null);
      setMoveNotes('');
    },
    onError: (err: unknown) => {
      toast.error('Update Failed', getApiErrorMessage(err, 'Could not record stock movement'));
    },
  });

  const materialTypeById = useMemo(() => {
    const map = new Map<string, string>();
    (materials || []).forEach((m) => map.set(m.id, m.material_type));
    return map;
  }, [materials]);

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (availability || []).filter((item) => {
      if (activeTab === 'glass-stock') {
        const mType = (materialTypeById.get(item.material_id) || '').toUpperCase();
        const isGlass = mType.includes('GLASS') || item.material_name.toLowerCase().includes('glass');
        if (!isGlass) return false;
      }
      if (!q) return true;
      return item.material_code.toLowerCase().includes(q) || item.material_name.toLowerCase().includes(q);
    });
  }, [availability, activeTab, materialTypeById, search]);

  const finishedOrders = useMemo(
    () => (summary?.orders || []).filter((o) => o.status === 'COMPLETED' || o.progress_pct >= 100),
    [summary]
  );

  const rackSummary = useMemo(() => {
    const groups = new Map<string, { rack_no: string; total_qty: number; batches: number; last_packed: string }>();
    (packingBatches || []).forEach((b) => {
      const existing = groups.get(b.rack_no) || { rack_no: b.rack_no, total_qty: 0, batches: 0, last_packed: b.packed_at };
      existing.total_qty += b.packed_qty;
      existing.batches += 1;
      if (b.packed_at > existing.last_packed) existing.last_packed = b.packed_at;
      groups.set(b.rack_no, existing);
    });
    return Array.from(groups.values());
  }, [packingBatches]);

  const inventoryChartData = useMemo(() => {
    if (!availability) return [];
    const reorderNeeded = availability.filter((item) => item.reorder_needed).length;
    const lowStock = availability.filter((item) => item.low_stock && !item.reorder_needed).length;
    const healthy = availability.length - lowStock - reorderNeeded;

    return [
      { name: 'Healthy', value: healthy, color: 'var(--color-status-success-icon)' },
      { name: 'Low Stock', value: lowStock, color: 'var(--color-status-warning-icon)' },
      { name: 'Reorder Needed', value: reorderNeeded, color: 'var(--color-status-danger-icon)' },
    ];
  }, [availability]);

  const topMaterialsChart = useMemo(() => {
    if (!availability) return [];
    return [...availability]
      .sort((a, b) => b.total_on_hand - a.total_on_hand)
      .slice(0, 8)
      .map(item => ({
        name: item.material_code,
        onHand: item.total_on_hand,
        available: item.total_available,
        reserved: item.total_reserved,
      }));
  }, [availability]);

  const switchTab = (tab: InventoryTab) => {
    if (tab === 'overview') setSearchParams({});
    else setSearchParams({ tab });
  };

  return (
    <div className="space-y-[var(--space-6)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-[var(--space-4)] pb-[var(--space-4)] border-b border-[var(--color-border-subtle)]">
        <div>
          <h1 className="text-display-md text-[var(--color-text-primary)] flex items-center gap-[var(--space-2)]">
            <Warehouse className="w-7 h-7 text-[var(--color-brand-primary)]" aria-hidden="true" />
            Inventory &amp; Warehouse
          </h1>
          <div className="flex flex-wrap gap-[var(--space-2)] mt-[var(--space-3)]">
            {(
              [
                { id: 'overview', label: 'All Inventory', icon: Package },
                { id: 'glass-stock', label: 'Glass Stock', icon: Layers3 },
                { id: 'finished-goods', label: 'Finished Goods', icon: PackageCheck },
                { id: 'racks', label: 'Rack Management', icon: Grid3x3 },
              ] as const
            ).map((t) => (
              <Button
                key={t.id}
                type="button"
                size="sm"
                variant={activeTab === t.id ? 'primary' : 'outline'}
                leftIcon={<t.icon className="w-icon-sm h-icon-sm" />}
                onClick={() => switchTab(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={<RefreshCw className="w-icon-sm h-icon-sm" />}
          onClick={() => {
            void refetchStock();
            void refetchSummary();
          }}
        >
          Refresh
        </Button>
      </div>

      {(activeTab === 'overview' || activeTab === 'glass-stock') && (
        <>
          {/* Inventory Overview Charts */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-[var(--space-6)]">
              {/* Stock Status Distribution */}
              <div className="card">
                <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-[var(--space-4)] flex items-center gap-[var(--space-2)]">
                  <BarChart3 className="w-4 h-4 text-[var(--color-brand-primary)]" />
                  Stock Status Distribution
                </h2>
                {stockLoading ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    Loading stock status…
                  </div>
                ) : stockError ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-status-danger-text)]">
                    Could not load inventory status.
                  </div>
                ) : inventoryChartData.every((entry) => entry.value === 0) ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    No inventory data available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={250}>
                    <RechartsPieChart>
                      <Pie
                        data={inventoryChartData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {inventoryChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-bg-surface)',
                          border: '1px solid var(--color-border-subtle)',
                          borderRadius: 'var(--radius-md)',
                        }}
                      />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Top Materials by Stock */}
              <div className="card">
                <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-[var(--space-4)] flex items-center gap-[var(--space-2)]">
                  <TrendingUp className="w-4 h-4 text-[var(--color-brand-primary)]" />
                  Top Materials by Stock Level
                </h2>
                {stockLoading ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    Loading stock levels…
                  </div>
                ) : stockError ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-status-danger-text)]">
                    Could not load stock levels.
                  </div>
                ) : topMaterialsChart.length === 0 ? (
                  <div className="h-[250px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    No stock levels available.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={topMaterialsChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                      <XAxis dataKey="name" stroke="var(--color-text-secondary)" fontSize={11} angle={-45} textAnchor="end" height={60} />
                      <YAxis stroke="var(--color-text-secondary)" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-bg-surface)',
                          border: '1px solid var(--color-border-subtle)',
                          borderRadius: 'var(--radius-md)',
                        }}
                      />
                      <Legend />
                      <Bar dataKey="onHand" name="On Hand" fill="var(--color-brand-primary)" />
                      <Bar dataKey="available" name="Available" fill="var(--color-status-success-icon)" />
                      <Bar dataKey="reserved" name="Reserved" fill="var(--color-status-warning-icon)" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* Stock Table */}
          <div className="card space-y-[var(--space-4)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-3)]">
              <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                {activeTab === 'glass-stock' ? 'Glass Sheets &amp; Float Stock' : 'Warehouse Stock Overview'} ({filteredStock.length})
              </h2>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code or material..."
                  className="input pl-9 text-sm"
                />
              </div>
            </div>

            {stockLoading ? (
              <TableSkeleton rows={5} columns={6} />
            ) : stockError ? (
              <p role="alert" className="py-[var(--space-10)] text-center text-[var(--color-status-danger-text)]">
                Could not load inventory. Try refreshing.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-body-sm">
                  <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline border-b border-[var(--color-border-subtle)]">
                    <tr>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Material</th>
                      <th className="py-3 px-4 text-right">On Hand</th>
                      <th className="py-3 px-4 text-right">Reserved</th>
                      <th className="py-3 px-4 text-right">Available</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {filteredStock.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-[var(--space-10)] text-center text-[var(--color-text-muted)]">
                          No stock items found
                        </td>
                      </tr>
                    ) : (
                      filteredStock.map((item) => (
                        <tr key={item.material_id} className="hover:bg-[var(--color-bg-surface-hover)]">
                          <td className="py-3 px-4 font-mono font-medium">{item.material_code}</td>
                          <td className="py-3 px-4 font-medium text-[var(--color-text-primary)]">{item.material_name}</td>
                          <td className="py-3 px-4 text-right font-mono">{item.total_on_hand} {item.unit_of_measure}</td>
                          <td className="py-3 px-4 text-right font-mono">{item.total_reserved} {item.unit_of_measure}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold">{item.total_available} {item.unit_of_measure}</td>
                          <td className="py-3 px-4">
                            <StatusBadge status={item.low_stock ? 'ON_HOLD' : 'APPROVED'} size="sm" />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              leftIcon={<ArrowLeftRight className="w-icon-sm h-icon-sm" />}
                              onClick={() => {
                                setAdjustTarget(item);
                                setMoveQty('1');
                                setMoveNotes('');
                              }}
                            >
                              Move / Adjust
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'finished-goods' && (
        <div className="card space-y-[var(--space-4)]">
          <h2 className="text-heading-sm text-[var(--color-text-primary)]">
            Finished Goods Ready for Dispatch ({finishedOrders.length})
          </h2>
          {summaryLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline border-b border-[var(--color-border-subtle)]">
                  <tr>
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Job Card</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {finishedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-[var(--space-10)] text-center text-[var(--color-text-muted)]">
                        No completed finished goods yet
                      </td>
                    </tr>
                  ) : (
                    finishedOrders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono font-medium">{o.order_no}</td>
                        <td className="py-3 px-4 font-mono">{o.job_card_no || '—'}</td>
                        <td className="py-3 px-4">{o.customer_name}</td>
                        <td className="py-3 px-4">{o.product_name}</td>
                        <td className="py-3 px-4 text-right font-mono">{o.quantity} Units</td>
                        <td className="py-3 px-4"><StatusBadge status={o.status} size="sm" /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'racks' && (
        <div className="card space-y-[var(--space-4)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-3)]">
            <h2 className="text-heading-sm text-[var(--color-text-primary)]">A-Frame &amp; Dispatch Rack Allocations</h2>
            <select
              value={effectiveRackJobCard}
              onChange={(e) => setSelectedRackJobCard(e.target.value)}
              className="input w-full sm:w-64 text-sm"
              aria-label="Select job card for rack allocation"
            >
              {(jobCards || []).map((jc) => (
                <option key={jc.id} value={jc.id}>
                  {jc.job_card_no} ({jc.status})
                </option>
              ))}
            </select>
          </div>
          {batchesLoading ? (
            <TableSkeleton rows={3} columns={4} />
          ) : rackSummary.length === 0 ? (
            <p className="py-8 text-center text-body-sm text-[var(--color-text-muted)]">
              No packing batches recorded on racks for this job card yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-4)]">
              {rackSummary.map((rack) => (
                <div key={rack.rack_no} className="p-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[var(--color-brand-primary-text)]">{rack.rack_no}</span>
                    <StatusBadge status="ACTIVE" size="sm" />
                  </div>
                  <p className="text-heading-md font-bold text-[var(--color-text-primary)]">{rack.total_qty} Units</p>
                  <p className="text-caption text-[var(--color-text-muted)]">{rack.batches} packing batch(es)</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={adjustTarget !== null}
        onClose={() => setAdjustTarget(null)}
        title="Stock Movement / Adjustment"
        description={adjustTarget ? `${adjustTarget.material_code} · ${adjustTarget.material_name}` : undefined}
        footer={
          <div className="flex justify-end gap-[var(--space-2)]">
            <Button type="button" variant="secondary" onClick={() => setAdjustTarget(null)}>Cancel</Button>
            <Button type="button" variant="primary" loading={movementMutation.isPending} onClick={() => movementMutation.mutate()}>
              Save Movement
            </Button>
          </div>
        }
      >
        <div className="space-y-[var(--space-4)]">
          <div className="grid grid-cols-2 gap-[var(--space-4)]">
            <div>
              <label htmlFor="inv-move-type" className="label">Movement Type</label>
              <select id="inv-move-type" className="input" value={moveType} onChange={(e) => setMoveType(e.target.value as typeof moveType)}>
                <option value="ADJUSTMENT">Adjustment</option>
                <option value="RETURN">Return to Stock</option>
                <option value="TRANSFER">Warehouse Transfer</option>
              </select>
            </div>
            <div>
              <label htmlFor="inv-move-qty" className="label">Quantity ({adjustTarget?.unit_of_measure})</label>
              <input id="inv-move-qty" type="number" min="1" step="any" className="input" value={moveQty} onChange={(e) => setMoveQty(e.target.value)} />
            </div>
          </div>
          <div>
            <label htmlFor="inv-move-notes" className="label">Notes</label>
            <textarea id="inv-move-notes" rows={3} className="input" value={moveNotes} onChange={(e) => setMoveNotes(e.target.value)} placeholder="Reason for adjustment or transfer..." />
          </div>
        </div>
      </Modal>
    </div>
  );
}
