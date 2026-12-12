import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cpu, CalendarRange, QrCode } from 'lucide-react';
import { planningApi, workCentersApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

export function ProductionPlanningPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [tab, setTab] = useState<'machines' | 'schedules' | 'terminals'>('machines');

  const [machineForm, setMachineForm] = useState({ machineCode: '', name: '', stage: 'CUTTING', capacityPerHour: '12', workCenterId: '' });
  const [scheduleForm, setScheduleForm] = useState({ machineId: '', scheduledStart: '', scheduledEnd: '', priority: 'NORMAL', notes: '' });
  const [terminalForm, setTerminalForm] = useState({ terminalCode: '', name: '', deviceIdentifier: '' });

  const { data: capacity } = useQuery({ queryKey: ['planning-capacity'], queryFn: () => planningApi.getCapacity() });
  const { data: machines = [] } = useQuery({ queryKey: ['planning-machines'], queryFn: () => planningApi.listMachines() });
  const { data: schedules = [] } = useQuery({ queryKey: ['planning-schedules'], queryFn: () => planningApi.listSchedules() });
  const { data: terminals = [] } = useQuery({ queryKey: ['planning-terminals'], queryFn: () => planningApi.listTerminals() });
  const { data: workCenters = [] } = useQuery({ queryKey: ['work-centers'], queryFn: () => workCentersApi.list() });

  const createMachineMutation = useMutation({
    mutationFn: () => planningApi.createMachine({ ...machineForm, capacityPerHour: Number(machineForm.capacityPerHour) || 10, workCenterId: machineForm.workCenterId || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['planning-machines'] });
      void queryClient.invalidateQueries({ queryKey: ['planning-capacity'] });
      setMachineForm({ machineCode: '', name: '', stage: 'CUTTING', capacityPerHour: '12', workCenterId: '' });
      toast.success('Machine registered');
    },
  });

  const createScheduleMutation = useMutation({
    mutationFn: () => planningApi.createSchedule({
      machineId: scheduleForm.machineId || null,
      scheduledStart: scheduleForm.scheduledStart ? new Date(scheduleForm.scheduledStart).toISOString() : new Date().toISOString(),
      scheduledEnd: scheduleForm.scheduledEnd ? new Date(scheduleForm.scheduledEnd).toISOString() : new Date(Date.now() + 3600000).toISOString(),
      priority: scheduleForm.priority,
      notes: scheduleForm.notes,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['planning-schedules'] });
      void queryClient.invalidateQueries({ queryKey: ['planning-capacity'] });
      toast.success('Production schedule added');
    },
  });

  const registerTerminalMutation = useMutation({
    mutationFn: () => planningApi.registerTerminal(terminalForm),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['planning-terminals'] });
      setTerminalForm({ terminalCode: '', name: '', deviceIdentifier: '' });
      toast.success('Shop-floor terminal registered');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold page-title">Production Planning, Machines & Terminals</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">Manage glass processing machines, capacity schedules, and shop-floor QR terminals.</p>
      </div>

      {capacity && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Total Machines</div><div className="text-xl font-bold mt-1">{capacity.totalMachines}</div></div>
          <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Active Machines</div><div className="text-xl font-bold mt-1 text-emerald-600">{capacity.activeMachines}</div></div>
          <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Hourly Capacity</div><div className="text-xl font-bold mt-1">{capacity.totalHourlyCapacity} units/hr</div></div>
          <div className="card-sm"><div className="text-xs text-[var(--color-text-muted)]">Scheduled Jobs</div><div className="text-xl font-bold mt-1">{capacity.scheduledJobs}</div></div>
        </div>
      )}

      <div className="flex gap-2 border-b border-[var(--color-border-subtle)] pb-2">
        {([
          ['machines', 'Machines & Capabilities', Cpu],
          ['schedules', 'Production Schedules', CalendarRange],
          ['terminals', 'Shop-Floor Terminals', QrCode],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium ${
              tab === key ? 'bg-[var(--color-brand-primary)] text-white' : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'machines' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Register Machine</h2>
            <div><label className="label">Machine Code</label><input className="input" placeholder="MCH-CUT-01" value={machineForm.machineCode} onChange={(e) => setMachineForm({ ...machineForm, machineCode: e.target.value })} /></div>
            <div><label className="label">Name</label><input className="input" placeholder="Bottero CNC Cutting Table" value={machineForm.name} onChange={(e) => setMachineForm({ ...machineForm, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Stage</label>
                <select className="input" value={machineForm.stage} onChange={(e) => setMachineForm({ ...machineForm, stage: e.target.value })}>
                  {['CUTTING', 'GRINDING', 'POLISHING', 'DRILLING', 'NOTCHING', 'HOLE_PROCESSING', 'WASHING', 'TEMPERING', 'HEAT_SOAKING', 'LAMINATION', 'IGU', 'SILK_SCREEN', 'QC', 'PACKING'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div><label className="label">Capacity / Hr</label><input type="number" className="input" value={machineForm.capacityPerHour} onChange={(e) => setMachineForm({ ...machineForm, capacityPerHour: e.target.value })} /></div>
            </div>
            <div>
              <label className="label">Work Center</label>
              <select className="input" value={machineForm.workCenterId} onChange={(e) => setMachineForm({ ...machineForm, workCenterId: e.target.value })}>
                <option value="">-- Optional --</option>
                {workCenters.map((w: { id: string; code?: string; name?: string }) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </div>
            <button type="button" className="btn-primary w-full" disabled={!machineForm.machineCode || !machineForm.name} onClick={() => createMachineMutation.mutate()}>Add Machine</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Machines ({machines.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Code</th><th>Name</th><th>Stage</th><th>Capacity/hr</th><th>Status</th></tr></thead>
                <tbody>
                  {machines.map((m: { id: string; machineCode?: string; name?: string; stage?: string; capacityPerHour?: number; status?: string }) => (
                    <tr key={m.id}><td className="font-mono text-xs">{m.machineCode}</td><td className="font-medium">{m.name}</td><td><span className="badge-neutral">{m.stage}</span></td><td>{m.capacityPerHour}</td><td><span className="badge-success">{m.status}</span></td></tr>
                  ))}
                  {machines.length === 0 && <tr><td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">No machines registered.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Schedule Production Slot</h2>
            <div>
              <label className="label">Machine</label>
              <select className="input" value={scheduleForm.machineId} onChange={(e) => setScheduleForm({ ...scheduleForm, machineId: e.target.value })}>
                <option value="">-- Select Machine --</option>
                {machines.map((m: { id: string; machineCode?: string; name?: string }) => <option key={m.id} value={m.id}>{m.machineCode} — {m.name}</option>)}
              </select>
            </div>
            <div><label className="label">Start</label><input type="datetime-local" className="input" value={scheduleForm.scheduledStart} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledStart: e.target.value })} /></div>
            <div><label className="label">End</label><input type="datetime-local" className="input" value={scheduleForm.scheduledEnd} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledEnd: e.target.value })} /></div>
            <div>
              <label className="label">Priority</label>
              <select className="input" value={scheduleForm.priority} onChange={(e) => setScheduleForm({ ...scheduleForm, priority: e.target.value })}>
                <option value="LOW">LOW</option><option value="NORMAL">NORMAL</option><option value="HIGH">HIGH</option><option value="URGENT">URGENT</option>
              </select>
            </div>
            <button type="button" className="btn-primary w-full" onClick={() => createScheduleMutation.mutate()}>Create Schedule</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Schedules ({schedules.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Start</th><th>End</th><th>Priority</th><th>Status</th></tr></thead>
                <tbody>
                  {schedules.map((s: { id: string; scheduledStart: string; scheduledEnd: string; priority?: string; status?: string }) => (
                    <tr key={s.id}><td className="text-xs">{new Date(s.scheduledStart).toLocaleString()}</td><td className="text-xs">{new Date(s.scheduledEnd).toLocaleString()}</td><td><span className="badge-warning">{s.priority}</span></td><td><span className="badge-info">{s.status}</span></td></tr>
                  ))}
                  {schedules.length === 0 && <tr><td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">No schedules created.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'terminals' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Register QR Terminal</h2>
            <div><label className="label">Terminal Code</label><input className="input" placeholder="KIOSK-CUT-01" value={terminalForm.terminalCode} onChange={(e) => setTerminalForm({ ...terminalForm, terminalCode: e.target.value })} /></div>
            <div><label className="label">Name</label><input className="input" placeholder="Cutting Bay Tablet" value={terminalForm.name} onChange={(e) => setTerminalForm({ ...terminalForm, name: e.target.value })} /></div>
            <div><label className="label">Device ID</label><input className="input" value={terminalForm.deviceIdentifier} onChange={(e) => setTerminalForm({ ...terminalForm, deviceIdentifier: e.target.value })} /></div>
            <button type="button" className="btn-primary w-full" disabled={!terminalForm.terminalCode || !terminalForm.name} onClick={() => registerTerminalMutation.mutate()}>Register Terminal</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Registered Terminals ({terminals.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Code</th><th>Name</th><th>Device ID</th><th>Status</th></tr></thead>
                <tbody>
                  {terminals.map((t: { id: string; terminalCode?: string; name?: string; deviceIdentifier?: string; status?: string }) => (
                    <tr key={t.id}><td className="font-mono text-xs">{t.terminalCode}</td><td>{t.name}</td><td className="font-mono text-xs">{t.deviceIdentifier || '—'}</td><td><span className="badge-success">{t.status}</span></td></tr>
                  ))}
                  {terminals.length === 0 && <tr><td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">No terminals registered.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
