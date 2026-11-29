import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ClipboardList, RefreshCw, Send } from 'lucide-react';
import { shiftHandoversApi, workCentersApi, type ShiftHandoverCreate } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

const today = new Date().toISOString().slice(0, 10);
const EMPTY_HANDOVER: ShiftHandoverCreate = {
  shift_date: today,
  shift_name: 'Day shift',
  from_shift: 'Day shift',
  to_shift: 'Night shift',
  outgoing_notes: '',
  incoming_notes: '',
  open_issues: '',
  safety_notes: '',
};

function displayDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ShiftHandoverPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ShiftHandoverCreate>(EMPTY_HANDOVER);
  const handoversQuery = useQuery({
    queryKey: ['shift-handovers'],
    queryFn: () => shiftHandoversApi.list(),
  });
  const workCentersQuery = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });
  const createMutation = useMutation({
    mutationFn: () => shiftHandoversApi.create({
      ...form,
      work_center_id: form.work_center_id || undefined,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['shift-handovers'] });
      toast.success('Handover recorded', 'The incoming shift can now review the notes and open issues.');
      setForm({ ...EMPTY_HANDOVER, shift_date: new Date().toISOString().slice(0, 10) });
    },
    onError: (error: unknown) =>
      toast.error('Handover not saved', getApiErrorMessage(error, 'Could not record this shift handover.')),
  });

  const handovers = handoversQuery.data || [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-[var(--color-brand-primary-text)]"><ArrowLeftRight className="h-4 w-4" /> SHIFT OPERATIONS</div>
          <h1 className="text-display-md">Shift handover</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">Capture operating notes, open issues, and safety details for the next crew.</p>
        </div>
        <Button type="button" variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void handoversQuery.refetch()}>Refresh</Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Handovers recorded</p><p className="mt-1 text-display-sm">{handovers.length}</p></div>
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Today</p><p className="mt-1 text-display-sm">{handovers.filter((item) => item.shift_date.slice(0, 10) === today).length}</p></div>
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Open issues noted</p><p className="mt-1 text-display-sm text-[var(--color-status-warning-text)]">{handovers.filter((item) => item.open_issues?.trim()).length}</p></div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(330px,0.8fr)_minmax(0,1.5fr)]">
        <form className="card space-y-4" onSubmit={(event) => { event.preventDefault(); createMutation.mutate(); }}>
          <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-[var(--color-brand-primary-text)]" /><h2 className="text-heading-sm">New handover</h2></div>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Date<input className="input mt-1" type="date" required value={form.shift_date} onChange={(event) => setForm((current) => ({ ...current, shift_date: event.target.value }))} /></label>
            <label className="label">Shift name<input className="input mt-1" required value={form.shift_name} onChange={(event) => setForm((current) => ({ ...current, shift_name: event.target.value }))} /></label>
            <label className="label">From shift<select className="input mt-1" value={form.from_shift} onChange={(event) => setForm((current) => ({ ...current, from_shift: event.target.value }))}><option>Day shift</option><option>Evening shift</option><option>Night shift</option></select></label>
            <label className="label">To shift<select className="input mt-1" value={form.to_shift} onChange={(event) => setForm((current) => ({ ...current, to_shift: event.target.value }))}><option>Day shift</option><option>Evening shift</option><option>Night shift</option></select></label>
          </div>
          <label className="label">Work center (optional)<select className="input mt-1" value={form.work_center_id || ''} onChange={(event) => setForm((current) => ({ ...current, work_center_id: event.target.value || undefined }))}><option value="">All work centers</option>{(workCentersQuery.data || []).map((center) => <option key={center.id} value={center.id}>{center.code} · {center.name}</option>)}</select></label>
          <label className="label">Outgoing notes<textarea className="input mt-1" rows={3} value={form.outgoing_notes} onChange={(event) => setForm((current) => ({ ...current, outgoing_notes: event.target.value }))} placeholder="Production status, completed work, priorities…" /></label>
          <label className="label">Incoming shift priorities<textarea className="input mt-1" rows={3} value={form.incoming_notes} onChange={(event) => setForm((current) => ({ ...current, incoming_notes: event.target.value }))} placeholder="What should the next crew focus on?" /></label>
          <label className="label">Open issues<textarea className="input mt-1" rows={2} value={form.open_issues} onChange={(event) => setForm((current) => ({ ...current, open_issues: event.target.value }))} placeholder="Issues requiring follow-up…" /></label>
          <label className="label">Safety notes<textarea className="input mt-1" rows={2} value={form.safety_notes} onChange={(event) => setForm((current) => ({ ...current, safety_notes: event.target.value }))} placeholder="Safety observations or reminders…" /></label>
          <Button type="submit" fullWidth loading={createMutation.isPending} leftIcon={<Send className="h-4 w-4" />}>Record handover</Button>
        </form>

        <section className="card min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-heading-sm">Recent handovers</h2><p className="mt-1 text-sm text-[var(--color-text-secondary)]">Latest shift notes across the shop floor.</p></div><span className="badge-info">{handovers.length} total</span></div>
          {handoversQuery.isLoading ? <TableSkeleton rows={4} columns={4} /> : handoversQuery.error ? (
            <div className="rounded-md border border-[var(--color-status-danger-border)] p-4 text-sm" role="alert">
              <p>{getApiErrorMessage(handoversQuery.error, 'Could not load shift handovers.')}</p>
              <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => void handoversQuery.refetch()}>Retry</Button>
            </div>
          ) : handovers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--color-border-default)] p-10 text-center"><ClipboardList className="mx-auto mb-2 h-8 w-8 text-[var(--color-text-muted)]" /><p className="font-semibold">No handovers yet</p><p className="mt-1 text-sm text-[var(--color-text-muted)]">Your submitted shift notes will appear here.</p></div>
          ) : (
            <div className="space-y-3">
              {handovers.map((handover) => {
                const center = workCentersQuery.data?.find((item) => item.id === handover.work_center_id);
                return (
                  <article key={handover.id} className="rounded-lg border border-[var(--color-border-subtle)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><h3 className="font-semibold">{handover.shift_name}</h3><p className="mt-1 text-sm text-[var(--color-text-secondary)]">{displayDate(handover.shift_date)} · {handover.from_shift} <span aria-hidden="true">→</span> {handover.to_shift}</p></div>
                      <span className="badge-neutral">{center?.code || (handover.work_center_id ? 'Work center' : 'All centers')}</span>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <Note label="Outgoing notes" value={handover.outgoing_notes} />
                      <Note label="Incoming priorities" value={handover.incoming_notes} />
                      <Note label="Open issues" value={handover.open_issues} warn />
                      <Note label="Safety notes" value={handover.safety_notes} warn />
                    </div>
                    <p className="mt-3 text-xs text-[var(--color-text-muted)]">Handed over by {handover.handed_over_by || 'operator'} · {new Date(handover.created_at).toLocaleString()}</p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Note({ label, value, warn = false }: { label: string; value?: string; warn?: boolean }) {
  return <div className="min-w-0"><p className={`text-xs font-semibold uppercase tracking-wide ${warn ? 'text-[var(--color-status-warning-text)]' : 'text-[var(--color-text-muted)]'}`}>{label}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--color-text-primary)]">{value?.trim() || '—'}</p></div>;
}
