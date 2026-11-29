import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, CheckCircle2, ClipboardList, Plus, AlertTriangle, Users } from 'lucide-react';
import { customersApi, installationApi, projectsApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

export function ProjectsPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'tasks' | 'snags' | 'teams'>('tasks');

  const [newProject, setNewProject] = useState({ customer_id: '', name: '', code: '' });
  const [newTask, setNewTask] = useState({ title: '', zoneOrFloor: '', plannedDate: '', teamId: '' });
  const [newSnag, setNewSnag] = useState({ title: '', location: '', severity: 'MEDIUM', reportedBy: '' });
  const [newTeam, setNewTeam] = useState({ teamCode: '', name: '', supervisorName: '', supervisorPhone: '', memberCount: 4 });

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
      void queryClient.invalidateQueries({ queryKey: ['project-tasks', selectedProjectId] });
      void queryClient.invalidateQueries({ queryKey: ['project-details', selectedProjectId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create task')),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      installationApi.updateTask(taskId, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-tasks', selectedProjectId] });
      void queryClient.invalidateQueries({ queryKey: ['project-details', selectedProjectId] });
    },
  });

  const createSnagMutation = useMutation({
    mutationFn: () => installationApi.createSnag(selectedProjectId, newSnag),
    onSuccess: () => {
      toast.success('Snag Logged', 'Site snag added to punch list');
      setNewSnag({ title: '', location: '', severity: 'MEDIUM', reportedBy: '' });
      void queryClient.invalidateQueries({ queryKey: ['project-snags', selectedProjectId] });
      void queryClient.invalidateQueries({ queryKey: ['project-details', selectedProjectId] });
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create snag')),
  });

  const resolveSnagMutation = useMutation({
    mutationFn: ({ snagId, status }: { snagId: string; status: string }) =>
      installationApi.updateSnag(snagId, { status, resolutionNotes: 'Verified on site' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-snags', selectedProjectId] });
      void queryClient.invalidateQueries({ queryKey: ['project-details', selectedProjectId] });
    },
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-blue-600" />
            Installation & Project Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Site mobilization, installation task tracking, snagging & punch-list resolution, and site teams.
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
                onClick={() => setSelectedProjectId(p.id)}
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

              <div className="flex gap-2 border-b pb-2">
                <button
                  onClick={() => setActiveTab('tasks')}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
                    activeTab === 'tasks' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" /> Installation Tasks ({tasks.length})
                </button>
                <button
                  onClick={() => setActiveTab('snags')}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
                    activeTab === 'snags' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" /> Snag List ({snags.length})
                </button>
                <button
                  onClick={() => setActiveTab('teams')}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
                    activeTab === 'teams' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" /> Site Teams ({teams.length})
                </button>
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
                    {tasks.map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                        <div>
                          <div className="font-medium text-slate-900">{t.title}</div>
                          <div className="text-xs text-slate-500">
                            Zone: {t.zoneOrFloor || 'General'} · Progress: {t.progressPct}%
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
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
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
                    <Button
                      size="sm"
                      disabled={!newSnag.title || createSnagMutation.isPending}
                      onClick={() => createSnagMutation.mutate()}
                    >
                      Log Snag
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {snags.map((s: any) => (
                      <div key={s.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                        <div>
                          <div className="font-medium text-slate-900">{s.snagNo}: {s.title}</div>
                          <div className="text-xs text-slate-500">
                            Location: {s.location || 'Site'} · Severity: {s.severity}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={s.status} />
                          {s.status === 'OPEN' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => resolveSnagMutation.mutate({ snagId: s.id, status: 'RESOLVED' })}
                            >
                              Resolve
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'teams' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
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
                      disabled={!newTeam.name || createTeamMutation.isPending}
                      onClick={() => createTeamMutation.mutate()}
                    >
                      Add Team
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {teams.map((tm: any) => (
                      <div key={tm.id} className="p-3 border border-slate-200 rounded-lg">
                        <div className="font-medium text-slate-900">{tm.name} ({tm.teamCode})</div>
                        <div className="text-xs text-slate-500">
                          Supervisor: {tm.supervisorName || '—'} · Members: {tm.memberCount}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-slate-500 py-12 text-center">
              Select or create a project to manage installation tasks and snags.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
