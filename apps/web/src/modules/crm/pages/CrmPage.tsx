import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, PhoneCall, MessageSquare, FileText, CheckCircle2, ArrowRight } from 'lucide-react';
import { crmApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

type CrmTab = 'leads' | 'customers' | 'enquiries' | 'follow-ups' | 'communications';

export function CrmPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [tab, setTab] = useState<CrmTab>('leads');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const [leadForm, setLeadForm] = useState({ companyName: '', contactName: '', email: '', phone: '', source: 'DIRECT', classification: 'COMMERCIAL', estimatedValue: '0' });
  const [enquiryForm, setEnquiryForm] = useState({ customerId: '', subject: '', description: '', priority: 'NORMAL' });
  const [followUpForm, setFollowUpForm] = useState({ customerId: '', followUpType: 'CALL', scheduledAt: '', notes: '' });
  const [commForm, setCommForm] = useState({ customerId: '', channel: 'EMAIL', direction: 'OUTBOUND', subject: '', summary: '' });
  const [contactForm, setContactForm] = useState({ fullName: '', designation: '', email: '', phone: '', primary: false });

  const { data: leads = [] } = useQuery({ queryKey: ['crm-leads'], queryFn: () => crmApi.listLeads() });
  const { data: customers = [] } = useQuery({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: enquiries = [] } = useQuery({ queryKey: ['crm-enquiries'], queryFn: () => crmApi.listEnquiries() });
  const { data: followUps = [] } = useQuery({ queryKey: ['crm-follow-ups'], queryFn: () => crmApi.listFollowUps() });
  const { data: communications = [] } = useQuery({ queryKey: ['crm-comms'], queryFn: () => crmApi.listCommunications() });
  const { data: customerHistory } = useQuery({
    queryKey: ['crm-customer-history', selectedCustomerId],
    queryFn: () => crmApi.getCustomerHistory(selectedCustomerId!),
    enabled: Boolean(selectedCustomerId),
  });

  const createLeadMutation = useMutation({
    mutationFn: () => crmApi.createLead({ ...leadForm, estimatedValue: Number(leadForm.estimatedValue) || 0 }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-leads'] });
      setLeadForm({ companyName: '', contactName: '', email: '', phone: '', source: 'DIRECT', classification: 'COMMERCIAL', estimatedValue: '0' });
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

  const createEnquiryMutation = useMutation({
    mutationFn: () => crmApi.createEnquiry({ ...enquiryForm, customerId: enquiryForm.customerId || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crm-enquiries'] });
      setEnquiryForm({ customerId: '', subject: '', description: '', priority: 'NORMAL' });
      toast.success('Enquiry logged');
    },
  });

  const createFollowUpMutation = useMutation({
    mutationFn: () => crmApi.createFollowUp({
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold page-title">CRM & Customer Management</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">Leads, customer profiles, contacts, enquiries, follow-ups, and communication history.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
        {([
          ['leads', 'Leads', UserPlus],
          ['customers', 'Customers & 360°', Users],
          ['enquiries', 'Enquiries', FileText],
          ['follow-ups', 'Follow-ups', PhoneCall],
          ['communications', 'Communications', MessageSquare],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-[var(--color-brand-primary)] text-white'
                : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border-subtle)]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">New Lead</h2>
            <div><label className="label">Company Name</label><input className="input" value={leadForm.companyName} onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })} /></div>
            <div><label className="label">Contact Name</label><input className="input" value={leadForm.contactName} onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Email</label><input className="input" value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} /></div>
              <div><label className="label">Phone</label><input className="input" value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Classification</label>
                <select className="input" value={leadForm.classification} onChange={(e) => setLeadForm({ ...leadForm, classification: e.target.value })}>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="CONTRACTOR">Contractor</option>
                  <option value="DEVELOPER">Developer</option>
                </select>
              </div>
              <div><label className="label">Est. Value (AED)</label><input type="number" className="input" value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })} /></div>
            </div>
            <button type="button" className="btn-primary w-full" disabled={!leadForm.companyName || !leadForm.contactName || createLeadMutation.isPending} onClick={() => createLeadMutation.mutate()}>
              Create Lead
            </button>
          </div>

          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Leads ({leads.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr><th>Lead #</th><th>Company</th><th>Contact</th><th>Class</th><th>Value</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {leads.map((l: { id: string; leadNo?: string; lead_no?: string; companyName?: string; company_name?: string; contactName?: string; contact_name?: string; classification?: string; estimatedValue?: number; estimated_value?: number; status: string; convertedCustomerId?: string; converted_customer_id?: string }) => {
                    const convertedCustomerId = l.convertedCustomerId ?? l.converted_customer_id;
                    return (
                    <tr key={l.id}>
                      <td className="font-mono text-xs">{l.leadNo ?? l.lead_no}</td>
                      <td className="font-medium">{l.companyName ?? l.company_name}</td>
                      <td>{l.contactName ?? l.contact_name}</td>
                      <td><span className="badge-neutral">{l.classification}</span></td>
                      <td>{Number(l.estimatedValue ?? l.estimated_value ?? 0).toLocaleString()}</td>
                      <td><span className="badge-info">{l.status}</span></td>
                      <td>
                        {!convertedCustomerId ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {l.status === 'NEW' && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'CONTACTED' })}>
                                Contact
                              </button>
                            )}
                            {(l.status === 'NEW' || l.status === 'CONTACTED') && (
                              <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'QUALIFIED' })}>
                                Qualify
                              </button>
                            )}
                            {l.status === 'QUALIFIED' && (
                              <button type="button" className="btn-primary text-xs py-1 px-2" onClick={() => convertLeadMutation.mutate(l.id)}>
                                Convert <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                            {(l.status === 'NEW' || l.status === 'CONTACTED' || l.status === 'QUALIFIED') && (
                              <>
                                <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'DISQUALIFIED' })}>
                                  Disqualify
                                </button>
                                <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => updateLeadStatusMutation.mutate({ id: l.id, status: 'LOST' })}>
                                  Lost
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="badge-success">Converted</span>
                            <Link to={`/sales?tab=quotations&customerId=${convertedCustomerId}`} className="btn-secondary text-xs py-1 px-2">
                              Quote <ArrowRight className="w-3 h-3" />
                            </Link>
                          </div>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                  {leads.length === 0 && <tr><td colSpan={7} className="text-center text-[var(--color-text-muted)] py-6">No leads recorded yet.</td></tr>}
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
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {customers.map((c: { id: string; code?: string; name?: string; email?: string; phone?: string; classification?: string }) => (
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
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{c.name}</span>
                    <span className="badge-neutral">{c.classification || 'STANDARD'}</span>
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] mt-1">{c.code || '—'} · {c.email || c.phone || 'No contact info'}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 card space-y-4">
            {customerHistory ? (
              <>
                <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-3">
                  <div>
                    <h2 className="text-lg font-bold">{customerHistory.customer?.name}</h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Code: {customerHistory.customer?.code || '—'} · TRN: {customerHistory.customer?.trnNumber || '—'} · Payment Terms: {customerHistory.customer?.paymentTermsDays} days
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/sales?tab=quotations&customerId=${customerHistory.customer?.id ?? ''}`} className="btn-primary text-xs py-1.5 px-2.5">
                      New Quotation <ArrowRight className="w-3 h-3" />
                    </Link>
                    <Link to="/estimation" className="btn-secondary text-xs py-1.5 px-2.5">
                      Estimate
                    </Link>
                    <span className="badge-info">{customerHistory.customer?.classification}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold mb-2">Contacts ({customerHistory.contacts?.length || 0})</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-3">
                    <input className="input" placeholder="Full name" value={contactForm.fullName} onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })} />
                    <input className="input" placeholder="Designation" value={contactForm.designation} onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })} />
                    <input className="input" placeholder="Email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
                    <input className="input" placeholder="Phone" value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
                    <button type="button" className="btn-primary" disabled={!contactForm.fullName} onClick={() => addContactMutation.mutate()}>Add</button>
                  </div>
                  <div className="space-y-1">
                    {(customerHistory.contacts || []).map((ct: { id: string; fullName?: string; designation?: string; email?: string; phone?: string }) => (
                      <div key={ct.id} className="text-xs p-2 rounded bg-[var(--color-bg-primary)] flex justify-between">
                        <span><strong>{ct.fullName}</strong> {ct.designation ? `(${ct.designation})` : ''}</span>
                        <span className="text-[var(--color-text-muted)]">{ct.email} · {ct.phone}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <h3 className="text-sm font-semibold mb-2">Recent Enquiries ({customerHistory.enquiries?.length || 0})</h3>
                    {(customerHistory.enquiries || []).map((e: { id: string; enquiryNo?: string; subject?: string; status?: string }) => (
                      <div key={e.id} className="text-xs p-2 border-b border-[var(--color-border-subtle)]">{e.enquiryNo} — {e.subject} ({e.status})</div>
                    ))}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold mb-2">Communications ({customerHistory.communications?.length || 0})</h3>
                    {(customerHistory.communications || []).map((cm: { id: string; channel?: string; subject?: string }) => (
                      <div key={cm.id} className="text-xs p-2 border-b border-[var(--color-border-subtle)]">[{cm.channel}] {cm.subject}</div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center text-sm text-[var(--color-text-muted)] py-12">Select a customer to view their 360° profile, contacts, and history.</div>
            )}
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
                {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="label">Subject</label><input className="input" value={enquiryForm.subject} onChange={(e) => setEnquiryForm({ ...enquiryForm, subject: e.target.value })} /></div>
            <div><label className="label">Description</label><textarea className="input" rows={3} value={enquiryForm.description} onChange={(e) => setEnquiryForm({ ...enquiryForm, description: e.target.value })} /></div>
            <button type="button" className="btn-primary w-full" disabled={!enquiryForm.subject} onClick={() => createEnquiryMutation.mutate()}>Save Enquiry</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">CRM Enquiries ({enquiries.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Enquiry #</th><th>Subject</th><th>Priority</th><th>Status</th><th>Next Step</th></tr></thead>
                <tbody>
                  {enquiries.map((e: { id: string; enquiryNo?: string; subject?: string; priority?: string; status?: string; customerId?: string }) => (
                    <tr key={e.id}>
                      <td className="font-mono text-xs">{e.enquiryNo}</td>
                      <td>{e.subject}</td>
                      <td><span className="badge-neutral">{e.priority}</span></td>
                      <td><span className="badge-info">{e.status}</span></td>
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
                  {enquiries.length === 0 && <tr><td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">No enquiries yet.</td></tr>}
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
                {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Type</label>
              <select className="input" value={followUpForm.followUpType} onChange={(e) => setFollowUpForm({ ...followUpForm, followUpType: e.target.value })}>
                <option value="CALL">Call</option><option value="EMAIL">Email</option><option value="MEETING">Meeting</option><option value="SITE_VISIT">Site Visit</option>
              </select>
            </div>
            <div><label className="label">Date & Time</label><input type="datetime-local" className="input" value={followUpForm.scheduledAt} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledAt: e.target.value })} /></div>
            <div><label className="label">Notes</label><textarea className="input" rows={2} value={followUpForm.notes} onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })} /></div>
            <button type="button" className="btn-primary w-full" onClick={() => createFollowUpMutation.mutate()}>Schedule</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Follow-ups ({followUps.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Type</th><th>Scheduled</th><th>Notes</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {followUps.map((f: { id: string; followUpType?: string; scheduledAt: string; notes?: string; status?: string }) => (
                    <tr key={f.id}>
                      <td>{f.followUpType}</td>
                      <td className="text-xs">{new Date(f.scheduledAt).toLocaleString()}</td>
                      <td className="text-xs">{f.notes || '—'}</td>
                      <td><span className={f.status === 'COMPLETED' ? 'badge-success' : 'badge-warning'}>{f.status}</span></td>
                      <td>
                        {f.status !== 'COMPLETED' && (
                          <button type="button" className="btn-secondary text-xs py-1 px-2" onClick={() => completeFollowUpMutation.mutate(f.id)}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {followUps.length === 0 && <tr><td colSpan={5} className="text-center text-[var(--color-text-muted)] py-6">No follow-ups scheduled.</td></tr>}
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
                {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Channel</label>
                <select className="input" value={commForm.channel} onChange={(e) => setCommForm({ ...commForm, channel: e.target.value })}>
                  <option value="EMAIL">Email</option><option value="PHONE">Phone</option><option value="WHATSAPP">WhatsApp</option><option value="MEETING">Meeting</option>
                </select>
              </div>
              <div>
                <label className="label">Direction</label>
                <select className="input" value={commForm.direction} onChange={(e) => setCommForm({ ...commForm, direction: e.target.value })}>
                  <option value="OUTBOUND">Outbound</option><option value="INBOUND">Inbound</option>
                </select>
              </div>
            </div>
            <div><label className="label">Subject</label><input className="input" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} /></div>
            <div><label className="label">Summary</label><textarea className="input" rows={2} value={commForm.summary} onChange={(e) => setCommForm({ ...commForm, summary: e.target.value })} /></div>
            <button type="button" className="btn-primary w-full" disabled={!commForm.subject} onClick={() => logCommMutation.mutate()}>Log</button>
          </div>
          <div className="lg:col-span-2 card">
            <h2 className="text-base font-semibold mb-3">Communication Log ({communications.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Channel</th><th>Direction</th><th>Subject</th><th>Logged At</th></tr></thead>
                <tbody>
                  {communications.map((c: { id: string; channel?: string; direction?: string; subject?: string; loggedAt: string }) => (
                    <tr key={c.id}><td><span className="badge-neutral">{c.channel}</span></td><td>{c.direction}</td><td>{c.subject}</td><td className="text-xs">{new Date(c.loggedAt).toLocaleString()}</td></tr>
                  ))}
                  {communications.length === 0 && <tr><td colSpan={4} className="text-center text-[var(--color-text-muted)] py-6">No communications logged.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
