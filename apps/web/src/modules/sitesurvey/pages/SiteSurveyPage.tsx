import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  ClipboardList,
  Home,
  LucideIcon,
  MapPin,
  Package,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import { siteSurveyApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge, StatusVariant } from '../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

type SurveyAction = 'submit' | 'verify' | 'approve' | 'revise';

const SURVEY_NEXT_ACTIONS: Record<string, { action: SurveyAction; label: string; variant?: 'primary' | 'secondary' | 'danger' }[]> = {
  DRAFT: [{ action: 'submit', label: 'Submit for Review' }],
  SCHEDULED: [{ action: 'submit', label: 'Submit for Review' }],
  IN_PROGRESS: [{ action: 'submit', label: 'Submit for Review' }],
  REVISION_REQUIRED: [{ action: 'submit', label: 'Submit for Review', variant: 'primary' }],
  SUBMITTED: [
    { action: 'verify', label: 'Verify', variant: 'primary' },
    { action: 'revise', label: 'Request Revision', variant: 'secondary' },
  ],
  VERIFIED: [
    { action: 'approve', label: 'Approve', variant: 'primary' },
    { action: 'revise', label: 'Request Revision', variant: 'secondary' },
  ],
  APPROVED: [
    { action: 'revise', label: 'Create Revision', variant: 'secondary' },
  ],
};

const OPENING_UNITS = ['MM', 'CM', 'M', 'INCH', 'FT'];
const GLASS_TYPES = [
  'TEMPERED_CLEAR',
  'TEMPERED_LOW_E',
  'LAMINATED_CLEAR',
  'LAMINATED_LOW_E',
  'INSULATED_DOUBLE',
  'INSULATED_TRIPLE',
  'HEAT_STRENGTHENED',
  'ANNEALED',
];

const ATTACHMENT_TYPES = ['DRAWING', 'PHOTO', 'NOTE', 'SPECIFICATION', 'OTHER'];

interface OpeningForm {
  openingCode: string;
  floorLocation: string;
  width: string;
  height: string;
  unit: string;
  thicknessMm: string;
  glassType: string;
  glassSpec: string;
  quantity: string;
  drawingUrl: string;
  notes: string;
}

interface AttachmentForm {
  title: string;
  fileType: string;
  fileUrl: string;
}

