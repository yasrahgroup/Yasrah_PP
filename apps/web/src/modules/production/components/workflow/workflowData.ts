export interface WorkflowStepMeta {
  number: number;
  title: string;
  subtitle: string;
  status: string;
  color: string;
  workCenter: string;
  targetRoute: string;
}

export interface ActiveJobCardSummary {
  job_card_no: string;
  order_no: string;
  customer: string;
  project: string;
  product: string;
  dimensions: string;
  quantity: number;
  lites: number;
  area: string;
  delivery_date: string;
  drawing_ref: string;
  spec: string;
  instructions: string;
}

export const WORKFLOW_STEPS: WorkflowStepMeta[] = [
  {
    number: 1,
    title: 'Create Production Order',
    subtitle: 'Order parameters, automated area calculation and routing template',
    status: 'Draft / Ready',
    color: 'bg-amber-100 text-amber-800',
    workCenter: 'Production Planning',
    targetRoute: '/orders',
  },
  {
    number: 2,
    title: 'Generate Job Card and QR Code',
    subtitle: 'Unique opaque QR token and department-wise planned quantities',
    status: 'Released',
    color: 'bg-sky-100 text-sky-800',
    workCenter: 'Production Control',
    targetRoute: '/job-cards',
  },
  {
    number: 3,
    title: 'Glass Cutting',
    subtitle: 'START scan, 80 lites production, 0 breakage, server timestamps & CLOSE',
    status: 'Completed',
    color: 'bg-emerald-100 text-emerald-800',
    workCenter: 'WC-CUT-01 · CNC Cutting Table',
    targetRoute: '/scan?station=WC-CUT-01',
  },
  {
    number: 4,
    title: 'Edge Grinding',
    subtitle: 'Uses same QR code; arrising & chip inspection; server timestamps recorded',
    status: 'Completed',
    color: 'bg-emerald-100 text-emerald-800',
    workCenter: 'WC-EDG-01 · Bavelloni Edger',
    targetRoute: '/scan?station=WC-EDG-01',
  },
  {
    number: 5,
    title: 'Tempering Department',
    subtitle: 'Glaston furnace tracking, batch T-2310 verification, heat-treatment closure',
    status: 'Completed',
    color: 'bg-emerald-100 text-emerald-800',
    workCenter: 'WC-TMP-01 · Tempering Furnace',
    targetRoute: '/scan?station=WC-TMP-01',
  },
  {
    number: 6,
    title: 'IGU Assembly',
    subtitle: 'Dual-lite assembly: 24 completed, 16 outstanding awaiting curing',
    status: 'In Progress',
    color: 'bg-blue-100 text-blue-800',
    workCenter: 'WC-IGU-01 · Lisec Automated Line',
    targetRoute: '/scan?station=WC-IGU-01',
  },
  {
    number: 7,
    title: 'Quality Control',
    subtitle: '24 inspected: 22 approved, 2 held for sealant rework (Checked = Approved + Held)',
    status: 'Hold & Rework',
    color: 'bg-orange-100 text-orange-800',
    workCenter: 'WC-QC-01 · QC Inspection Station',
    targetRoute: '/qc',
  },
  {
    number: 8,
    title: 'Packing and Dispatch',
    subtitle: 'QR scan, 20 packed on rack D-14; strict enforcement of QC release balance',
    status: 'In Progress',
    color: 'bg-blue-100 text-blue-800',
    workCenter: 'WC-PACK-01 · Packing & Dispatch Station',
    targetRoute: '/packing',
  },
  {
    number: 9,
    title: 'Rework Resolution',
    subtitle: 'Corrective actions on RW-1048-01 & 02; Mohammed re-inspects; all 40 released',
    status: 'QC Released',
    color: 'bg-emerald-100 text-emerald-800',
    workCenter: 'WC-QC-01 · Re-inspection Bay',
    targetRoute: '/qc',
  },
  {
    number: 10,
    title: 'Final Job Card Completion & Audit Trail',
    subtitle: 'All 6 departments reconciled (40/40 units); complete 12 immutable GST events',
    status: 'Completed & Locked',
    color: 'bg-emerald-100 text-emerald-800',
    workCenter: 'ERP Central Server',
    targetRoute: '/audit',
  },
];

