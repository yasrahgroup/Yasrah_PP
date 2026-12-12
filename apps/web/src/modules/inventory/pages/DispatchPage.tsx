import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck, Plus, CheckCircle2 } from 'lucide-react';
import { customersApi, dispatchApi, projectsApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

export function DispatchPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    customerId: '',
    projectId: '',
    vehicleNo: '',
    driverName: '',
    driverPhone: '',
    deliveryAddress: '',
    description: 'Tempered Glass Rack Delivery',
    rackNo: 'RACK-A1',
    quantity: 10,
    areaM2: 15,
  });

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['dispatch-notes'],
    queryFn: () => dispatchApi.list(),
  });
  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.list(),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      dispatchApi.create({
        customerId: form.customerId || undefined,
        projectId: form.projectId || undefined,
        vehicleNo: form.vehicleNo,
        driverName: form.driverName,
        driverPhone: form.driverPhone,
        deliveryAddress: form.deliveryAddress,
        items: [
          {
            rackNo: form.rackNo,
            description: form.description,
            quantity: Number(form.quantity),
            areaM2: Number(form.areaM2),
          },
        ],
      }),
    onSuccess: (note) => {
      toast.success('Dispatch Note Created', note.dispatchNo);
      void queryClient.invalidateQueries({ queryKey: ['dispatch-notes'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create dispatch note')),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      dispatchApi.updateStatus(id, { status, receivedBy: status === 'DELIVERED' ? 'Site Supervisor' : undefined }),
    onSuccess: () => {
      toast.success('Updated', 'Dispatch status updated');
      void queryClient.invalidateQueries({ queryKey: ['dispatch-notes'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to update status')),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Truck className="w-6 h-6 text-blue-600" />
          Dispatch & Delivery Notes
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Create dispatch notes from packed racks, assign vehicles/drivers, and confirm Proof of Delivery (POD).
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h2 className="font-semibold text-slate-900">New Dispatch Note</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
            <option value="">Select Customer...</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="border border-slate-300 rounded-lg px-3 py-2 text-sm" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
            <option value="">Select Project...</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Vehicle No" value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })} />
          <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Driver Name" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} />
          <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Delivery Address" value={form.deliveryAddress} onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })} />
          <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Rack No" value={form.rackNo} onChange={(e) => setForm({ ...form, rackNo: e.target.value })} />
          <input className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2" placeholder="Item Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex gap-2">
            <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-1/2" placeholder="Qty" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
            <input type="number" className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-1/2" placeholder="Area m²" value={form.areaM2} onChange={(e) => setForm({ ...form, areaM2: Number(e.target.value) })} />
          </div>
        </div>
        <Button onClick={() => createMutation.mutate()} loading={createMutation.isPending} leftIcon={<Plus className="w-4 h-4" />}>
          Create Dispatch Note
        </Button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Dispatch No</th>
              <th className="px-4 py-3">Vehicle / Driver</th>
              <th className="px-4 py-3">Qty / Area</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Loading dispatch notes...</td></tr>
            ) : notes.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No dispatch notes created yet.</td></tr>
            ) : notes.map((n: { id: string; dispatchNo?: string; vehicleNo?: string; driverName?: string; totalQty?: number; totalAreaM2?: number; status: string }) => (
              <tr key={n.id}>
                <td className="px-4 py-3 font-medium">{n.dispatchNo}</td>
                <td className="px-4 py-3">{n.vehicleNo || '-'} {n.driverName ? `(${n.driverName})` : ''}</td>
                <td className="px-4 py-3">{n.totalQty} pcs / {Number(n.totalAreaM2 || 0).toFixed(2)} m²</td>
                <td className="px-4 py-3"><StatusBadge status={n.status} /></td>
                <td className="px-4 py-3 flex gap-2">
                  {n.status === 'DRAFT' && (
                    <Button size="sm" variant="secondary" onClick={() => updateStatusMutation.mutate({ id: n.id, status: 'DISPATCHED' })}>
                      Dispatch
                    </Button>
                  )}
                  {n.status === 'DISPATCHED' && (
                    <Button size="sm" variant="success" leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />} onClick={() => updateStatusMutation.mutate({ id: n.id, status: 'DELIVERED' })}>
                      Confirm POD
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