export function SiteSurveyPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'openings' | 'attachments' | 'details'>('openings');
  const [expandedOpeningId, setExpandedOpeningId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');

  const [newSurvey, setNewSurvey] = useState({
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
  const [newOpening, setNewOpening] = useState<OpeningForm>({
    openingCode: '',
    floorLocation: '',
    width: '',
    height: '',
    unit: 'MM',
    thicknessMm: '10',
    glassType: 'TEMPERED_CLEAR',
    glassSpec: '',
    quantity: '1',
    drawingUrl: '',
    notes: '',
  });
  const [newAttachment, setNewAttachment] = useState<AttachmentForm>({
    title: '',
    fileType: 'DRAWING',
    fileUrl: '',
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => import('../../../shared/api/endpoints').then(({ customersApi }) => customersApi.list()),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => import('../../../shared/api/endpoints').then(({ projectsApi }) => projectsApi.list()),
  });

  const { data: surveys = [] } = useQuery({
    queryKey: ['site-surveys'],
    queryFn: () => siteSurveyApi.list(),
  });

  const filteredSurveys = surveys.filter(s =>
    s.siteName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.surveyNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.siteAddress?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    if (!selectedSurveyId && filteredSurveys.length > 0) {
      setSelectedSurveyId(filteredSurveys[0].id);
    }
  }, [filteredSurveys, selectedSurveyId]);

  const { data: surveyDetail } = useQuery({
    queryKey: ['survey-detail', selectedSurveyId],
    queryFn: () => siteSurveyApi.get(selectedSurveyId),
    enabled: Boolean(selectedSurveyId),
  });

  const invalidateSurvey = () => {
    void queryClient.invalidateQueries({ queryKey: ['site-surveys'] });
    void queryClient.invalidateQueries({ queryKey: ['survey-detail', selectedSurveyId] });
  };

  const createSurveyMutation = useMutation({
    mutationFn: () =>
      siteSurveyApi.create({
        ...newSurvey,
        customerId: newSurvey.customerId || undefined,
        projectId: newSurvey.projectId || undefined,
        scheduledDate: newSurvey.scheduledDate || undefined,
      }),
    onSuccess: (created) => {
      toast.success('Survey Created', created.surveyNo);
      setNewSurvey({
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
      setSelectedSurveyId(created.id);
      invalidateSurvey();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to create survey')),
  });

  const transitionSurveyMutation = useMutation({
    mutationFn: ({ surveyId, action }: { surveyId: string; action: SurveyAction }) =>
      siteSurveyApi[action](surveyId),
    onSuccess: () => {
      toast.success('Survey Updated', 'Status transition completed');
      invalidateSurvey();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to update survey')),
  });

  const createOpeningMutation = useMutation({
    mutationFn: () =>
      siteSurveyApi.addOpening(selectedSurveyId, {
        ...newOpening,
        width: Number(newOpening.width),
        height: Number(newOpening.height),
        thicknessMm: Number(newOpening.thicknessMm),
        quantity: Number(newOpening.quantity),
        drawingUrl: newOpening.drawingUrl || undefined,
      }),
    onSuccess: () => {
      toast.success('Opening Added', 'Measurement recorded');
      setNewOpening({
        openingCode: '',
        floorLocation: '',
        width: '',
        height: '',
        unit: 'MM',
        thicknessMm: '10',
        glassType: 'TEMPERED_CLEAR',
        glassSpec: '',
        quantity: '1',
        drawingUrl: '',
        notes: '',
      });
      invalidateSurvey();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add opening')),
  });

  const addAttachmentMutation = useMutation({
    mutationFn: () =>
      siteSurveyApi.addAttachment(selectedSurveyId, {
        ...newAttachment,
        fileType: newAttachment.fileType,
        fileUrl: newAttachment.fileUrl,
      }),
    onSuccess: () => {
      toast.success('Attachment Added', 'File linked to survey');
      setNewAttachment({ title: '', fileType: 'DRAWING', fileUrl: '' });
      invalidateSurvey();
    },
    onError: (err) => toast.error('Error', getApiErrorMessage(err, 'Failed to add attachment')),
  });

  const handleSurveyAction = (survey: { id: string }, action: SurveyAction) => {
    transitionSurveyMutation.mutate({ surveyId: survey.id, action });
  };

  const statusVariant = (status?: string): StatusVariant => {
    switch (status) {
      case 'APPROVED': return 'success';
      case 'VERIFIED':
      case 'SUBMITTED': return 'info';
      case 'IN_PROGRESS':
      case 'REVISION_REQUIRED': return 'warning';
      default: return 'neutral';
    }
  };

  const tabButton = (tab: typeof activeTab, label: string, icon: LucideIcon, count?: number) => {
    const Icon = icon;
    return (
      <button
        onClick={() => setActiveTab(tab)}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
          activeTab === tab ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
        }`}
      >
        <Icon className="w-4 h-4" /> {label}{count !== undefined ? ` (${count})` : ''}
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Home className="w-6 h-6 text-emerald-600" />
            Site Survey & Measurement
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            On-site measurement capture, opening schedules, photographic evidence, and approval workflow.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-slate-900 flex-1">Surveys</h2>
            <Search className="w-5 h-5 text-slate-400" />
          </div>

          <input
            type="text"
            placeholder="Search surveys..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredSurveys.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setSelectedSurveyId(s.id);
                  setExpandedOpeningId('');
                }}
                className={`w-full text-left p-3 rounded-lg border transition ${
                  selectedSurveyId === s.id
                    ? 'border-emerald-600 bg-emerald-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{s.siteName}</div>
                    <div className="text-xs text-slate-500">{s.surveyNo}</div>
                  </div>
                  <StatusBadge status={s.status} size="sm" variant={statusVariant(s.status)} />
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {s.siteAddress}
                  {s.scheduledDate && ` · ${new Date(s.scheduledDate).toLocaleDateString()}`}
                  {s.assignedTo && ` · ${s.assignedTo}`}
                </div>
              </button>
            ))}
            {filteredSurveys.length === 0 && (
              <div className="text-sm text-slate-400 text-center py-6">No surveys found.</div>
            )}
          </div>

          <div className="border-t pt-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase text-slate-500">New Survey</h3>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              value={newSurvey.customerId}
              onChange={(e) => setNewSurvey({ ...newSurvey, customerId: e.target.value })}
            >
              <option value="">Select Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              value={newSurvey.projectId}
              onChange={(e) => setNewSurvey({ ...newSurvey, projectId: e.target.value })}
            >
              <option value="">Select Project (optional)...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Site Name (e.g. Tower A - Level 5)"
              value={newSurvey.siteName}
              onChange={(e) => setNewSurvey({ ...newSurvey, siteName: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Site Address"
              value={newSurvey.siteAddress}
              onChange={(e) => setNewSurvey({ ...newSurvey, siteAddress: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Site Contact Name"
              value={newSurvey.siteContactName}
              onChange={(e) => setNewSurvey({ ...newSurvey, siteContactName: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Site Contact Phone"
              value={newSurvey.siteContactPhone}
              onChange={(e) => setNewSurvey({ ...newSurvey, siteContactPhone: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              type="date"
              value={newSurvey.scheduledDate}
              onChange={(e) => setNewSurvey({ ...newSurvey, scheduledDate: e.target.value })}
            />
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Assigned Surveyor"
              value={newSurvey.assignedTo}
              onChange={(e) => setNewSurvey({ ...newSurvey, assignedTo: e.target.value })}
            />
            <textarea
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Notes"
              value={newSurvey.notes}
              onChange={(e) => setNewSurvey({ ...newSurvey, notes: e.target.value })}
              rows={2}
            />
            <Button
              size="sm"
              disabled={!newSurvey.siteName || !newSurvey.customerId || createSurveyMutation.isPending}
              onClick={() => createSurveyMutation.mutate()}
            >
              <Plus className="w-4 h-4 mr-1" /> Create Survey
            </Button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {surveyDetail ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{surveyDetail.survey?.siteName}</h2>
                  <p className="text-xs text-slate-500">
                    {surveyDetail.survey?.surveyNo} · {surveyDetail.survey?.siteAddress}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={surveyDetail.survey?.status}
                    variant={statusVariant(surveyDetail.survey?.status)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-sm text-slate-600 border-b pb-4">
                <div>
                  <span className="text-slate-400">Surveyor:</span> {surveyDetail.survey?.assignedTo || '—'}
                </div>
                <div>
                  <span className="text-slate-400">Scheduled:</span> {surveyDetail.survey?.scheduledDate
                    ? new Date(surveyDetail.survey.scheduledDate).toLocaleDateString()
                    : '—'}
                </div>
                <div>
                  <span className="text-slate-400">Status:</span> {surveyDetail.survey?.status}
                </div>
                <div className="col-span-3">
                  <span className="text-slate-400">Contact:</span> {surveyDetail.survey?.siteContactName || '—'}
                  {surveyDetail.survey?.siteContactPhone && ` · ${surveyDetail.survey.siteContactPhone}`}
                </div>
                {surveyDetail.survey?.notes && (
                  <div className="col-span-3 text-xs text-slate-500">
                    {surveyDetail.survey.notes}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-b pb-2">
                {tabButton('openings', 'Openings', Package, surveyDetail.openings?.length)}
                {tabButton('attachments', 'Attachments', Camera, surveyDetail.attachments?.length)}
                {tabButton('details', 'Details', ClipboardList)}
              </div>

              {activeTab === 'openings' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Opening Code (e.g. O-01, O-02)"
                      value={newOpening.openingCode}
                      onChange={(e) => setNewOpening({ ...newOpening, openingCode: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Floor / Location"
                      value={newOpening.floorLocation}
                      onChange={(e) => setNewOpening({ ...newOpening, floorLocation: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={!newOpening.openingCode || createOpeningMutation.isPending}
                      onClick={() => createOpeningMutation.mutate()}
                    >
                      Add Opening
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Width"
                      type="number"
                      step="0.1"
                      min="0"
                      value={newOpening.width}
                      onChange={(e) => setNewOpening({ ...newOpening, width: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Height"
                      type="number"
                      step="0.1"
                      min="0"
                      value={newOpening.height}
                      onChange={(e) => setNewOpening({ ...newOpening, height: e.target.value })}
                    />
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      value={newOpening.unit}
                      onChange={(e) => setNewOpening({ ...newOpening, unit: e.target.value })}
                    >
                      {OPENING_UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Thickness (mm)"
                      type="number"
                      step="0.1"
                      min="0"
                      value={newOpening.thicknessMm}
                      onChange={(e) => setNewOpening({ ...newOpening, thicknessMm: e.target.value })}
                    />
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      value={newOpening.glassType}
                      onChange={(e) => setNewOpening({ ...newOpening, glassType: e.target.value })}
                    >
                      {GLASS_TYPES.map((g) => (
                        <option key={g} value={g}>{g.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Glass Specification"
                      value={newOpening.glassSpec}
                      onChange={(e) => setNewOpening({ ...newOpening, glassSpec: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Qty"
                      type="number"
                      min="1"
                      value={newOpening.quantity}
                      onChange={(e) => setNewOpening({ ...newOpening, quantity: e.target.value })}
                    />
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="Drawing URL"
                      value={newOpening.drawingUrl}
                      onChange={(e) => setNewOpening({ ...newOpening, drawingUrl: e.target.value })}
                    />
                    <textarea
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-6"
                      placeholder="Notes"
                      value={newOpening.notes}
                      onChange={(e) => setNewOpening({ ...newOpening, notes: e.target.value })}
                      rows={2}
                    />
                  </div>

                  <div className="space-y-2">
                    {surveyDetail.openings?.map((o: { id: string; openingCode?: string; floorLocation?: string; width?: number; height?: number; unit?: string; quantity?: number; glassType?: string; areaM2?: number; areaSqft?: number; glassSpec?: string; thicknessMm?: number; drawingUrl?: string; notes?: string }) => {
                      const isExpanded = expandedOpeningId === o.id;
                      return (
                        <div key={o.id} className="border border-slate-200 rounded-lg">
                          <button
                            className="w-full text-left p-3 flex items-center justify-between gap-2"
                            onClick={() => setExpandedOpeningId(isExpanded ? '' : o.id)}
                          >
                            <div className="flex items-center gap-2">
                              <MapPin className="w-4 h-4 text-slate-400" />
                              <div>
                                <div className="font-medium text-slate-900">{o.openingCode}</div>
                                <div className="text-xs text-slate-500">
                                  {o.floorLocation || 'Site'} · {o.width}×{o.height} {o.unit} · Qty: {o.quantity}
                                  {o.glassType && ` · ${o.glassType.replace(/_/g, ' ')}`}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500">
                                Area: {o.areaM2} m² / {o.areaSqft} ft²
                              </span>
                              <XCircle className="w-4 h-4 text-slate-400 hover:text-red-500 cursor-pointer" />
                            </div>
                          </button>
                          {isExpanded && (
                            <div className="border-t border-slate-200 p-3 bg-slate-50 rounded-b-lg space-y-1 text-sm text-slate-600">
                              <div><span className="font-medium">Glass Spec:</span> {o.glassSpec || '—'}</div>
                              <div><span className="font-medium">Thickness:</span> {o.thicknessMm} mm</div>
                              <div><span className="font-medium">Unit:</span> {o.unit}</div>
                              {o.drawingUrl && (
                                <div>
                                  <span className="font-medium">Drawing:</span>{' '}
                                  <a href={o.drawingUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                                    View Drawing
                                  </a>
                                </div>
                              )}
                              {o.notes && <div><span className="font-medium">Notes:</span> {o.notes}</div>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {surveyDetail.openings?.length === 0 && (
                      <div className="text-sm text-slate-400 text-center py-6">
                        No openings recorded. Add opening measurements above.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'attachments' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm sm:col-span-2"
                      placeholder="Title"
                      value={newAttachment.title}
                      onChange={(e) => setNewAttachment({ ...newAttachment, title: e.target.value })}
                    />
                    <select
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      value={newAttachment.fileType}
                      onChange={(e) => setNewAttachment({ ...newAttachment, fileType: e.target.value })}
                    >
                      {ATTACHMENT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <input
                      className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="File URL"
                      value={newAttachment.fileUrl}
                      onChange={(e) => setNewAttachment({ ...newAttachment, fileUrl: e.target.value })}
                    />
                    <Button
                      size="sm"
                      disabled={!newAttachment.title || !newAttachment.fileUrl || addAttachmentMutation.isPending}
                      onClick={() => addAttachmentMutation.mutate()}
                    >
                      <Camera className="w-4 h-4 mr-1" /> Add Attachment
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {surveyDetail.attachments?.map((a: { id: string; title?: string; fileType: string; uploadedBy?: string; createdAt: string; fileUrl?: string }) => (
                      <div key={a.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                        <div className="flex items-center gap-3">
                          <Camera className="w-5 h-5 text-emerald-600" />
                          <div>
                            <div className="font-medium text-slate-900">{a.title}</div>
                            <div className="text-xs text-slate-500">
                              {a.fileType} · Uploaded by {a.uploadedBy} · {new Date(a.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={a.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 hover:underline text-sm"
                          >
                            Open
                          </a>
                          <StatusBadge status={a.fileType} size="sm" />
                        </div>
                      </div>
                    ))}
                    {surveyDetail.attachments?.length === 0 && (
                      <div className="text-sm text-slate-400 text-center py-6">
                        No attachments. Add photos, drawings, or specifications above.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'details' && (
                <div className="space-y-4 text-sm text-slate-600">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="font-medium text-slate-900 mb-2">Survey Information</h4>
                      <dl className="space-y-1 text-xs">
                        <div className="flex justify-between"><dt>Survey No:</dt><dd className="font-mono">{surveyDetail.survey?.surveyNo}</dd></div>
                        <div className="flex justify-between"><dt>Site Name:</dt><dd>{surveyDetail.survey?.siteName}</dd></div>
                        <div className="flex justify-between"><dt>Address:</dt><dd>{surveyDetail.survey?.siteAddress}</dd></div>
                        <div className="flex justify-between"><dt>Contact:</dt><dd>{surveyDetail.survey?.siteContactName || '—'}</dd></div>
                        <div className="flex justify-between"><dt>Phone:</dt><dd>{surveyDetail.survey?.siteContactPhone || '—'}</dd></div>
                        <div className="flex justify-between"><dt>Surveyor:</dt><dd>{surveyDetail.survey?.assignedTo || '—'}</dd></div>
                        <div className="flex justify-between"><dt>Scheduled:</dt><dd>{surveyDetail.survey?.scheduledDate ? new Date(surveyDetail.survey.scheduledDate).toLocaleDateString() : '—'}</dd></div>
                        <div className="flex justify-between"><dt>Status:</dt><dd><StatusBadge status={surveyDetail.survey?.status} size="sm" /></dd></div>
                        <div className="flex justify-between"><dt>Created:</dt><dd>{surveyDetail.survey?.createdAt ? new Date(surveyDetail.survey.createdAt).toLocaleString() : '—'}</dd></div>
                        <div className="flex justify-between"><dt>Updated:</dt><dd>{surveyDetail.survey?.updatedAt ? new Date(surveyDetail.survey.updatedAt).toLocaleString() : '—'}</dd></div>
                        <div className="flex justify-between"><dt>Revision:</dt><dd>{surveyDetail.survey?.currentRevision || 1}</dd></div>
                      </dl>
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-900 mb-2">Workflow History</h4>
                      <dl className="space-y-1 text-xs">
                        {surveyDetail.survey?.submittedAt && (
                          <div className="flex justify-between"><dt>Submitted:</dt><dd>{new Date(surveyDetail.survey.submittedAt).toLocaleString()}</dd></div>
                        )}
                        {surveyDetail.survey?.verifiedAt && (
                          <div className="flex justify-between"><dt>Verified:</dt><dd>by {surveyDetail.survey.verifiedBy} at {new Date(surveyDetail.survey.verifiedAt).toLocaleString()}</dd></div>
                        )}
                        {surveyDetail.survey?.approvedAt && (
                          <div className="flex justify-between"><dt>Approved:</dt><dd>by {surveyDetail.survey.approvedBy} at {new Date(surveyDetail.survey.approvedAt).toLocaleString()}</dd></div>
                        )}
                      </dl>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {(SURVEY_NEXT_ACTIONS[surveyDetail.survey?.status] || []).map((a) => (
                      <Button
                        key={a.action}
                        size="sm"
                        variant={a.variant}
                        disabled={transitionSurveyMutation.isPending}
                        onClick={() => handleSurveyAction(surveyDetail.survey, a.action)}
                      >
                        {a.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-slate-500 py-12 text-center">
              Select or create a survey to manage openings, attachments, and workflow.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}