export const REFERENCE_AUDIT_EVENTS = [
  { id: 'EVT-1001', dept: 'Glass Cutting', sub: 'QR decoded: JC-2026-1048', time: '22 Oct 2026 08:00:12', wc: 'WC-CUT-01', op: 'Rashid', action: 'START' },
  { id: 'EVT-1002', dept: 'Glass Cutting', sub: 'Quantity + comments validated', time: '22 Oct 2026 12:30:45', wc: 'WC-CUT-01', op: 'Rashid', action: 'CLOSE' },
  { id: 'EVT-1003', dept: 'Edge Grinding', sub: 'QR decoded: JC-2026-1048', time: '22 Oct 2026 13:00:05', wc: 'WC-EDG-01', op: 'Joseph', action: 'START' },
  { id: 'EVT-1004', dept: 'Edge Grinding', sub: 'Quantity + comments validated', time: '22 Oct 2026 17:15:28', wc: 'WC-EDG-01', op: 'Joseph', action: 'CLOSE' },
  { id: 'EVT-1005', dept: 'Tempering', sub: 'QR decoded: JC-2026-1048', time: '23 Oct 2026 08:00:09', wc: 'WC-TMP-01', op: 'Arun', action: 'START' },
  { id: 'EVT-1006', dept: 'Tempering', sub: 'Quantity + comments validated', time: '23 Oct 2026 12:45:17', wc: 'WC-TMP-01', op: 'Arun', action: 'CLOSE' },
  { id: 'EVT-1007', dept: 'IGU Assembly', sub: 'QR decoded: JC-2026-1048', time: '24 Oct 2026 08:00:33', wc: 'WC-IGU-01', op: 'Imran', action: 'START' },
  { id: 'EVT-1008', dept: 'IGU Assembly', sub: 'Quantity + comments validated', time: '26 Oct 2026 15:12:40', wc: 'WC-IGU-01', op: 'Imran', action: 'CLOSE' },
  { id: 'EVT-1009', dept: 'Quality Control', sub: 'QR decoded: JC-2026-1048', time: '24 Oct 2026 14:00:21', wc: 'WC-QC-01', op: 'Mohammed', action: 'START' },
  { id: 'EVT-1010', dept: 'Quality Control', sub: 'Quantity + comments validated', time: '27 Oct 2026 11:06:10', wc: 'WC-QC-01', op: 'Mohammed', action: 'CLOSE' },
  { id: 'EVT-1011', dept: 'Packing & Dispatch', sub: 'QR decoded: JC-2026-1048', time: '24 Oct 2026 16:00:18', wc: 'WC-PACK-01', op: 'Suresh', action: 'START' },
  { id: 'EVT-1012', dept: 'Packing & Dispatch', sub: 'Quantity + comments validated', time: '27 Oct 2026 16:40:52', wc: 'WC-PACK-01', op: 'Suresh', action: 'CLOSE' },
] as const;

export interface OperationStageConfig {
  stepNumber: 3 | 4 | 5;
  title: string;
  subtitle: string;
  eventTitle: string;
  stationCode: string;
  stationDisplay: string;
  operatorDisplay: string;
  startTimestamp: string;
  endTimestamp: string;
  plannedQty: string;
  completedQty: string;
  batchNo?: string;
  comments: string;
  completionSummary: string;
  nextLabel: string;
}

export const OPERATION_STAGE_CONFIGS: Record<3 | 4 | 5, OperationStageConfig> = {
  3: {
    stepNumber: 3,
    title: 'Step 3 · Glass Cutting',
    subtitle: 'Operator scans job card QR in START mode, cuts 80 lites, logs breakage & comments, and executes CLOSE scan.',
    eventTitle: 'Cutting Operator Production Entry',
    stationCode: 'WC-CUT-01',
    stationDisplay: 'WC-CUT-01 · CNC Cutting Table',
    operatorDisplay: 'Rashid (OP-001)',
    startTimestamp: '22 Oct 2026 · 08:00:12',
    endTimestamp: '22 Oct 2026 · 12:30:45',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    comments: 'Cutting completed as per approved sizes. No breakage reported.',
    completionSummary: 'Station WC-CUT-01 identified automatically. Server captures non-editable timestamps.',
    nextLabel: 'Next: Step 4 · Edge Grinding',
  },
  4: {
    stepNumber: 4,
    title: 'Step 4 · Edge Grinding',
    subtitle: 'Grinding operator Joseph scans the same Job Card QR code at station WC-EDG-01; both server timestamps are recorded.',
    eventTitle: 'Edge Grinding · Work Center Event',
    stationCode: 'WC-EDG-01',
    stationDisplay: 'WC-EDG-01',
    operatorDisplay: 'Joseph · OP-002',
    startTimestamp: '22 Oct 2026 · 13:00:05',
    endTimestamp: '22 Oct 2026 · 17:15:28',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    comments: 'All glass edges arrised and checked for chips.',
    completionSummary: 'Department closed successfully. Ready for the next operation: Tempering.',
    nextLabel: 'Next: Step 5 · Tempering',
  },
  5: {
    stepNumber: 5,
    title: 'Step 5 · Tempering Department',
    subtitle: 'Glaston furnace records furnace ID, heat batch number, planned & completed quantities, and auto-timestamps.',
    eventTitle: 'Tempering · Work Center Event',
    stationCode: 'WC-TMP-01',
    stationDisplay: 'WC-TMP-01 · Tamglass',
    operatorDisplay: 'Arun · OP-003',
    startTimestamp: '23 Oct 2026 · 08:00:09',
    endTimestamp: '23 Oct 2026 · 12:45:17',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    batchNo: 'T-2310',
    comments: 'Tempering completed. Batch T-2310 verified. All 80 lites accepted.',
    completionSummary: 'All 80 lites heat-treated. Ready for Step 6: IGU Assembly.',
    nextLabel: 'Next: Step 6 · IGU Assembly',
  },
};

export function downloadReferenceAuditCsv(): void {
  const header = 'EVENT ID,DEPARTMENT,SERVER TIMESTAMP (GST),WORK CENTER,OPERATOR,ACTION,VALIDATION';
  const rows = REFERENCE_AUDIT_EVENTS.map(
    (evt) => `${evt.id},${evt.dept},${evt.time},${evt.wc},${evt.op},${evt.action},Server recorded`
  );
  const csvContent = `data:text/csv;charset=utf-8,${[header, ...rows].join('\n')}`;
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', 'scan_audit_trail_JC-2026-1048.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
