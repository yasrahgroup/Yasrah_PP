import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Wrench, Cpu, Plus, RefreshCw, CheckCircle2 } from 'lucide-react';
import { workCentersApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge, formatStatusLabel } from '../../../shared/components/ui/StatusBadge';
import { Modal } from '../../../shared/components/ui/Modal';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

interface MaintenanceTask {
  id: string;
  station_code: string;
  machine_name: string;
  task_title: string;
  priority: 'ROUTINE' | 'URGENT';
  due_date: string;
  status: 'PENDING' | 'COMPLETED';
}

const INITIAL_TASKS: MaintenanceTask[] = [
  {
    id: 'mt-1',
    station_code: 'WC-CUT-01',
    machine_name: 'CNC Glass Cutting Table',
    task_title: 'Check cutting wheel pressure & belt tension',
    priority: 'ROUTINE',
    due_date: '2026-11-30',
    status: 'PENDING',
  },
  {
    id: 'mt-2',
    station_code: 'WC-TMP-01',
    machine_name: 'Tempering Furnace',
    task_title: 'Thermocouple calibration & quench blower inspection',
    priority: 'URGENT',
    due_date: '2026-11-28',
    status: 'PENDING',
  },
  {
    id: 'mt-3',
    station_code: 'WC-IGU-01',
    machine_name: 'IGU Automated Assembly Line',
    task_title: 'Primary & secondary sealant nozzle purge',
    priority: 'ROUTINE',
    due_date: '2026-12-02',
    status: 'COMPLETED',
  },
];

