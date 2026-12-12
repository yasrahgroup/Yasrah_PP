import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Briefcase,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Package,
  PenLine,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  UserPlus,
} from 'lucide-react';
import { customersApi, installationApi, projectsApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

const TEAM_ROLES = [
  { value: 'SUPERVISOR', label: 'Supervisor' },
  { value: 'LEAD_INSTALLER', label: 'Lead Installer' },
  { value: 'INSTALLER', label: 'Installer' },
  { value: 'QC_INSPECTOR', label: 'QC Inspector' },
  { value: 'SAFETY_COORDINATOR', label: 'Safety Coordinator' },
];

const SNAG_NEXT_ACTIONS: Record<string, { action: string; label: string }[]> = {
  OPEN: [{ action: 'IN_PROGRESS', label: 'Start Work' }],
  REOPENED: [{ action: 'IN_PROGRESS', label: 'Restart Work' }],
  IN_PROGRESS: [{ action: 'RESOLVED', label: 'Mark Resolved' }],
  RESOLVED: [{ action: 'VERIFIED', label: 'Verify' }],
  VERIFIED: [
    { action: 'CLOSED', label: 'Close' },
    { action: 'REOPENED', label: 'Reopen' },
  ],
  CLOSED: [{ action: 'REOPENED', label: 'Reopen' }],
};

const HANDOVER_CATEGORIES = [
  'DOCUMENTATION',
  'KEYS_ACCESS',
  'WARRANTIES',
  'TRAINING',
  'CLEANING',
  'SNAG_CLEARANCE',
  'FINAL_INSPECTION',
  'SIGNOFF',
  'GENERAL',
];

export function ProjectsPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'snags' | 'teams' | 'handovers' | 'materials'>('tasks');
  const [expandedTeamId, setExpandedTeamId] = useState<string>('');
  const [expandedSnagId, setExpandedSnagId] = useState<string>('');
  const [selectedHandoverId, setSelectedHandoverId] = useState<string>('');

  const [newProject, setNewProject] = useState({ customer_id: '', name: '', code: '' });
  const [newTask, setNewTask] = useState({ title: '', zoneOrFloor: '', plannedDate: '', teamId: '' });
  const [newSnag, setNewSnag] = useState({
    title: '',
    location: '',
    severity: 'MEDIUM',
    assignedTo: '',
    dueDate: '',
    reportedBy: '',
  });
  const [newTeam, setNewTeam] = useState({ teamCode: '', name: '', supervisorName: '', supervisorPhone: '', memberCount: 4 });
  const [newMember, setNewMember] = useState({ fullName: '', role: 'INSTALLER', phone: '', email: '' });
  const [newHandover, setNewHandover] = useState({ title: '', handoverDate: '' });
  const [newHandoverItem, setNewHandoverItem] = useState({ itemName: '', category: 'GENERAL', required: true });
  const [newConsumption, setNewConsumption] = useState({
    materialName: '',
    quantity: '',
    unit: 'PCS',
    taskId: '',
    consumptionDate: '',
    notes: '',
  });
  const [snagPhoto, setSnagPhoto] = useState({ photoUrl: '', photoType: 'GENERAL', caption: '' });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.list(),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  });

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const { data: details } = useQuery({
    queryKey: ['project-details', selectedProjectId],
    queryFn: () => installationApi.getDetails(selectedProjectId),
    enabled: Boolean(selectedProjectId),
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['project-tasks', selectedProjectId],
    queryFn: () => installationApi.listTasks(selectedProjectId),
    enabled: Boolean(selectedProjectId),
  });

  const { data: snags = [] } = useQuery({
    queryKey: ['project-snags', selectedProjectId],
    queryFn: () => installationApi.listSnags(selectedProjectId),
    enabled: Boolean(selectedProjectId),
  });

  const { data: teams = [] } = useQuery({
    queryKey: ['installation-teams'],
    queryFn: () => installationApi.listTeams(),
  });

  const { data: handovers = [] } = useQuery({
    queryKey: ['project-handovers', selectedProjectId],
    queryFn: () => installationApi.listHandovers(selectedProjectId),
    enabled: Boolean(selectedProjectId) && activeTab === 'handovers',
  });

  useEffect(() => {
    if (!selectedHandoverId && handovers.length > 0) {
      setSelectedHandoverId(handovers[0].id);
    }
  }, [handovers, selectedHandoverId]);

  const { data: handoverDetail } = useQuery({
    queryKey: ['handover-detail', selectedHandoverId],
    queryFn: () => installationApi.getHandover(selectedHandoverId),
    enabled: Boolean(selectedHandoverId) && activeTab === 'handovers',
  });

  const { data: consumptions = [] } = useQuery({
    queryKey: ['project-material-consumption', selectedProjectId],
    queryFn: () => installationApi.listMaterialConsumptions(selectedProjectId),
    enabled: Boolean(selectedProjectId) && activeTab === 'materials',
  });

  const { data: consumptionSummary = [] } = useQuery({
    queryKey: ['project-material-consumption-summary', selectedProjectId],
    queryFn: () => installationApi.materialConsumptionSummary(selectedProjectId),
    enabled: Boolean(selectedProjectId) && activeTab === 'materials',
  });

  const { data: snagDetail } = useQuery({
    queryKey: ['snag-detail', expandedSnagId],
    queryFn: () => installationApi.getSnag(expandedSnagId),
    enabled: Boolean(expandedSnagId),
  });

  const { data: teamMembers = [] } = useQuery({
    queryKey: ['team-members', expandedTeamId],
    queryFn: () => installationApi.listTeamMembers(expandedTeamId),
    enabled: Boolean(expandedTeamId) && activeTab === 'teams',
  });

  const invalidateProject = () => {
    void queryClient.invalidateQueries({ queryKey: ['project-details', selectedProjectId] });
    void queryClient.invalidateQueries({ queryKey: ['project-snags', selectedProjectId] });
    void queryClient.invalidateQueries({ queryKey: ['project-tasks', selectedProjectId] });
    void queryClient.invalidateQueries({ queryKey: ['project-handovers', selectedProjectId] });
    void queryClient.invalidateQueries({ queryKey: ['project-material-consumption', selectedProjectId] });
    void queryClient.invalidateQueries({ queryKey: ['project-material-consumption-summary', selectedProjectId] });
  };

  const createProjectMutation = useMutation({
    mutationFn: () => projectsApi.create(newProject),
    onSuccess: (created) => {
      toast.success('Project Created', created.name);
      setNewProject({ customer_id: '', name: '', code: '' });
      setSelectedProjectId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create project')),
  });

  const createTaskMutation = useMutation({
    mutationFn: () =>
      installationApi.createTask(selectedProjectId, {
        ...newTask,
        teamId: newTask.teamId || undefined,
        plannedDate: newTask.plannedDate || undefined,
      }),
    onSuccess: () => {
      toast.success('Task Added', 'Installation task scheduled');
      setNewTask({ title: '', zoneOrFloor: '', plannedDate: '', teamId: '' });
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create task')),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      installationApi.updateTask(taskId, { status }),
    onSuccess: () => invalidateProject(),
  });

  const createSnagMutation = useMutation({
    mutationFn: () =>
      installationApi.createSnag(selectedProjectId, {
        ...newSnag,
        assignedTo: newSnag.assignedTo || undefined,
        dueDate: newSnag.dueDate || undefined,
      }),
    onSuccess: () => {
      toast.success('Snag Logged', 'Site snag added to punch list');
      setNewSnag({ title: '', location: '', severity: 'MEDIUM', assignedTo: '', dueDate: '', reportedBy: '' });
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create snag')),
  });

  const snagTransitionMutation = useMutation({
    mutationFn: ({ snagId, action }: { snagId: string; action: string }) =>
      installationApi.transitionSnag(snagId, action),
    onSuccess: () => {
      invalidateProject();
      void queryClient.invalidateQueries({ queryKey: ['snag-detail', expandedSnagId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Snag transition failed')),
  });

  const snagResolveMutation = useMutation({
    mutationFn: ({ snagId, notes }: { snagId: string; notes: string }) =>
      installationApi.updateSnag(snagId, { status: 'RESOLVED', resolutionNotes: notes }),
    onSuccess: () => {
      invalidateProject();
      void queryClient.invalidateQueries({ queryKey: ['snag-detail', expandedSnagId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to resolve snag')),
  });

  const snagSignoffMutation = useMutation({
    mutationFn: ({ snagId, signoffBy }: { snagId: string; signoffBy: string }) =>
      installationApi.snagSignoff(snagId, { signoffBy }),
    onSuccess: () => {
      toast.success('Sign-off Recorded', 'Customer sign-off captured');
      invalidateProject();
      void queryClient.invalidateQueries({ queryKey: ['snag-detail', expandedSnagId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to record sign-off')),
  });

  const addSnagPhotoMutation = useMutation({
    mutationFn: (snagId: string) => installationApi.addSnagPhoto(snagId, snagPhoto),
    onSuccess: () => {
      toast.success('Photo Added', 'Evidence attached to snag');
      setSnagPhoto({ photoUrl: '', photoType: 'GENERAL', caption: '' });
      void queryClient.invalidateQueries({ queryKey: ['snag-detail', expandedSnagId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add photo')),
  });

  const createTeamMutation = useMutation({
    mutationFn: () => installationApi.createTeam(newTeam),
    onSuccess: () => {
      toast.success('Team Created', newTeam.name);
      setNewTeam({ teamCode: '', name: '', supervisorName: '', supervisorPhone: '', memberCount: 4 });
      void queryClient.invalidateQueries({ queryKey: ['installation-teams'] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create team')),
  });

  const createMemberMutation = useMutation({
    mutationFn: () => installationApi.createTeamMember(expandedTeamId, newMember),
    onSuccess: () => {
      toast.success('Member Added', newMember.fullName);
      setNewMember({ fullName: '', role: 'INSTALLER', phone: '', email: '' });
      void queryClient.invalidateQueries({ queryKey: ['team-members', expandedTeamId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add member')),
  });

  const createHandoverMutation = useMutation({
    mutationFn: () =>
      installationApi.createHandover(selectedProjectId, {
        title: newHandover.title || undefined,
        handoverDate: newHandover.handoverDate || undefined,
      }),
    onSuccess: (created) => {
      toast.success('Handover Checklist Created', created.checklistNo);
      setNewHandover({ title: '', handoverDate: '' });
      setSelectedHandoverId(created.id);
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create handover')),
  });

  const addHandoverItemMutation = useMutation({
    mutationFn: () =>
      installationApi.addHandoverItem(selectedHandoverId, {
        itemName: newHandoverItem.itemName,
        category: newHandoverItem.category,
        required: newHandoverItem.required,
      }),
    onSuccess: () => {
      setNewHandoverItem({ itemName: '', category: 'GENERAL', required: true });
      void queryClient.invalidateQueries({ queryKey: ['handover-detail', selectedHandoverId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add item')),
  });

  const updateHandoverItemMutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: string }) =>
      installationApi.updateHandoverItem(itemId, { status, completedBy: 'Site Team' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['handover-detail', selectedHandoverId] });
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to update item')),
  });

  const handoverSignoffMutation = useMutation({
    mutationFn: ({ signoffType, signoffName }: { signoffType: string; signoffName: string }) =>
      installationApi.handoverSignoff(selectedHandoverId, { signoffType, signoffName }),
    onSuccess: () => {
      toast.success('Sign-off Recorded', 'Handover sign-off captured');
      void queryClient.invalidateQueries({ queryKey: ['handover-detail', selectedHandoverId] });
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to record sign-off')),
  });

  const createConsumptionMutation = useMutation({
    mutationFn: () =>
      installationApi.createMaterialConsumption(selectedProjectId, {
        ...newConsumption,
        quantity: Number(newConsumption.quantity),
        taskId: newConsumption.taskId || undefined,
        consumptionDate: newConsumption.consumptionDate || undefined,
      }),
    onSuccess: () => {
      toast.success('Consumption Logged', 'Material usage recorded against project');
      setNewConsumption({ materialName: '', quantity: '', unit: 'PCS', taskId: '', consumptionDate: '', notes: '' });
      invalidateProject();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to log consumption')),
  });

  const deleteConsumptionMutation = useMutation({
    mutationFn: (consumptionId: string) => installationApi.deleteMaterialConsumption(consumptionId),
    onSuccess: () => invalidateProject(),
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to delete record')),
  });

  const handleSnagAction = (snag: { id: string }, action: string) => {
    if (action === 'RESOLVED') {
      const notes = window.prompt('Resolution notes (what was done to fix the snag):');
      if (notes === null) return;
      snagResolveMutation.mutate({ snagId: snag.id, notes });
      return;
    }
    snagTransitionMutation.mutate({ snagId: snag.id, action });
  };

  const handleSnagSignoff = (snag: { id: string }) => {
    const name = window.prompt('Customer representative name for sign-off:');
    if (!name) return;
    snagSignoffMutation.mutate({ snagId: snag.id, signoffBy: name });
  };

  const handleHandoverSignoff = (signoffType: string) => {
    const name = window.prompt(
      signoffType === 'CUSTOMER' ? 'Customer representative name:' : 'Project manager name:'
    );
    if (!name) return;
    handoverSignoffMutation.mutate({ signoffType, signoffName: name });
  };

  const tabButton = (tab: typeof activeTab, label: string, icon: React.ReactNode, count?: number) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
        activeTab === tab ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {icon} {label}{count !== undefined ? ` (${count})` : ''}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-blue-600" />
            Installation & Project Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Site mobilization, installation task tracking, snagging & punch-list resolution, site teams,
            handover checklists and material consumption.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <h2 className="font-semibold text-slate-900">Projects</h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setSelectedProjectId(p.id);
                  setSelectedHandoverId('');
                  setExpandedSnagId('');
                }}
                className={`w-full text-left p-3 rounded-lg border transition ${
                  selectedProjectId === p.id
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="font-medium text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500">{p.code || 'No Code'}</div>
              </button>
            ))}
          </div>

          <div className="border-t pt-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase text-slate-500">New Project</h3>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              value={newProject.customer_id}
              onChange={(e) => setNewProject({ ...newProject, customer_id: e.target.value })}
            >
              <option value="">Select Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Project Name"
              value={newProject.name}
              onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Project Code (e.g. PRJ-DXB-01)"
              value={newProject.code}
              onChange={(e) => setNewProject({ ...newProject, code: e.target.value })}
            />
            <Button
              size="sm"
              disabled={!newProject.customer_id || !newProject.name || createProjectMutation.isPending}
              onClick={() => createProjectMutation.mutate()}
            >
              <Plus className="w-4 h-4 mr-1" /> Create Project
            </Button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {details ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{details.name}</h2>
                  <p className="text-xs text-slate-500">
                    Code: {details.code || '—'} · Tasks: {details.completedTaskCount}/{details.taskCount} · Open Snags: {details.openSnagCount}
                  </p>
                </div>
                <StatusBadge status={details.status || 'PLANNING'} />
              </div>

              <div className="flex flex-wrap gap-2 border-b pb-2">
                {tabButton('tasks', 'Tasks', <ClipboardList className="w-4 h-4" />, tasks.length)}
                {tabButton('snags', 'Snags', <AlertTriangle className="w-4 h-4" />, snags.length)}
                {tabButton('teams', 'Site Teams', <Users className="w-4 h-4" />, teams.length)}
                {tabButton('handovers', 'Handover', <ClipboardCheck className="w-4 h-4" />, handovers.length)}
                {tabButton('materials', 'Materials', <Package className="w-4 h-4" />, consumptions.length)}
              </div>

              {activeTab === 'tasks' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Task title (e.g. Curtain Wall Level 4)"
                      value={newTask.title}
                      onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Zone / Floor"
                      value={newTask.zoneOrFloor}
                      onChange={(e) => setNewTask({ ...newTask, zoneOrFloor: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={!newTask.title || createTaskMutation.isPending}
                      onClick={() => createTaskMutation.mutate()}
                    >
                      Add Task
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {tasks.map((t: { id: string; title?: string; zoneOrFloor?: string; progressPct?: number; plannedDate?: string; status: string }) => (
                      <div key={t.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                        <div>
                          <div className="font-medium text-slate-900">{t.title}</div>
                          <div className="text-xs text-slate-500">
                            Zone: {t.zoneOrFloor || 'General'} · Progress: {t.progressPct}%
                            {t.plannedDate ? ` · Planned: ${t.plannedDate}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={t.status} />
                          {t.status !== 'COMPLETED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => updateTaskMutation.mutate({ taskId: t.id, status: 'COMPLETED' })}
                            >
                              <CheckCircle2 className="w-4 h-4 mr-1" /> Complete
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'snags' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-3"
                      placeholder="Snag description"
                      value={newSnag.title}
                      onChange={(e) => setNewSnag({ ...newSnag, title: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Location"
                      value={newSnag.location}
                      onChange={(e) => setNewSnag({ ...newSnag, location: e.target.value })}
                    />
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      value={newSnag.severity}
                      onChange={(e) => setNewSnag({ ...newSnag, severity: e.target.value })}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Assigned To"
                      value={newSnag.assignedTo}
                      onChange={(e) => setNewSnag({ ...newSnag, assignedTo: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      type="date"
                      value={newSnag.dueDate}
                      onChange={(e) => setNewSnag({ ...newSnag, dueDate: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={!newSnag.title || createSnagMutation.isPending}
                      onClick={() => createSnagMutation.mutate()}
                    >
                      Log Snag
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {snags.map((s: { id: string; snagNo?: string; title?: string; location?: string; severity?: string; assignedTo?: string; dueDate?: string; reopenedCount: number; status: string; customerSignoffAt?: string; resolutionNotes?: string; customerSignoffBy?: string }) => {
                      const isExpanded = expandedSnagId === s.id;
                      const photos = isExpanded ? snagDetail?.photos || [] : [];
                      return (
                        <div key={s.id} className="border border-slate-200 rounded-lg">
                          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                            <div>
                              <div className="font-medium text-slate-900">
                                {s.snagNo}: {s.title}
                              </div>
                              <div className="text-xs text-slate-500">
                                Location: {s.location || 'Site'} · Severity: {s.severity}
                                {s.assignedTo ? ` · Assigned: ${s.assignedTo}` : ''}
                                {s.dueDate ? ` · Due: ${s.dueDate}` : ''}
                                {s.reopenedCount > 0 ? ` · Reopened: ${s.reopenedCount}x` : ''}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge status={s.status} />
                              {(SNAG_NEXT_ACTIONS[s.status] || []).map((a) => (
                                <Button
                                  key={a.action}
                                  size="sm"
                                  variant={a.action === 'REOPENED' ? 'secondary' : 'primary'}
                                  disabled={snagTransitionMutation.isPending || snagResolveMutation.isPending}
                                  onClick={() => handleSnagAction(s, a.action)}
                                >
                                  {a.label}
                                </Button>
                              ))}
                              {(s.status === 'VERIFIED' || s.status === 'CLOSED') && !s.customerSignoffAt && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleSnagSignoff(s)}
                                >
                                  <PenLine className="w-4 h-4 mr-1" /> Sign-off
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setExpandedSnagId(isExpanded ? '' : s.id)}
                              >
                                <Camera className="w-4 h-4 mr-1" /> Photos
                              </Button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-slate-200 p-3 space-y-3 bg-slate-50 rounded-b-lg">
                              {s.resolutionNotes && (
                                <div className="text-xs text-slate-600">
                                  <span className="font-semibold">Resolution:</span> {s.resolutionNotes}
                                </div>
                              )}
                              {s.customerSignoffBy && (
                                <div className="text-xs text-emerald-700 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Customer sign-off by {s.customerSignoffBy}
                                </div>
                              )}
                              <div className="space-y-1">
                                {photos.map((p: { id: string; photoType: string; photoUrl?: string; caption?: string }) => (
                                  <div key={p.id} className="flex items-center gap-2 text-xs text-slate-700">
                                    <StatusBadge status={p.photoType} size="sm" />
                                    <a href={p.photoUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline truncate max-w-md">
                                      {p.caption || p.photoUrl}
                                    </a>
                                  </div>
                                ))}
                                {photos.length === 0 && (
                                  <div className="text-xs text-slate-400">No photo evidence attached yet.</div>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <input
                                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                                  placeholder="Photo URL"
                                  value={snagPhoto.photoUrl}
                                  onChange={(e) => setSnagPhoto({ ...snagPhoto, photoUrl: e.target.value })}
                                />
                                <select
                                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                  value={snagPhoto.photoType}
                                  onChange={(e) => setSnagPhoto({ ...snagPhoto, photoType: e.target.value })}
                                >
                                  <option value="GENERAL">General</option>
                                  <option value="BEFORE">Before</option>
                                  <option value="AFTER">After</option>
                                  <option value="DAMAGE">Damage</option>
                                </select>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={!snagPhoto.photoUrl || addSnagPhotoMutation.isPending}
                                  onClick={() => addSnagPhotoMutation.mutate(s.id)}
                                >
                                  <Camera className="w-4 h-4 mr-1" /> Add Photo
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {snags.length === 0 && (
                      <div className="text-sm text-slate-400 text-center py-6">No snags logged for this project.</div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'teams' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Team Name"
                      value={newTeam.name}
                      onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Supervisor"
                      value={newTeam.supervisorName}
                      onChange={(e) => setNewTeam({ ...newTeam, supervisorName: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Phone"
                      value={newTeam.supervisorPhone}
                      onChange={(e) => setNewTeam({ ...newTeam, supervisorPhone: e.target.value })}
                    />
                    <Button
                      size="sm"
                      className="sm:col-span-2"
                      disabled={!newTeam.name || createTeamMutation.isPending}
                      onClick={() => createTeamMutation.mutate()}
                    >
                      Add Team
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {teams.map((tm: { id: string; name?: string; teamCode?: string; supervisorName?: string; memberCount?: number }) => {
                      const isExpanded = expandedTeamId === tm.id;
                      return (
                        <div key={tm.id} className="border border-slate-200 rounded-lg">
                          <button
                            className="w-full text-left p-3"
                            onClick={() => setExpandedTeamId(isExpanded ? '' : tm.id)}
                          >
                            <div className="font-medium text-slate-900">{tm.name} ({tm.teamCode})</div>
                            <div className="text-xs text-slate-500">
                              Supervisor: {tm.supervisorName || '—'} · Members: {tm.memberCount}
                            </div>
                          </button>
                          {isExpanded && (
                            <div className="border-t border-slate-200 p-3 space-y-2 bg-slate-50 rounded-b-lg">
                              {teamMembers.map((m: { id: string; fullName?: string; role?: string; phone?: string; active?: boolean }) => (
                                <div key={m.id} className="flex items-center justify-between text-sm">
                                  <div>
                                    <span className="font-medium text-slate-900">{m.fullName}</span>
                                    <span className="text-xs text-slate-500 ml-2">
                                      {TEAM_ROLES.find((r) => r.value === m.role)?.label || m.role}
                                      {m.phone ? ` · ${m.phone}` : ''}
                                    </span>
                                  </div>
                                  <StatusBadge status={m.active ? 'ACTIVE' : 'CLOSED'} size="sm" />
                                </div>
                              ))}
                              {teamMembers.length === 0 && (
                                <div className="text-xs text-slate-400">No named members assigned yet.</div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2">
                                <input
                                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                                  placeholder="Member name"
                                  value={newMember.fullName}
                                  onChange={(e) => setNewMember({ ...newMember, fullName: e.target.value })}
                                />
                                <select
                                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                  value={newMember.role}
                                  onChange={(e) => setNewMember({ ...newMember, role: e.target.value })}
                                >
                                  {TEAM_ROLES.map((r) => (
                                    <option key={r.value} value={r.value}>{r.label}</option>
                                  ))}
                                </select>
                                <input
                                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                  placeholder="Phone"
                                  value={newMember.phone}
                                  onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
                                />
                                <Button
                                  size="sm"
                                  disabled={!newMember.fullName || createMemberMutation.isPending}
                                  onClick={() => createMemberMutation.mutate()}
                                >
                                  <UserPlus className="w-4 h-4 mr-1" /> Add
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'handovers' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm flex-1 min-w-48"
                      placeholder="Checklist title (e.g. Final Handover - Tower A)"
                      value={newHandover.title}
                      onChange={(e) => setNewHandover({ ...newHandover, title: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      type="date"
                      value={newHandover.handoverDate}
                      onChange={(e) => setNewHandover({ ...newHandover, handoverDate: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={createHandoverMutation.isPending}
                      onClick={() => createHandoverMutation.mutate()}
                    >
                      <Plus className="w-4 h-4 mr-1" /> New Checklist
                    </Button>
                  </div>

                  {handovers.length === 0 ? (
                    <div className="text-sm text-slate-400 text-center py-8">
                      No handover checklists yet. Create one to track project sign-off.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        {handovers.map((h: { id: string; title?: string; checklistNo?: string; handoverDate?: string; status: string }) => (
                          <button
                            key={h.id}
                            onClick={() => setSelectedHandoverId(h.id)}
                            className={`w-full text-left p-3 rounded-lg border transition ${
                              selectedHandoverId === h.id
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <div className="font-medium text-slate-900 text-sm">{h.title}</div>
                            <div className="text-xs text-slate-500">
                              {h.checklistNo}
                              {h.handoverDate ? ` · ${h.handoverDate}` : ''}
                            </div>
                            <div className="mt-1"><StatusBadge status={h.status} size="sm" /></div>
                          </button>
                        ))}
                      </div>

                      <div className="lg:col-span-2 border border-slate-200 rounded-lg p-4 space-y-3">
                        {handoverDetail ? (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-semibold text-slate-900">{handoverDetail.checklist.title}</div>
                                <div className="text-xs text-slate-500">
                                  {handoverDetail.checklist.checklistNo} · {handoverDetail.completedItems}/{handoverDetail.totalItems} items complete
                                </div>
                              </div>
                              <StatusBadge status={handoverDetail.checklist.status} />
                            </div>

                            <div className="w-full bg-slate-200 rounded-full h-2">
                              <div
                                className="bg-blue-600 h-2 rounded-full transition-all"
                                style={{
                                  width: `${handoverDetail.totalItems > 0
                                    ? Math.round((handoverDetail.completedItems / handoverDetail.totalItems) * 100)
                                    : 0}%`,
                                }}
                              />
                            </div>

                            <div className="space-y-1 max-h-80 overflow-y-auto">
                              {handoverDetail.items.map((item: { id: string; status: string; itemName?: string; required?: boolean; category?: string; completedBy?: string }) => (
                                <div
                                  key={item.id}
                                  className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-sm ${
                                    item.status === 'PENDING'
                                      ? 'border-slate-200'
                                      : 'border-emerald-200 bg-emerald-50'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-medium text-slate-900 truncate">
                                      {item.itemName}
                                      {!item.required && <span className="text-xs text-slate-400 ml-1">(optional)</span>}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {item.category}
                                      {item.completedBy ? ` · by ${item.completedBy}` : ''}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {item.status === 'PENDING' ? (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          disabled={updateHandoverItemMutation.isPending}
                                          onClick={() => updateHandoverItemMutation.mutate({ itemId: item.id, status: 'COMPLETED' })}
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          disabled={updateHandoverItemMutation.isPending}
                                          onClick={() => updateHandoverItemMutation.mutate({ itemId: item.id, status: 'WAIVED' })}
                                        >
                                          Waive
                                        </Button>
                                      </>
                                    ) : (
                                      <>
                                        <StatusBadge status={item.status} size="sm" />
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          disabled={updateHandoverItemMutation.isPending}
                                          onClick={() => updateHandoverItemMutation.mutate({ itemId: item.id, status: 'PENDING' })}
                                        >
                                          <RotateCcw className="w-3.5 h-3.5" />
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <input
                                className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                                placeholder="New checklist item"
                                value={newHandoverItem.itemName}
                                onChange={(e) => setNewHandoverItem({ ...newHandoverItem, itemName: e.target.value })}
                              />
                              <select
                                className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                value={newHandoverItem.category}
                                onChange={(e) => setNewHandoverItem({ ...newHandoverItem, category: e.target.value })}
                              >
                                {HANDOVER_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>
                                ))}
                              </select>
                              <Button
                                size="sm"
                                disabled={!newHandoverItem.itemName || addHandoverItemMutation.isPending}
                                onClick={() => addHandoverItemMutation.mutate()}
                              >
                                Add Item
                              </Button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                              <span className="text-xs font-semibold text-slate-500 uppercase">Sign-offs:</span>
                              {handoverDetail.checklist.customerSignoffName ? (
                                <span className="text-xs text-emerald-700 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" /> Customer: {handoverDetail.checklist.customerSignoffName}
                                </span>
                              ) : (
                                <Button size="sm" variant="secondary" onClick={() => handleHandoverSignoff('CUSTOMER')}>
                                  <PenLine className="w-3.5 h-3.5 mr-1" /> Customer Sign-off
                                </Button>
                              )}
                              {handoverDetail.checklist.pmSignoffName ? (
                                <span className="text-xs text-emerald-700 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5" /> PM: {handoverDetail.checklist.pmSignoffName}
                                </span>
                              ) : (
                                <Button size="sm" variant="secondary" onClick={() => handleHandoverSignoff('PM')}>
                                  <PenLine className="w-3.5 h-3.5 mr-1" /> PM Sign-off
                                </Button>
                              )}
                              {handoverDetail.checklist.status === 'SIGNED_OFF' && (
                                <Button
                                  size="sm"
                                  variant="success"
                                  onClick={() =>
                                    installationApi
                                      .updateHandover(selectedHandoverId, { status: 'CLOSED' })
                                      .then(() => {
                                        void queryClient.invalidateQueries({ queryKey: ['handover-detail', selectedHandoverId] });
                                        invalidateProject();
                                      })
                                  }
                                >
                                  Close Handover
                                </Button>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="text-sm text-slate-400 text-center py-8">Select a checklist.</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'materials' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Material name (e.g. 10mm Tempered Glass)"
                      value={newConsumption.materialName}
                      onChange={(e) => setNewConsumption({ ...newConsumption, materialName: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      type="number"
                      min="0"
                      step="0.001"
                      placeholder="Qty"
                      value={newConsumption.quantity}
                      onChange={(e) => setNewConsumption({ ...newConsumption, quantity: e.target.value })}
                    />
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      value={newConsumption.unit}
                      onChange={(e) => setNewConsumption({ ...newConsumption, unit: e.target.value })}
                    >
                      <option value="PCS">PCS</option>
                      <option value="M2">M²</option>
                      <option value="M">M</option>
                      <option value="KG">KG</option>
                      <option value="LTR">LTR</option>
                    </select>
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      value={newConsumption.taskId}
                      onChange={(e) => setNewConsumption({ ...newConsumption, taskId: e.target.value })}
                    >
                      <option value="">No task link</option>
                      {tasks.map((t: { id: string; title?: string }) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      type="date"
                      value={newConsumption.consumptionDate}
                      onChange={(e) => setNewConsumption({ ...newConsumption, consumptionDate: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Notes"
                      value={newConsumption.notes}
                      onChange={(e) => setNewConsumption({ ...newConsumption, notes: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={!newConsumption.materialName || !newConsumption.quantity || createConsumptionMutation.isPending}
                      onClick={() => createConsumptionMutation.mutate()}
                    >
                      Log Usage
                    </Button>
                  </div>

                  {consumptionSummary.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {consumptionSummary.map((s: { materialName: string; totalQuantity?: number; unit?: string; entryCount?: number }) => (
                        <div key={s.materialName} className="border border-slate-200 rounded-lg p-3">
                          <div className="text-xs text-slate-500 truncate">{s.materialName}</div>
                          <div className="text-lg font-bold text-slate-900">
                            {s.totalQuantity} <span className="text-xs font-normal text-slate-500">{s.unit}</span>
                          </div>
                          <div className="text-xs text-slate-400">{s.entryCount} entries</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    {consumptions.map((c: { id: string; materialName?: string; quantity?: number; unit?: string; consumptionDate?: string; recordedBy?: string; notes?: string }) => (
                      <div key={c.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                        <div>
                          <div className="font-medium text-slate-900">{c.materialName}</div>
                          <div className="text-xs text-slate-500">
                            {c.quantity} {c.unit} · {c.consumptionDate}
                            {c.recordedBy ? ` · by ${c.recordedBy}` : ''}
                            {c.notes ? ` · ${c.notes}` : ''}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteConsumptionMutation.mutate(c.id)}
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    ))}
                    {consumptions.length === 0 && (
                      <div className="text-sm text-slate-400 text-center py-6">
                        No material consumption recorded. Log usage to correlate site progress with materials.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-slate-500 py-12 text-center">
              Select or create a project to manage installation tasks, snags, teams, handover and materials.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
