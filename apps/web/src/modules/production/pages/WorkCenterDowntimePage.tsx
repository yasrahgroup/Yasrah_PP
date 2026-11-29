import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock3, RefreshCw, Wrench } from 'lucide-react';
import { workCenterDowntimeApi, workCentersApi, type WorkCenterDowntime } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

function localDateTimeValue(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function minutesFor(record: WorkCenterDowntime) {
  if (typeof record.duration_minutes === 'number') return record.duration_minutes;
  const start = new Date(record.started_at).getTime();
  const end = record.ended_at ? new Date(record.ended_at).getTime() : Date.now();
  return Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, Math.round((end - start) / 60000)) : 0;
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours ? `${hours}h ${mins}m` : `${mins}m`;
}

export function WorkCenterDowntimePage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const now = new Date();
  const [workCenterId, setWorkCenterId] = useState('');
  const [from, setFrom] = useState(new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [selectedCenter, setSelectedCenter] = useState('');
  const [reason, setReason] = useState('');
  const [startedAt, setStartedAt] = useState(localDateTimeValue());
  const [notes, setNotes] = useState('');
  const [endingId, setEndingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const queryKey = ['work-center-downtime', workCenterId, from, to];
  const workCentersQuery = useQuery({ queryKey: ['work-centers'], queryFn: () => workCentersApi.list(true) });
  const downtimeQuery = useQuery({
    queryKey,
    queryFn: () => workCenterDowntimeApi.list({
      work_center_id: workCenterId || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
  });

  const startMutation = useMutation({
    mutationFn: () => workCenterDowntimeApi.start(selectedCenter, {
      reason: reason.trim(),
      started_at: new Date(startedAt).toISOString(),
      notes: notes.trim() || undefined,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['work-center-downtime'] });
      toast.success('Downtime started', 'The work center is marked as unavailable.');
      setReason('');
      setNotes('');
      setStartedAt(localDateTimeValue());
    },
    onError: (error: unknown) =>
      toast.error('Could not start downtime', getApiErrorMessage(error, 'The downtime event was not recorded.')),
  });

  const endMutation = useMutation({
    mutationFn: (id: string) => workCenterDowntimeApi.end(id, {
      ended_at: new Date().toISOString(),
      resolution_notes: resolutionNotes.trim() || undefined,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['work-center-downtime'] });
      toast.success('Downtime ended', 'The resolution was recorded.');
      setEndingId(null);
      setResolutionNotes('');
    },
    onError: (error: unknown) =>
      toast.error('Could not end downtime', getApiErrorMessage(error, 'The downtime event remains open.')),
  });

  const records = downtimeQuery.data || [];
  const activeRecords = records.filter((record) => !record.ended_at);
  const totalMinutes = records.reduce((sum, record) => sum + minutesFor(record), 0);
  const centers = workCentersQuery.data || [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-[var(--color-status-warning-text)]"><Clock3 className="h-4 w-4" /> WORK CENTER STATUS</div>
          <h1 className="text-display-md">Downtime tracking</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">Record production interruptions, track elapsed time, and close events with a resolution.</p>
        </div>
        <Button type="button" variant="secondary" size="sm" leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void downtimeQuery.refetch()}>Refresh</Button>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Downtime events</p><p className="mt-1 text-display-sm">{records.length}</p></div>
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Currently down</p><p className={`mt-1 text-display-sm ${activeRecords.length ? 'text-[var(--color-status-danger-text)]' : 'text-[var(--color-status-success-text)]'}`}>{activeRecords.length}</p></div>
        <div className="card-sm"><p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Lost production time</p><p className="mt-1 text-display-sm text-[var(--color-status-warning-text)]">{durationLabel(totalMinutes)}</p></div>
      </section>

      <section className="card">
        <form className="grid items-end gap-3 lg:grid-cols-[1.2fr_1.2fr_1.2fr_2fr_auto]" onSubmit={(event) => { event.preventDefault(); startMutation.mutate(); }}>
          <div className="lg:col-span-5"><h2 className="text-heading-sm">Report downtime</h2><p className="mt-1 text-sm text-[var(--color-text-secondary)]">Start a downtime event for a work center.</p></div>
          <label className="label">Work center<select className="input mt-1" required value={selectedCenter} onChange={(event) => setSelectedCenter(event.target.value)}><option value="">Select a work center</option>{centers.map((center) => <option key={center.id} value={center.id}>{center.code} · {center.name}</option>)}</select></label>
          <label className="label">Started at<input className="input mt-1" type="datetime-local" required value={startedAt} onChange={(event) => setStartedAt(event.target.value)} /></label>
          <label className="label">Reason<input className="input mt-1" required value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Blade replacement" /></label>
          <label className="label">Notes<input className="input mt-1" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional details" /></label>
          <Button type="submit" loading={startMutation.isPending} leftIcon={<Wrench className="h-4 w-4" />}>Start downtime</Button>
        </form>
      </section>

      <section className="card space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="text-heading-sm">Downtime history</h2><p className="mt-1 text-sm text-[var(--color-text-secondary)]">Filter by work center and event date.</p></div>
          <div className="grid grid-cols-3 gap-2 sm:min-w-[520px]">
            <label className="label">Work center<select className="input mt-1" value={workCenterId} onChange={(event) => setWorkCenterId(event.target.value)}><option value="">All centers</option>{centers.map((center) => <option key={center.id} value={center.id}>{center.code}</option>)}</select></label>
            <label className="label">From<input className="input mt-1" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label className="label">To<input className="input mt-1" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
          </div>
        </div>
        {downtimeQuery.isLoading ? <TableSkeleton rows={5} columns={6} /> : downtimeQuery.error ? (
          <div className="rounded-md border border-[var(--color-status-danger-border)] p-4 text-sm" role="alert">
            <p>{getApiErrorMessage(downtimeQuery.error, 'Could not load downtime events.')}</p>
            <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => void downtimeQuery.refetch()}>Retry</Button>
          </div>
        ) : records.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--color-border-default)] p-10 text-center"><AlertTriangle className="mx-auto mb-2 h-8 w-8 text-[var(--color-text-muted)]" /><p className="font-semibold">No downtime events found</p><p className="mt-1 text-sm text-[var(--color-text-muted)]">Change the filters or record an interruption above.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-xs font-semibold uppercase text-[var(--color-text-secondary)]"><tr><th className="px-3 py-3">Work center</th><th className="px-3 py-3">Reason</th><th className="px-3 py-3">Started</th><th className="px-3 py-3">Ended</th><th className="px-3 py-3">Duration</th><th className="px-3 py-3">Status / action</th></tr></thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {records.map((record) => (
                  <tr key={record.id} className="align-top">
                    <td className="px-3 py-3"><p className="font-mono font-semibold">{record.work_center_code}</p><p className="text-xs text-[var(--color-text-muted)]">{record.work_center_name}</p></td>
                    <td className="px-3 py-3"><p className="font-medium">{record.reason}</p>{record.notes && <p className="mt-1 max-w-xs whitespace-pre-wrap text-xs text-[var(--color-text-muted)]">{record.notes}</p>}{record.resolution_notes && <p className="mt-1 max-w-xs text-xs text-[var(--color-status-success-text)]">Resolved: {record.resolution_notes}</p>}</td>
                    <td className="whitespace-nowrap px-3 py-3">{new Date(record.started_at).toLocaleString()}</td>
                    <td className="whitespace-nowrap px-3 py-3">{record.ended_at ? new Date(record.ended_at).toLocaleString() : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold">{durationLabel(minutesFor(record))}</td>
                    <td className="px-3 py-3">
                      {record.ended_at ? <span className="badge-success">Resolved</span> : endingId === record.id ? (
                        <div className="min-w-[220px] space-y-2">
                          <label className="sr-only" htmlFor={`resolution-${record.id}`}>Resolution notes</label>
                          <input id={`resolution-${record.id}`} className="input" value={resolutionNotes} onChange={(event) => setResolutionNotes(event.target.value)} placeholder="Resolution notes (optional)" />
                          <div className="flex gap-2"><Button type="button" size="sm" variant="success" loading={endMutation.isPending} onClick={() => endMutation.mutate(record.id)}>End event</Button><Button type="button" size="sm" variant="ghost" onClick={() => { setEndingId(null); setResolutionNotes(''); }}>Cancel</Button></div>
                        </div>
                      ) : <Button type="button" size="sm" variant="danger" onClick={() => setEndingId(record.id)}>End downtime</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
