import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  UserPlus,
  PhoneCall,
  MessageSquare,
  FileText,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  LifeBuoy,
  Send,
  Mail,
  Search,
  Clock,
  ShieldAlert,
  Play,
} from 'lucide-react';
import { aiApi, crmApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

type CrmTab =
  | 'leads'
  | 'customers'
  | 'tickets'
  | 'whatsapp'
  | 'email-automation'
  | 'enquiries'
  | 'follow-ups'
  | 'communications';

interface LeadScoreResult {
  leadId: string;
  score: number;
  grade: string;
  winProbability: number;
  signals: string[];
  recommendedAction: string;
}

const WHATSAPP_TEMPLATES = [
  {
    code: 'QUOTE_FOLLOWUP',
    label: 'Quotation Follow-Up',
    body: 'Hello {{customer}}, your architectural glazing quotation from Yasrah Glass is ready for review. Please reply if you would like a technical walkthrough or site measurement.',
  },
  {
    code: 'DELIVERY_SLOT',
    label: 'Site Delivery & Crane Slot',
    body: 'Hello {{customer}}, your tempered IGU batch has passed Factory QC and is scheduled for A-frame dispatch. Please confirm your site crane unloading window.',
  },
  {
    code: 'SURVEY_CONFIRM',
    label: 'Site Survey Confirmation',
    body: 'Hello {{customer}}, our Yasrah laser measurement engineer is confirmed to visit your project site tomorrow at 09:30 AM.',
  },
  {
    code: 'PAYMENT_REMINDER',
    label: 'Invoice Due Reminder',
    body: 'Hello {{customer}}, this is a friendly reminder regarding your upcoming progress invoice with Yasrah Architectural Glass. Reply for remittance copy.',
  },
];

export function CrmPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [tab, setTab] = useState<CrmTab>('leads');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [leadSearch, setLeadSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState('ALL');
  const [leadScores, setLeadScores] = useState<Record<string, LeadScoreResult>>({});
  const [activeScoreModal, setActiveScoreModal] = useState<{ company: string; result: LeadScoreResult } | null>(null);

  const [leadForm, setLeadForm] = useState({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    source: 'ARCHITECT',
    classification: 'COMMERCIAL',
    estimatedValue: '150000',
  });
  const [enquiryForm, setEnquiryForm] = useState({ customerId: '', subject: '', description: '', priority: 'NORMAL' });
  const [followUpForm, setFollowUpForm] = useState({ customerId: '', followUpType: 'CALL', scheduledAt: '', notes: '' });
  const [commForm, setCommForm] = useState({ customerId: '', channel: 'EMAIL', direction: 'OUTBOUND', subject: '', summary: '' });
  const [contactForm, setContactForm] = useState({ fullName: '', designation: '', email: '', phone: '', primary: false });

  // Tickets state
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [ticketForm, setTicketForm] = useState({
    customerId: '',
    subject: '',
    category: 'QUALITY_DOC',
    priority: 'HIGH',
    assignedTo: 'QA Compliance Team',
  });
  const [resolvingTicketId, setResolvingTicketId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // WhatsApp state
  const [waForm, setWaForm] = useState({
    customerId: '',
    phone: '+971504829100',
    templateCode: 'QUOTE_FOLLOWUP',
    message: WHATSAPP_TEMPLATES[0].body.replace('{{customer}}', 'Al Noor Facades LLC'),
  });

  const { data: leads = [] } = useQuery({ queryKey: ['crm-leads'], queryFn: () => crmApi.listLeads() });
  const { data: customers = [] } = useQuery({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: enquiries = [] } = useQuery({ queryKey: ['crm-enquiries'], queryFn: () => crmApi.listEnquiries() });
  const { data: followUps = [] } = useQuery({ queryKey: ['crm-follow-ups'], queryFn: () => crmApi.listFollowUps() });
  const { data: communications = [] } = useQuery({ queryKey: ['crm-comms'], queryFn: () => crmApi.listCommunications() });
  const { data: tickets = [] } = useQuery({ queryKey: ['crm-tickets'], queryFn: () => crmApi.listTickets() });
  const { data: emailAutomations = [] } = useQuery({
    queryKey: ['crm-email-automations'],
    queryFn: () => crmApi.listEmailAutomations(),
  });
  const { data: churnReport } = useQuery({
    queryKey: ['ai-churn-risk-crm'],
    queryFn: () => aiApi.scoreChurn(),
  });
  const { data: customerHistory } = useQuery({
    queryKey: ['crm-customer-history', selectedCustomerId],
    queryFn: () => crmApi.getCustomerHistory(selectedCustomerId!),
    enabled: Boolean(selectedCustomerId),
  });

  const createLeadMutation = useMutation({
    mutationFn: () => crmApi.createLead({ ...leadForm, estimatedValue: Number(leadForm.estimatedValue) || 0 }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      setLeadForm({
        companyName: '',
        contactName: '',
        email: '',
        phone: '',
        source: 'ARCHITECT',
        classification: 'COMMERCIAL',
        estimatedValue: '150000',
      });
      toast.success('Lead created');
    },
  });

  const updateLeadStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => crmApi.updateLeadStatus(id, status),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      toast.success(`Lead moved to ${vars.status}`);
    },
  });

  const convertLeadMutation = useMutation({
    mutationFn: (id: string) => crmApi.convertLead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      void queryClient.invalidateQueries({ queryKey: ['crm-customers'] });
      toast.success('Lead converted to customer');
    },
  });

  const scoreLeadMutation = useMutation({
    mutationFn: ({ id }: { id: string; company: string }) => crmApi.scoreLead(id),
    onSuccess: (res, vars) => {
      setLeadScores((prev) => ({ ...prev, [vars.id]: res }));
      setActiveScoreModal({ company: vars.company, result: res });
      toast.success('AI Lead Score Ready', `${vars.company}: ${res.score}/100 (Grade ${res.grade})`);
    },
  });

  const createTicketMutation = useMutation({
    mutationFn: () => {
      const cust = customers.find((c: { id: string; name?: string }) => c.id === ticketForm.customerId);
      return crmApi.createTicket({
        ...ticketForm,
        customerName: cust?.name || 'Al Noor Facades LLC',
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-tickets'] });
      setTicketForm({
        customerId: '',
        subject: '',
        category: 'QUALITY_DOC',
        priority: 'HIGH',
        assignedTo: 'QA Compliance Team',
      });
      toast.success('Support ticket logged');
    },
  });

  const resolveTicketMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => crmApi.resolveTicket(id, notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-tickets'] });
      setResolvingTicketId(null);
      setResolutionNotes('');
      toast.success('Ticket marked resolved');
    },
  });

  const sendWhatsAppMutation = useMutation({
    mutationFn: () => {
      const cust = customers.find((c: { id: string; name?: string }) => c.id === waForm.customerId);
      return crmApi.sendWhatsApp({
        customerId: waForm.customerId || undefined,
        customerName: cust?.name || 'Al Noor Facades LLC',
        phone: waForm.phone,
        templateCode: waForm.templateCode,
        message: waForm.message,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-comms'] });
      toast.success('WhatsApp dispatched', 'Message sent and logged to customer communication timeline.');
    },
  });

  const toggleAutomationMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => crmApi.toggleEmailAutomation(id, active),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-email-automations'] });
      toast.success('Email automation updated');
    },
  });

  const triggerAutomationMutation = useMutation({
    mutationFn: (id: string) => crmApi.triggerEmailAutomation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-email-automations'] });
      toast.success('Test automation triggered', 'Campaign dispatched and metrics updated.');
    },
  });

  const createEnquiryMutation = useMutation({
    mutationFn: () => crmApi.createEnquiry({ ...enquiryForm, customerId: enquiryForm.customerId || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-enquiries'] });
      setEnquiryForm({ customerId: '', subject: '', description: '', priority: 'NORMAL' });
      toast.success('Enquiry logged');
    },
  });

  const createFollowUpMutation = useMutation({
    mutationFn: () =>
      crmApi.createFollowUp({
        customerId: followUpForm.customerId || null,
        followUpType: followUpForm.followUpType,
        scheduledAt: followUpForm.scheduledAt ? new Date(followUpForm.scheduledAt).toISOString() : new Date().toISOString(),
        notes: followUpForm.notes,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-follow-ups'] });
      setFollowUpForm({ customerId: '', followUpType: 'CALL', scheduledAt: '', notes: '' });
      toast.success('Follow-up scheduled');
    },
  });

  const completeFollowUpMutation = useMutation({
    mutationFn: (id: string) => crmApi.completeFollowUp(id, 'Completed'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-follow-ups'] });
      toast.success('Follow-up completed');
    },
  });

  const logCommMutation = useMutation({
    mutationFn: () => crmApi.logCommunication({ ...commForm, customerId: commForm.customerId || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-comms'] });
      setCommForm({ customerId: '', channel: 'EMAIL', direction: 'OUTBOUND', subject: '', summary: '' });
      toast.success('Communication logged');
    },
  });

  const addContactMutation = useMutation({
    mutationFn: () => crmApi.addContact(selectedCustomerId!, contactForm),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-customer-history', selectedCustomerId] });
      setContactForm({ fullName: '', designation: '', email: '', phone: '', primary: false });
      toast.success('Contact added');
    },
  });

  const filteredLeads = useMemo(() => {
    return leads.filter((l: Record<string, unknown>) => {
      const company = String(l.companyName ?? l.company_name ?? '').toLowerCase();
      const contact = String(l.contactName ?? l.contact_name ?? '').toLowerCase();
      const status = String(l.status ?? '');
      const matchesSearch = !leadSearch.trim() || company.includes(leadSearch.toLowerCase()) || contact.includes(leadSearch.toLowerCase());
      const matchesStatus = leadStatusFilter === 'ALL' || status === leadStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [leads, leadSearch, leadStatusFilter]);

  const filteredTickets = useMemo(
    () => (ticketFilter === 'ALL' ? tickets : tickets.filter((t) => t.status === ticketFilter)),
    [tickets, ticketFilter]
  );

  const openTicketCount = tickets.filter((t) => t.status !== 'RESOLVED').length;
  const activeAutomationCount = emailAutomations.filter((a) => a.active).length;

  const churnByCustomerId = useMemo(() => {
    const map: Record<string, { churnRiskScore: number; riskTier: string; retentionAction: string }> = {};
    for (const acc of churnReport?.accounts ?? []) {
      map[acc.customerId] = acc;
    }
    return map;
  }, [churnReport]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold page-title">CRM & Customer Operations</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            AI lead scoring, Customer 360° churn intelligence, SLA support desk, WhatsApp templates, and email automation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/ai-intelligence" className="btn-secondary text-xs">
            <Sparkles className="w-3.5 h-3.5" /> AI Hub
          </Link>
          <Link to="/sales" className="btn-primary text-xs">
            Sales Pipeline <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card">
          <div className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">Active Leads</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{leads.length}</div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">AI-009 scoring enabled</div>
        </div>
        <div className="card">
          <div className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">Accounts (360°)</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{customers.length}</div>
          <div className="text-xs text-emerald-600 mt-0.5">
            {churnReport ? `${churnReport.portfolioRetentionPct}% portfolio retention` : 'Retention tracked'}
          </div>
        </div>
        <div className="card">
          <div className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">Open Support Tickets</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{openTicketCount}</div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">{tickets.length} total SLA tickets</div>
        </div>
        <div className="card">
          <div className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">Email Automations</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">
            {activeAutomationCount}/{emailAutomations.length}
          </div>
          <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">Active lifecycle triggers</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
        {(
          [
            ['leads', `Leads (${leads.length})`, UserPlus],
            ['customers', `Customers & 360° (${customers.length})`, Users],
            ['tickets', `Support Tickets (${openTicketCount})`, LifeBuoy],
            ['whatsapp', 'WhatsApp Studio', Send],
            ['email-automation', 'Email Automation', Mail],
            ['enquiries', `Enquiries (${enquiries.length})`, FileText],
            ['follow-ups', `Follow-ups (${followUps.length})`, PhoneCall],
            ['communications', 'Communications', MessageSquare],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === key
                ? 'bg-[var(--color-brand-primary)] text-white'
                : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border-subtle)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">New Lead</h2>
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={leadForm.companyName} onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })} />
            </div>
            <div>
              <label className="label">Contact Name</label>
              <input className="input" value={leadForm.contactName} onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Email</label>
                <input className="input" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Source</label>
                <select className="input" value={leadForm.source} onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}>
                  <option value="ARCHITECT">Architect Referral</option>
                  <option value="REFERRAL">Partner Referral</option>
                  <option value="WEBSITE">Website Tender</option>
                  <option value="DIRECT">Direct Outreach</option>
                </select>
              </div>
              <div>
                <label className="label">Classification</label>
                <select className="input" value={leadForm.classification} onChange={(e) => setLeadForm({ ...leadForm, classification: e.target.value })}>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="CONTRACTOR">Contractor</option>
                  <option value="DEVELOPER">Developer</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Est. Value (AED)</label>
              <input type="number" className="input font-mono" value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })} />
            </div>
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!leadForm.companyName || !leadForm.contactName || createLeadMutation.isPending}
              onClick={() => createLeadMutation.mutate()}
            >
              Create Lead
            </button>
          </div>

          <div className="lg:col-span-2 card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Leads Pipeline ({filteredLeads.length})</h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <input
                    className="input pl-8 py-1.5 text-xs w-44"
                    placeholder="Search company or contact..."
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                  />
                </div>
                <select
                  className="input py-1.5 text-xs w-36"
                  value={leadStatusFilter}
                  onChange={(e) => setLeadStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="NEW">New</option>
                  <option value="CONTACTED">Contacted</option>
                  <option value="QUALIFIED">Qualified</option>
                  <option value="CONVERTED">Converted</option>
                </select>
              </div>
            </div>

            {activeScoreModal && (
              <div className="p-3.5 rounded-lg border border-blue-500/30 bg-blue-500/5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-semibold">AI-009 Lead Score — {activeScoreModal.company}</span>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    onClick={() => setActiveScoreModal(null)}
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <span className="font-mono font-bold text-blue-700">
                    Score: {activeScoreModal.result.score}/100 (Grade {activeScoreModal.result.grade})
                  </span>
                  <span className="font-mono text-emerald-700">Win Probability: {activeScoreModal.result.winProbability}%</span>
                </div>
                <ul className="text-xs text-[var(--color-text-secondary)] list-disc pl-4 space-y-0.5">
                  {activeScoreModal.result.signals.map((sig) => (
                    <li key={sig}>{sig}</li>
                  ))}
                </ul>
                <div className="text-xs font-medium text-[var(--color-text-primary)]">
                  Recommended Action: {activeScoreModal.result.recommendedAction}
                </div>
              </div>
            )}

            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Lead #</th>
                    <th>Company</th>
                    <th>Value (AED)</th>
                    <th>AI Score</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map(
                    (l: {
                      id: string;
                      leadNo?: string;
                      lead_no?: string;
                      companyName?: string;
                      company_name?: string;
                      contactName?: string;
                      contact_name?: string;
                      estimatedValue?: number;
                      estimated_value?: number;
                      status: string;
                      convertedCustomerId?: string;
                      converted_customer_id?: string;
                    }) => {
                      const convertedCustomerId = l.convertedCustomerId ?? l.converted_customer_id;
                      const company = l.companyName ?? l.company_name ?? 'Lead';
                      const scored = leadScores[l.id];
                      return (
                        <tr key={l.id}>
                          <td className="font-mono text-xs">{l.leadNo ?? l.lead_no}</td>
                          <td>
                            <div className="font-medium">{company}</div>
                            <div className="text-xs text-[var(--color-text-muted)]">{l.contactName ?? l.contact_name}</div>
                          </td>
                          <td className="font-mono tabular-nums">{Number(l.estimatedValue ?? l.estimated_value ?? 0).toLocaleString()}</td>
                          <td>
                            {scored ? (
                              <button
                                type="button"
                                onClick={() => setActiveScoreModal({ company, result: scored })}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-semibold bg-blue-500/10 text-blue-700"
                              >
                                {scored.score} ({scored.grade})
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-secondary text-xs py-1 px-2"
                                onClick={() => scoreLeadMutation.mutate({ id: l.id, company })}
                              >
                                <Sparkles className="w-3 h-3" /> Score
                              </button>
                            )}
                          </td>
                          <td>
                            <span className="badge-info">{l.status}</span>
                          </td>
                          <td>
                            {!convertedCustomerId ? (
                              <div className="flex flex-wrap items-center gap-1">
                                {l.status === 'NEW' && (
                                  <button
                                    type="button"
                                    className="btn-secondary text-xs py-1 px-2"
                                    onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'CONTACTED' })}
                                  >
                                    Contact
                                  </button>
                                )}
                                {(l.status === 'NEW' || l.status === 'CONTACTED') && (
                                  <button
                                    type="button"
                                    className="btn-secondary text-xs py-1 px-2"
                                    onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'QUALIFIED' })}
                                  >
                                    Qualify
                                  </button>
                                )}
                                {l.status === 'QUALIFIED' && (
                                  <button
                                    type="button"
                                    className="btn-primary text-xs py-1 px-2"
                                    onClick={() => convertLeadMutation.mutate(l.id)}
                                  >
                                    Convert <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="badge-success">Converted</span>
                                <Link
                                  to={`/sales?tab=quotations&customerId=${convertedCustomerId}`}
                                  className="btn-secondary text-xs py-1 px-2"
                                >
                                  Quote <ArrowRight className="w-3 h-3" />
                                </Link>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )}
                  {filteredLeads.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center text-[var(--color-text-muted)] py-6">
                        No matching leads found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card">
            <h2 className="text-base font-semibold mb-3">Customers ({customers.length})</h2>
            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {customers.map((c: { id: string; code?: string; name?: string; email?: string; phone?: string; classification?: string }) => {
                const churn = churnByCustomerId[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      selectedCustomerId === c.id
                        ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary-light)]/40'
                        : 'border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{c.name}</span>
                      {churn && (
                        <span
                          className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                            churn.riskTier === 'HIGH'
                              ? 'bg-rose-500/15 text-rose-700'
                              : churn.riskTier === 'MEDIUM'
                                ? 'bg-amber-500/15 text-amber-700'
                                : 'bg-emerald-500/15 text-emerald-700'
                          }`}
                        >
                          Churn {churn.churnRiskScore}%
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-1">
                      {c.code || '—'} · {c.email || c.phone || 'No contact info'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 card space-y-4">
            {customerHistory ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
                  <div>
                    <h2 className="text-lg font-bold">{customerHistory.customer?.name}</h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Code: {customerHistory.customer?.code || '—'} · TRN: {customerHistory.customer?.trnNumber || '—'} · Payment Terms:{' '}
                      {customerHistory.customer?.paymentTermsDays} days
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/sales?tab=quotations&customerId=${customerHistory.customer?.id ?? ''}`}
                      className="btn-primary text-xs py-1.5 px-2.5"
                    >
                      New Quotation <ArrowRight className="w-3 h-3" />
                    </Link>
                    <button
                      type="button"
                      className="btn-secondary text-xs py-1.5 px-2.5"
                      onClick={() => {
                        setWaForm((prev) => ({
                          ...prev,
                          customerId: customerHistory.customer?.id ?? '',
                          message: WHATSAPP_TEMPLATES[0].body.replace('{{customer}}', customerHistory.customer?.name || 'Customer'),
                        }));
                        setTab('whatsapp');
                      }}
                    >
                      <Send className="w-3 h-3" /> WhatsApp
                    </button>
                  </div>
                </div>

                {selectedCustomerId && churnByCustomerId[selectedCustomerId] && (
                  <div className="p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-xs space-y-0.5">
                      <div className="font-semibold">
                        AI-014 Retention Intelligence — Risk Score {churnByCustomerId[selectedCustomerId].churnRiskScore}/100 (
                        {churnByCustomerId[selectedCustomerId].riskTier})
                      </div>
                      <div className="text-[var(--color-text-secondary)]">
                        {churnByCustomerId[selectedCustomerId].retentionAction}
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold mb-2">Contacts ({customerHistory.contacts?.length || 0})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-3">
                    <input className="input" placeholder="Full name" value={contactForm.fullName} onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })} />
                    <input className="input" placeholder="Designation" value={contactForm.designation} onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })} />
                    <input className="input" placeholder="Email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
                    <input className="input" placeholder="Phone" value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
                    <button type="button" className="btn-primary" disabled={!contactForm.fullName} onClick={() => addContactMutation.mutate()}>
                      Add
                    </button>
                  </div>
                  <div className="space-y-1">
                    {(customerHistory.contacts || []).map(
                      (ct: { id: string; fullName?: string; designation?: string; email?: string; phone?: string }) => (
                        <div key={ct.id} className="text-xs p-2 rounded bg-[var(--color-bg-primary)] flex justify-between">
                          <span>
                            <strong>{ct.fullName}</strong> {ct.designation ? `(${ct.designation})` : ''}
                          </span>
                          <span className="text-[var(--color-text-muted)]">
                            {ct.email} · {ct.phone}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <h3 className="text-sm font-semibold mb-2">Recent Enquiries ({customerHistory.enquiries?.length || 0})</h3>
                    {(customerHistory.enquiries || []).map((e: { id: string; enquiryNo?: string; subject?: string; status?: string }) => (
                      <div key={e.id} className="text-xs p-2 border-b border-[var(--color-border-subtle)]">
                        {e.enquiryNo} — {e.subject} ({e.status})
                      </div>
                    ))}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold mb-2">Communications ({customerHistory.communications?.length || 0})</h3>
                    {(customerHistory.communications || []).map((cm: { id: string; channel?: string; subject?: string }) => (
                      <div key={cm.id} className="text-xs p-2 border-b border-[var(--color-border-subtle)]">
                        [{cm.channel}] {cm.subject}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center text-sm text-[var(--color-text-muted)] py-12">
                Select a customer to view their 360° profile, AI churn risk, contacts, and communication history.
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Log Support Ticket (CRM-013)</h2>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={ticketForm.customerId} onChange={(e) => setTicketForm({ ...ticketForm, customerId: e.target.value })}>
                <option value="">-- Select Customer --</option>
                {customers.map((c: { id: string; name?: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Subject</label>
              <input
                className="input"
                placeholder="e.g. EN 1279 Argon test cert or delivery slot"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Category</label>
                <select className="input" value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}>
                  <option value="QUALITY_DOC">Quality / Certs</option>
                  <option value="LOGISTICS">Delivery / Crane</option>
                  <option value="REPLACEMENT">Glass Replacement</option>
                  <option value="BILLING">Invoice / Billing</option>
                </select>
              </div>
              <div>
                <label className="label">Priority (SLA)</label>
                <select className="input" value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}>
                  <option value="CRITICAL">Critical (4h)</option>
                  <option value="HIGH">High (8h)</option>
                  <option value="MEDIUM">Medium (24h)</option>
                  <option value="LOW">Low (48h)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Assigned Desk</label>
              <input className="input" value={ticketForm.assignedTo} onChange={(e) => setTicketForm({ ...ticketForm, assignedTo: e.target.value })} />
            </div>
            <button
              type="button"
              className="btn-primary w-full"
              disabled={!ticketForm.subject || createTicketMutation.isPending}
              onClick={() => createTicketMutation.mutate()}
            >
              Create SLA Ticket
            </button>
          </div>

          <div className="lg:col-span-2 card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Customer Support Queue ({filteredTickets.length})</h2>
              <div className="flex gap-1.5">
                {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTicketFilter(st)}
                    className={`px-2.5 py-1 rounded text-xs font-medium ${
                      ticketFilter === st ? 'bg-[var(--color-brand-primary)] text-white' : 'bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {resolvingTicketId && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                <div className="text-xs font-semibold">Resolve Support Ticket</div>
                <input
                  className="input text-xs"
                  placeholder="Enter resolution summary confirmed with customer..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-primary text-xs py-1 px-3"
                    onClick={() =>
                      resolveTicketMutation.mutate({
                        id: resolvingTicketId,
                        notes: resolutionNotes || 'Resolved within SLA window.',
                      })
                    }
                  >
                    Confirm Resolution
                  </button>
                  <button type="button" className="btn-secondary text-xs py-1 px-3" onClick={() => setResolvingTicketId(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Ticket #</th>
                    <th>Customer & Issue</th>
                    <th>Priority / SLA</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((t) => (
                    <tr key={t.id}>
                      <td className="font-mono text-xs">{t.ticketNo}</td>
                      <td>
                        <div className="font-medium">{t.subject}</div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {t.customerName} · {t.assignedTo}
                        </div>
                        {t.resolutionNotes && <div className="text-xs text-emerald-700 mt-0.5">Resolution: {t.resolutionNotes}</div>}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className={t.priority === 'CRITICAL' || t.priority === 'HIGH' ? 'badge-warning' : 'badge-neutral'}>{t.priority}</span>
                          <span className="inline-flex items-center gap-0.5 text-[var(--color-text-muted)] font-mono">
                            <Clock className="w-3 h-3" /> {t.slaHours}h
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={t.status === 'RESOLVED' ? 'badge-success' : 'badge-info'}>{t.status}</span>
                      </td>
                      <td>
                        {t.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            className="btn-secondary text-xs py-1 px-2"
                            onClick={() => {
                              setResolvingTicketId(t.id);
                              setResolutionNotes('');
                            }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">WhatsApp Business Templates (CRM-014)</h2>
            <p className="text-xs text-[var(--color-text-muted)]">Pre-approved Meta Business message templates with auto-logging to Customer 360°.</p>
            <div className="space-y-2">
              {WHATSAPP_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.code}
                  type="button"
                  onClick={() => {
                    const cust = customers.find((c: { id: string; name?: string }) => c.id === waForm.customerId);
                    setWaForm({
                      ...waForm,
                      templateCode: tpl.code,
                      message: tpl.body.replace('{{customer}}', cust?.name || 'Al Noor Facades LLC'),
                    });
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                    waForm.templateCode === tpl.code
                      ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary-light)]/40'
                      : 'border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-primary)]'
                  }`}
                >
                  <div className="font-semibold">{tpl.label}</div>
                  <div className="text-[var(--color-text-muted)] line-clamp-2 mt-0.5">{tpl.body}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 card space-y-4">
            <h2 className="text-base font-semibold">Dispatch WhatsApp Message</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Customer</label>
                <select
                  className="input"
                  value={waForm.customerId}
                  onChange={(e) => {
                    const cust = customers.find((c: { id: string; name?: string; phone?: string }) => c.id === e.target.value);
                    const tpl = WHATSAPP_TEMPLATES.find((t) => t.code === waForm.templateCode) ?? WHATSAPP_TEMPLATES[0];
                    setWaForm({
                      ...waForm,
                      customerId: e.target.value,
                      phone: cust?.phone || waForm.phone,
                      message: tpl.body.replace('{{customer}}', cust?.name || 'Valued Client'),
                    });
                  }}
                >
                  <option value="">-- Select Customer --</option>
                  {customers.map((c: { id: string; name?: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Recipient WhatsApp Number (E.164)</label>
                <input className="input font-mono" value={waForm.phone} onChange={(e) => setWaForm({ ...waForm, phone: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Message Preview</label>
              <textarea className="input" rows={4} value={waForm.message} onChange={(e) => setWaForm({ ...waForm, message: e.target.value })} />
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={!waForm.phone || !waForm.message || sendWhatsAppMutation.isPending}
              onClick={() => sendWhatsAppMutation.mutate()}
            >
              <Send className="w-4 h-4" /> Send via WhatsApp Business API
            </button>
          </div>
        </div>
      )}

      {tab === 'email-automation' && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Lifecycle Email Automation Triggers (CRM-012)</h2>
              <p className="text-xs text-[var(--color-text-muted)]">Automated drip campaigns triggered by lead creation, quotation expiry, and site handover sign-off.</p>
            </div>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Workflow Name</th>
                  <th>Trigger Event</th>
                  <th>Delay</th>
                  <th>Sent</th>
                  <th>Open Rate</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {emailAutomations.map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <div className="font-medium">{rule.name}</div>
                      <div className="text-xs text-[var(--color-text-muted)]">Subject: {rule.templateSubject}</div>
                    </td>
                    <td className="font-mono text-xs">{rule.triggerEvent}</td>
                    <td className="font-mono text-xs">{rule.delayHours}h</td>
                    <td className="font-mono tabular-nums">{rule.sentCount}</td>
                    <td className="font-mono tabular-nums text-emerald-700">{rule.openRatePct}%</td>
                    <td>
                      <span className={rule.active ? 'badge-success' : 'badge-neutral'}>{rule.active ? 'ACTIVE' : 'PAUSED'}</span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="btn-secondary text-xs py-1 px-2"
                          onClick={() => toggleAutomationMutation.mutate({ id: rule.id, active: !rule.active })}
                        >
                          {rule.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          className="btn-primary text-xs py-1 px-2"
                          onClick={() => triggerAutomationMutation.mutate(rule.id)}
                        >
                          <Play className="w-3 h-3" /> Test Run
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'enquiries' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Log Enquiry</h2>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={enquiryForm.customerId} onChange={(e) => setEnquiryForm({ ...enquiryForm, customerId: e.target.value })}>
                <option value="">-- Select Customer --</option>
                {customers.map((c: { id: string; name?: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Subject</label>
              <input className="input" value={enquiryForm.subject} onChange={(e) => setEnquiryForm({ ...enquiryForm, subject: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input" rows={3} value={enquiryForm.description} onChange={(e) => setEnquiryForm({ ...enquiryForm, description: e.target.value })} />
            </div>
            <button type="button" className="btn-primary w-full" disabled={!enquiryForm.subject} onClick={() => createEnquiryMutation.mutate()}>
              Save Enquiry
            </button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">CRM Enquiries ({enquiries.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Enquiry #</th>
                    <th>Subject</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Next Step</th>
                  </tr>
                </thead>
                <tbody>
                  {enquiries.map((e: { id: string; enquiryNo?: string; subject?: string; priority?: string; status?: string; customerId?: string }) => (
                    <tr key={e.id}>
                      <td className="font-mono text-xs">{e.enquiryNo}</td>
                      <td>{e.subject}</td>
                      <td>
                        <span className="badge-neutral">{e.priority}</span>
                      </td>
                      <td>
                        <span className="badge-info">{e.status}</span>
                      </td>
                      <td>
                        <Link
                          to={e.customerId ? `/sales?tab=quotations&customerId=${e.customerId}` : '/sales?tab=quotations'}
                          className="btn-secondary text-xs py-1 px-2"
                        >
                          Quote <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {enquiries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">
                        No enquiries yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'follow-ups' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Schedule Follow-up</h2>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={followUpForm.customerId} onChange={(e) => setFollowUpForm({ ...followUpForm, customerId: e.target.value })}>
                <option value="">-- Optional --</option>
                {customers.map((c: { id: string; name?: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Type</label>
              <select className="input" value={followUpForm.followUpType} onChange={(e) => setFollowUpForm({ ...followUpForm, followUpType: e.target.value })}>
                <option value="CALL">Call</option>
                <option value="EMAIL">Email</option>
                <option value="MEETING">Meeting</option>
                <option value="SITE_VISIT">Site Visit</option>
              </select>
            </div>
            <div>
              <label className="label">Date & Time</label>
              <input type="datetime-local" className="input" value={followUpForm.scheduledAt} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledAt: e.target.value })} />
            </div>
            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2} value={followUpForm.notes} onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })} />
            </div>
            <button type="button" className="btn-primary w-full" onClick={() => createFollowUpMutation.mutate()}>
              Schedule
            </button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Follow-ups ({followUps.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Scheduled</th>
                    <th>Notes</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {followUps.map((f: { id: string; followUpType?: string; scheduledAt: string; notes?: string; status?: string }) => (
                    <tr key={f.id}>
                      <td>{f.followUpType}</td>
                      <td className="text-xs">{new Date(f.scheduledAt).toLocaleString()}</td>
                      <td className="text-xs">{f.notes || '—'}</td>
                      <td>
                        <span className={f.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}>{f.status}</span>
                      </td>
                      <td>
                        {f.status !== 'COMPLETED' && (
                          <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => completeFollowUpMutation.mutate(f.id)}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {followUps.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">
                        No follow-ups scheduled.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'communications' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">Log Communication</h2>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={commForm.customerId} onChange={(e) => setCommForm({ ...commForm, customerId: e.target.value })}>
                <option value="">-- Optional --</option>
                {customers.map((c: { id: string; name?: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Channel</label>
                <select className="input" value={commForm.channel} onChange={(e) => setCommForm({ ...commForm, channel: e.target.value })}>
                  <option value="EMAIL">Email</option>
                  <option value="PHONE">Phone</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="MEETING">Meeting</option>
                </select>
              </div>
              <div>
                <label className="label">Direction</label>
                <select className="input" value={commForm.direction} onChange={(e) => setCommForm({ ...commForm, direction: e.target.value })}>
                  <option value="OUTBOUND">Outbound</option>
                  <option value="INBOUND">Inbound</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Subject</label>
              <input className="input" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} />
            </div>
            <div>
              <label className="label">Summary</label>
              <textarea className="input" rows={2} value={commForm.summary} onChange={(e) => setCommForm({ ...commForm, summary: e.target.value })} />
            </div>
            <button type="button" className="btn-primary w-full" disabled={!commForm.subject} onClick={() => logCommMutation.mutate()}>
              Log
            </button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Communication Log ({communications.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Direction</th>
                    <th>Subject</th>
                    <th>Logged At</th>
                  </tr>
                </thead>
                <tbody>
                  {communications.map((c: { id: string; channel?: string; direction?: string; subject?: string; loggedAt?: string; created_at?: string }) => (
                    <tr key={c.id}>
                      <td>
                        <span className="badge-neutral">{c.channel}</span>
                      </td>
                      <td>{c.direction}</td>
                      <td>{c.subject}</td>
                      <td className="text-xs">{new Date(c.loggedAt ?? c.created_at ?? Date.now()).toLocaleString()}</td>
                    </tr>
                  ))}
                  {communications.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">
                        No communications logged.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
