import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ruler, Plus, CheckCircle, ShieldCheck, RotateCcw, Paperclip } from 'lucide-react';
import { crmApi, projectsApi, siteSurveyApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

interface CustomerOption {
  id: string;
  name: string;
}

interface ProjectOption {
  id: string;
  name?: string;
  code?: string | null;
}

interface SurveyListItem {
  id: string;
  surveyNo: string;
  siteName: string;
  status: string;
  currentRevision: number;
  assignedTo?: string;
}

interface SurveyOpening {
  id: string;
  openingCode: string;
  floorLocation?: string;
  width: number;
  height: number;
  unit: string;
  thicknessMm: number;
  glassType: string;
  quantity: number;
  areaM2: number;
  areaSqft: number;
}

interface SurveyAttachment {
  id: string;
  title: string;
  fileType: string;
  fileUrl: string;
  uploadedBy?: string;
}

interface SurveyDetail {
  survey: SurveyListItem;
  openings: SurveyOpening[];
  attachments: SurveyAttachment[];
}

export function SiteSurveyPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [selectedSurveyId, setSelectedSurveyId] = useState<string | null>(null);

  const [surveyForm, setSurveyForm] = useState({
    customerId: '',
    projectId: '',
    siteName: '',
    siteAddress: '',
    siteContactName: '',
    siteContactPhone: '',
    scheduledDate: '',
    assignedTo: '',
    notes: '',
  });

  const [openingForm, setOpeningForm] = useState({
    openingCode: 'OP-01',
    floorLocation: 'Ground Floor',
    width: '1200',
    height: '2400',
    unit: 'MM',
    thicknessMm: '10',
    glassType: 'TEMPERED_CLEAR',
    glassSpec: '',
    quantity: '2',
    drawingUrl: '',
    notes: '',
  });

  const [attachmentForm, setAttachmentForm] = useState({
    title: '',
    fileType: 'DRAWING',
    fileUrl: '',
  });

  const { data: customers = [] } = useQuery<CustomerOption[]>({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: projects = [] } = useQuery<ProjectOption[]>({
    queryKey: ['survey-projects', surveyForm.customerId],
    queryFn: () => projectsApi.list(surveyForm.customerId || undefined),
    enabled: Boolean(surveyForm.customerId),
  });
  const { data: surveys = [] } = useQuery<SurveyListItem[]>({ queryKey: ['site-surveys'], queryFn: () => siteSurveyApi.list() });
  const { data: surveyDetail } = useQuery<SurveyDetail>({
    queryKey: ['site-survey', selectedSurveyId],
    queryFn: () => siteSurveyApi.get(selectedSurveyId!),
    enabled: Boolean(selectedSurveyId),
  });

  const createSurveyMutation = useMutation({
    mutationFn: () =>
      siteSurveyApi.create({
        ...surveyForm,
        projectId: surveyForm.projectId || undefined,
        scheduledDate: surveyForm.scheduledDate ? new Date(surveyForm.scheduledDate).toISOString() : undefined,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['site-surveys'] });
      setSelectedSurveyId(res.id);
      setSurveyForm({ customerId: '', projectId: '', siteName: '', siteAddress: '', siteContactName: '', siteContactPhone: '', scheduledDate: '', assignedTo: '', notes: '' });
      toast.success('Site survey scheduled');
    },
  });

  const addOpeningMutation = useMutation({
    mutationFn: () =>
      siteSurveyApi.addOpening(selectedSurveyId!, {
        ...openingForm,
        width: Number(openingForm.width),
        height: Number(openingForm.height),
        thicknessMm: Number(openingForm.thicknessMm),
        quantity: Number(openingForm.quantity) || 1,
        glassSpec: openingForm.glassSpec || undefined,
        drawingUrl: openingForm.drawingUrl || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['site-survey', selectedSurveyId] });
      toast.success('Opening measurement added');
    },
  });

  const addAttachmentMutation = useMutation({
    mutationFn: () => siteSurveyApi.addAttachment(selectedSurveyId!, attachmentForm),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['site-survey', selectedSurveyId] });
      setAttachmentForm({ title: '', fileType: 'DRAWING', fileUrl: '' });
      toast.success('Attachment added');
    },
  });

  const workflowMutation = useMutation({
    mutationFn: (action: 'submit' | 'verify' | 'approve' | 'revise') => {
      if (action === 'submit') return siteSurveyApi.submit(selectedSurveyId!);
      if (action === 'verify') return siteSurveyApi.verify(selectedSurveyId!);
      if (action === 'approve') return siteSurveyApi.approve(selectedSurveyId!);
      return siteSurveyApi.revise(selectedSurveyId!);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['site-surveys'] });
      void queryClient.invalidateQueries({ queryKey: ['site-survey', selectedSurveyId] });
      toast.success('Site survey status updated');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold page-title">Site Survey & Measurement</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">Schedule surveys, record opening dimensions (MM/CM/M/INCH/FT), track revisions, and verify/approve measurements.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Schedule Site Survey</h2>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={surveyForm.customerId} onChange={(e) => setSurveyForm({ ...surveyForm, customerId: e.target.value })}>
                <option value="">-- Select Customer --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="label">Site Name</label><input className="input" value={surveyForm.siteName} onChange={(e) => setSurveyForm({ ...surveyForm, siteName: e.target.value })} /></div>
            <div><label className="label">Site Address</label><input className="input" value={surveyForm.siteAddress} onChange={(e) => setSurveyForm({ ...surveyForm, siteAddress: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Site Contact</label><input className="input" value={surveyForm.siteContactName} onChange={(e) => setSurveyForm({ ...surveyForm, siteContactName: e.target.value })} /></div>
              <div><label className="label">Contact Phone</label><input className="input" value={surveyForm.siteContactPhone} onChange={(e) => setSurveyForm({ ...surveyForm, siteContactPhone: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Project (optional)</label>
                <select className="input" value={surveyForm.projectId} onChange={(e) => setSurveyForm({ ...surveyForm, projectId: e.target.value })} disabled={!surveyForm.customerId}>
                  <option value="">-- None --</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name || p.code}</option>)}
                </select>
              </div>
              <div><label className="label">Scheduled Date</label><input type="datetime-local" className="input" value={surveyForm.scheduledDate} onChange={(e) => setSurveyForm({ ...surveyForm, scheduledDate: e.target.value })} /></div>
            </div>
            <div><label className="label">Assigned Surveyor</label><input className="input" value={surveyForm.assignedTo} onChange={(e) => setSurveyForm({ ...surveyForm, assignedTo: e.target.value })} /></div>
            <div><label className="label">Notes</label><textarea className="input" rows={2} value={surveyForm.notes} onChange={(e) => setSurveyForm({ ...surveyForm, notes: e.target.value })} /></div>
            <button type="button" className="btn-primary w-full" disabled={!surveyForm.customerId || !surveyForm.siteName} onClick={() => createSurveyMutation.mutate()}>
              Schedule Survey
            </button>
          </div>

          <div className="card">
            <h2 className="text-base font-semibold mb-3">Surveys ({surveys.length})</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {surveys.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSurveyId(s.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    selectedSurveyId === s.id
                      ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary-light)]/40'
                      : 'border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-primary)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold">{s.surveyNo}</span>
                    <span className="badge-info">{s.status}</span>
                  </div>
                  <div className="text-sm font-medium mt-1">{s.siteName}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">Rev {s.currentRevision} · {s.assignedTo || 'Unassigned'}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 card space-y-4">
          {surveyDetail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
                <div>
                  <h2 className="text-lg font-bold">{surveyDetail.survey.surveyNo} — {surveyDetail.survey.siteName}</h2>
                  <p className="text-xs text-[var(--color-text-muted)]">Revision {surveyDetail.survey.currentRevision} · Status: {surveyDetail.survey.status}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary text-xs py-1.5 px-3" onClick={() => workflowMutation.mutate('revise')}><RotateCcw className="w-3.5 h-3.5" /> New Revision</button>
                  <button type="button" className="btn-secondary text-xs py-1.5 px-3" onClick={() => workflowMutation.mutate('submit')}>Submit</button>
                  <button type="button" className="btn-secondary text-xs py-1.5 px-3" onClick={() => workflowMutation.mutate('verify')}><ShieldCheck className="w-3.5 h-3.5" /> Verify</button>
                  <button type="button" className="btn-success text-xs py-1.5 px-3" onClick={() => workflowMutation.mutate('approve')}><CheckCircle className="w-3.5 h-3.5" /> Approve</button>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5" /> Add Opening Measurement
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input className="input" placeholder="Code (OP-01)" value={openingForm.openingCode} onChange={(e) => setOpeningForm({ ...openingForm, openingCode: e.target.value })} />
                  <input className="input" placeholder="Floor/Zone" value={openingForm.floorLocation} onChange={(e) => setOpeningForm({ ...openingForm, floorLocation: e.target.value })} />
                  <input type="number" className="input" placeholder="Width" value={openingForm.width} onChange={(e) => setOpeningForm({ ...openingForm, width: e.target.value })} />
                  <input type="number" className="input" placeholder="Height" value={openingForm.height} onChange={(e) => setOpeningForm({ ...openingForm, height: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <select className="input" value={openingForm.unit} onChange={(e) => setOpeningForm({ ...openingForm, unit: e.target.value })}>
                    <option value="MM">MM</option><option value="CM">CM</option><option value="M">M</option><option value="INCH">INCH</option><option value="FT">FT</option>
                  </select>
                  <input type="number" className="input" placeholder="Thickness mm" value={openingForm.thicknessMm} onChange={(e) => setOpeningForm({ ...openingForm, thicknessMm: e.target.value })} />
                  <input className="input" placeholder="Glass Type" value={openingForm.glassType} onChange={(e) => setOpeningForm({ ...openingForm, glassType: e.target.value })} />
                  <input type="number" className="input" placeholder="Qty" value={openingForm.quantity} onChange={(e) => setOpeningForm({ ...openingForm, quantity: e.target.value })} />
                  <input className="input" placeholder="Glass Spec" value={openingForm.glassSpec} onChange={(e) => setOpeningForm({ ...openingForm, glassSpec: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <input className="input sm:col-span-3" placeholder="Drawing URL (optional)" value={openingForm.drawingUrl} onChange={(e) => setOpeningForm({ ...openingForm, drawingUrl: e.target.value })} />
                  <button type="button" className="btn-primary sm:col-span-2" onClick={() => addOpeningMutation.mutate()}><Plus className="w-4 h-4" /> Add</button>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" /> Attachments (Drawings / Photos)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input className="input" placeholder="Title" value={attachmentForm.title} onChange={(e) => setAttachmentForm({ ...attachmentForm, title: e.target.value })} />
                  <select className="input" value={attachmentForm.fileType} onChange={(e) => setAttachmentForm({ ...attachmentForm, fileType: e.target.value })}>
                    <option value="DRAWING">Drawing</option>
                    <option value="PHOTO">Photo</option>
                    <option value="DOCUMENT">Document</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input className="input sm:col-span-1" placeholder="File URL" value={attachmentForm.fileUrl} onChange={(e) => setAttachmentForm({ ...attachmentForm, fileUrl: e.target.value })} />
                  <button type="button" className="btn-secondary" disabled={!attachmentForm.title || !attachmentForm.fileUrl} onClick={() => addAttachmentMutation.mutate()}><Plus className="w-4 h-4" /> Add</button>
                </div>
                {(surveyDetail.attachments || []).length > 0 && (
                  <div className="space-y-1">
                    {surveyDetail.attachments.map((a) => (
                      <a key={a.id} href={a.fileUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between text-xs px-2 py-1.5 rounded bg-white border border-[var(--color-border-subtle)] hover:border-[var(--color-brand-primary)]">
                        <span className="font-medium truncate">{a.title}</span>
                        <span className="text-[var(--color-text-muted)] flex-shrink-0 ml-2">{a.fileType} · {a.uploadedBy || '—'}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Opening</th><th>Location</th><th>Dimensions</th><th>Glass</th><th>Qty</th><th>Area (m²)</th><th>Area (sq.ft)</th></tr></thead>
                  <tbody>
                    {(surveyDetail.openings || []).map((o) => (
                      <tr key={o.id}>
                        <td className="font-mono text-xs font-semibold">{o.openingCode}</td>
                        <td>{o.floorLocation || '—'}</td>
                        <td>{o.width} × {o.height} {o.unit}</td>
                        <td>{o.thicknessMm}mm {o.glassType}</td>
                        <td>{o.quantity}</td>
                        <td className="font-semibold">{Number(o.areaM2).toFixed(3)}</td>
                        <td>{Number(o.areaSqft).toFixed(2)}</td>
                      </tr>
                    ))}
                    {(surveyDetail.openings || []).length === 0 && (
                      <tr><td colSpan={7} className="text-center text-[var(--color-text-muted)] py-6">No openings measured in this revision yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="text-center text-sm text-[var(--color-text-muted)] py-16">Select a site survey to record opening measurements and manage approvals.</div>
          )}
        </div>
      </div>
    </div>
  );
}