export function MaintenancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const activeTab = searchParams.get('tab') === 'equipment' ? 'equipment' : 'maintenance';

  const [tasks, setTasks] = useState<MaintenanceTask[]>(INITIAL_TASKS);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTask, setNewTask] = useState({
    station_code: 'WC-CUT-01',
    task_title: '',
    priority: 'ROUTINE' as 'ROUTINE' | 'URGENT',
    due_date: new Date().toISOString().slice(0, 10),
  });

  const [showAddMachine, setShowAddMachine] = useState(false);
  const [newMachine, setNewMachine] = useState({ code: '', name: '', stage: 'CUTTING' });

  const { data: workCenters, isLoading, error, refetch } = useQuery({
    queryKey: ['work-centers-all'],
    queryFn: () => workCentersApi.list(),
  });

  const createMachineMutation = useMutation({
    mutationFn: () => workCentersApi.create({ ...newMachine, active: true }),
    onSuccess: () => {
      toast.success('Equipment Added', `${newMachine.code} registered`);
      void queryClient.invalidateQueries({ queryKey: ['work-centers-all'] });
      void queryClient.invalidateQueries({ queryKey: ['work-centers'] });
      setShowAddMachine(false);
      setNewMachine({ code: '', name: '', stage: 'CUTTING' });
    },
    onError: (err: unknown) => {
      toast.error('Could not add equipment', getApiErrorMessage(err, 'Failed to register work center'));
    },
  });

  const handleAddTask = () => {
    if (!newTask.task_title.trim()) {
      toast.warning('Task Required', 'Enter a maintenance task description');
      return;
    }
    const wc = (workCenters || []).find((w) => w.code === newTask.station_code);
    setTasks((prev) => [
      {
        id: `mt-${Date.now()}`,
        station_code: newTask.station_code,
        machine_name: wc?.name || newTask.station_code,
        task_title: newTask.task_title.trim(),
        priority: newTask.priority,
        due_date: newTask.due_date,
        status: 'PENDING',
      },
      ...prev,
    ]);
    toast.success('Maintenance Scheduled', `${newTask.station_code} work order created`);
    setShowAddTask(false);
    setNewTask({ ...newTask, task_title: '' });
  };

  const markTaskComplete = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'COMPLETED' } : t)));
    toast.success('Maintenance Completed', 'Work order marked as completed');
  };

  if (isLoading) {
    return <TableSkeleton rows={5} columns={5} />;
  }

  if (error) {
    return (
      <div className="card text-center py-10 space-y-3" role="alert">
        <p className="text-[var(--color-status-danger-text)]">
          {getApiErrorMessage(error, 'Could not load equipment & maintenance data')}
        </p>
        <Button type="button" variant="secondary" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const activeMachines = (workCenters || []).filter((w) => w.active).length;
  const pendingTasks = tasks.filter((t) => t.status === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <h1 className="text-display-md text-[var(--color-text-primary)]">
            {activeTab === 'equipment' ? 'Equipment Management' : 'Preventive Maintenance'}
          </h1>
          <div className="flex flex-wrap gap-2 mt-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'maintenance' ? 'primary' : 'outline'}
              leftIcon={<Wrench className="w-3.5 h-3.5" />}
              onClick={() => setSearchParams({})}
            >
              Maintenance Schedule
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'equipment' ? 'primary' : 'outline'}
              leftIcon={<Cpu className="w-3.5 h-3.5" />}
              onClick={() => setSearchParams({ tab: 'equipment' })}
            >
              Equipment & Work Centers
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void refetch()}>
            Refresh
          </Button>
          {activeTab === 'equipment' ? (
            <Button type="button" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setShowAddMachine(true)}>
              Add Equipment
            </Button>
          ) : (
            <Button type="button" variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setShowAddTask(true)}>
              Schedule Maintenance
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Registered Machines</p>
          <p className="text-display-sm text-[var(--color-text-primary)] mt-1">{workCenters?.length || 0}</p>
        </div>
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Active Work Centers</p>
          <p className="text-display-sm text-[var(--color-status-success-text)] mt-1">{activeMachines}</p>
        </div>
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Pending Service Tasks</p>
          <p className="text-display-sm text-[var(--color-status-warning-text)] mt-1">{pendingTasks}</p>
        </div>
      </div>

      {activeTab === 'maintenance' ? (
        <div className="card space-y-4">
          <h2 className="text-heading-sm text-[var(--color-text-primary)]">Maintenance Work Orders</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-sm">
              <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline border-b border-[var(--color-border-subtle)]">
                <tr>
                  <th className="py-3 px-4">Station</th>
                  <th className="py-3 px-4">Equipment</th>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-[var(--color-bg-surface-hover)]">
                    <td className="py-3 px-4 font-mono font-medium">{t.station_code}</td>
                    <td className="py-3 px-4 font-medium">{t.machine_name}</td>
                    <td className="py-3 px-4">{t.task_title}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.priority === 'URGENT' ? 'OVERDUE' : 'OPEN'} size="sm" />
                    </td>
                    <td className="py-3 px-4 font-mono">{t.due_date}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.status} size="sm" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {t.status === 'PENDING' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="success"
                          leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => markTaskComplete(t.id)}
                        >
                          Complete
                        </Button>
                      ) : (
                        <span className="text-caption text-[var(--color-text-muted)]">Done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card space-y-4">
          <h2 className="text-heading-sm text-[var(--color-text-primary)]">Shop-Floor Work Centers & Equipment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(workCenters || []).map((wc) => (
              <div key={wc.id} className="p-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[var(--color-brand-primary-text)]">{wc.code}</span>
                  <StatusBadge status={wc.active ? 'ACTIVE' : 'CANCELLED'} size="sm" />
                </div>
                <p className="font-semibold text-[var(--color-text-primary)]">{wc.name}</p>
                <p className="text-caption text-[var(--color-text-muted)]">Stage: {formatStatusLabel(wc.stage)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        isOpen={showAddTask}
        onClose={() => setShowAddTask(false)}
        title="Schedule Maintenance Task"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowAddTask(false)}>Cancel</Button>
            <Button type="button" variant="primary" onClick={handleAddTask}>Create Work Order</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="maint-station" className="label">Work Center / Machine</label>
            <select id="maint-station" className="input" value={newTask.station_code} onChange={(e) => setNewTask((p) => ({ ...p, station_code: e.target.value }))}>
              {(workCenters || []).map((wc) => (
                <option key={wc.id} value={wc.code}>{wc.code} - {wc.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="maint-priority" className="label">Priority</label>
              <select id="maint-priority" className="input" value={newTask.priority} onChange={(e) => setNewTask((p) => ({ ...p, priority: e.target.value as 'ROUTINE' | 'URGENT' }))}>
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="maint-due" className="label">Due Date</label>
              <input id="maint-due" type="date" className="input" value={newTask.due_date} onChange={(e) => setNewTask((p) => ({ ...p, due_date: e.target.value }))} />
            </div>
          </div>
          <div>
            <label htmlFor="maint-title" className="label">Task Description</label>
            <textarea id="maint-title" rows={3} className="input" value={newTask.task_title} onChange={(e) => setNewTask((p) => ({ ...p, task_title: e.target.value }))} placeholder="Describe inspection, calibration, or repair..." />
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showAddMachine}
        onClose={() => setShowAddMachine(false)}
        title="Register Equipment / Work Center"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowAddMachine(false)}>Cancel</Button>
            <Button type="button" variant="primary" loading={createMachineMutation.isPending} onClick={() => createMachineMutation.mutate()}>
              Save Equipment
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="eq-code" className="label">Station Code</label>
            <input id="eq-code" type="text" className="input font-mono" value={newMachine.code} onChange={(e) => setNewMachine((p) => ({ ...p, code: e.target.value }))} placeholder="e.g. WC-CUT-02" />
          </div>
          <div>
            <label htmlFor="eq-name" className="label">Equipment Name</label>
            <input id="eq-name" type="text" className="input" value={newMachine.name} onChange={(e) => setNewMachine((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Bottero CNC Cutter #2" />
          </div>
          <div>
            <label htmlFor="eq-stage" className="label">Manufacturing Stage</label>
            <select id="eq-stage" className="input" value={newMachine.stage} onChange={(e) => setNewMachine((p) => ({ ...p, stage: e.target.value }))}>
              <option value="CUTTING">Glass Cutting</option>
              <option value="GRINDING">Edge Grinding</option>
              <option value="TEMPERING">Tempering</option>
              <option value="ASSEMBLY">IGU Assembly</option>
              <option value="QC">Quality Control</option>
              <option value="PACKING">Packing</option>
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
