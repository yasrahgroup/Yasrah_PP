export interface RoleDashboardConfig {
  workspaceTitle: string;
  subtitle: string;
  workflowSteps: string[];
  restrictionNote: string;
}

const ROLE_DASHBOARD_REGISTRY: Record<string, RoleDashboardConfig> = {
  DRIVER: {
    workspaceTitle: 'Delivery Driver Workspace',
    subtitle: 'Assigned deliveries, QR loading checks, proof of delivery, and exception reporting.',
    workflowSteps: ["Today's Deliveries", 'Delivery Details', 'Scan Items', 'Capture POD', 'Complete Delivery'],
    restrictionNote: 'Restricted to assigned deliveries only; finance, pricing, and unrelated customers are hidden.',
  },
  WAREHOUSE_OPERATOR: {
    workspaceTitle: 'Warehouse Operator Terminal',
    subtitle: 'Inbound receipts, bin put-away, material issue, and glass remnant tracking.',
    workflowSteps: ['Inbound POs', 'Receive Items', 'Inspect Stock', 'Put Away', 'Issue to Production'],
    restrictionNote: 'Scoped to authorized warehouse stock operations.',
  },
  STORE_MANAGER: {
    workspaceTitle: 'Warehouse & Store Operations',
    subtitle: 'Stock levels, reservations, transfers, remnant inventory, and cycle counts.',
    workflowSteps: ['Stock Overview', 'Material Reservations', 'Remnant Registry', 'Cycle Counts'],
    restrictionNote: 'Scoped to authorized warehouse inventory.',
  },
  CUTTING_OPERATOR: {
    workspaceTitle: 'Cutting Line Station',
    subtitle: 'Assigned cutting jobs, sheet nesting instructions, remnant capture, and breakage logging.',
    workflowSteps: ['My Cutting Jobs', 'Sheet Instructions', 'Record Cut', 'Log Remnant / Breakage', 'Complete'],
    restrictionNote: 'Station-scoped: cannot alter approved engineering specs or access finance.',
  },
  TEMPERING_OPERATOR: {
    workspaceTitle: 'Tempering Furnace Station',
    subtitle: 'Furnace batch queue, thermal process parameters, and rejection logging.',
    workflowSteps: ['Furnace Queue', 'Batch Setup', 'Process Log', 'Complete Batch'],
    restrictionNote: 'Station-scoped: furnace operations only.',
  },
  LAMINATION_OPERATOR: {
    workspaceTitle: 'Lamination Line Station',
    subtitle: 'Interlayer assembly orders, autoclave batch instructions, and quality checkpoints.',
    workflowSteps: ['Lamination Queue', 'Interlayer Spec', 'Batch Check', 'Complete'],
    restrictionNote: 'Station-scoped: lamination operations only.',
  },
  IGU_ASSEMBLY_OPERATOR: {
    workspaceTitle: 'IGU Assembly Station',
    subtitle: 'Spacer, sealant, gas-fill specifications, and insulated glass assembly checkpoints.',
    workflowSteps: ['IGU Queue', 'Spacer & Gas Spec', 'Seal Check', 'Complete'],
    restrictionNote: 'Station-scoped: IGU assembly operations only.',
  },
  QC_INSPECTOR: {
    workspaceTitle: 'Quality Inspection Station',
    subtitle: 'Incoming, in-process, and final glass inspections, NCRs, and defect evidence.',
    workflowSteps: ['Inspection Queue', 'Checklist', 'Record Defects / NCR', 'Pass / Hold'],
    restrictionNote: 'Independent quality control boundary enforced.',
  },
  SALES_EXECUTIVE: {
    workspaceTitle: 'Sales & Quotation Workspace',
    subtitle: 'Assigned leads, customer enquiries, glass configuration, and quotation follow-ups.',
    workflowSteps: ['Leads', 'Follow-ups', 'Configure Glass', 'Quote', 'Submit for Approval'],
    restrictionNote: 'Restricted from financial ledger overrides and unauthorized discount approvals.',
  },
  ESTIMATOR: {
    workspaceTitle: 'Glass Estimation & BOQ Workspace',
    subtitle: 'Glass dimensions, processing specs, cost estimation, and technical revisions.',
    workflowSteps: ['Enquiries', 'Glass Configurator', 'BOQ & Costing', 'Submit Quote'],
    restrictionNote: 'Maker-Checker: cannot self-approve exceptional commercial discounts.',
  },
  ESTIMATION_ENGINEER: {
    workspaceTitle: 'Glass Estimation & Engineering',
    subtitle: 'Technical glass configuration, BOQ, cutting optimization, and cost estimation.',
    workflowSteps: ['Enquiries', 'Glass Configurator', 'BOQ & Costing', 'Submit Quote'],
    restrictionNote: 'Maker-Checker: cannot self-approve exceptional commercial discounts.',
  },
  SITE_SUPERVISOR: {
    workspaceTitle: 'Site Supervision & Installation',
    subtitle: 'Assigned sites, field measurements, installation progress, and snag sign-off.',
    workflowSteps: ['Assigned Sites', 'Measurements', 'Install Checklist', 'Snag / Handover'],
    restrictionNote: 'Scoped to assigned installation projects.',
  },
  INSTALLATION_TECHNICIAN: {
    workspaceTitle: 'Field Installation Terminal',
    subtitle: 'Assigned installation work orders, QR verification, and customer acknowledgement.',
    workflowSteps: ['Work Orders', 'Scan Glass QR', 'Install & Photo', 'Customer Sign-off'],
    restrictionNote: 'Scoped to assigned installation work orders.',
  },
  CUSTOMER: {
    workspaceTitle: 'Customer Self-Service Portal',
    subtitle: 'Track your quotations, orders, production progress, deliveries, and invoices.',
    workflowSteps: ['Quotations', 'Orders', 'Delivery Tracking', 'Invoices'],
    restrictionNote: 'External portal isolation: only your own account records are accessible.',
  },
  DEALER: {
    workspaceTitle: 'Dealer & Distributor Portal',
    subtitle: 'Dealer catalogue, B2B orders, quotations, claims, and account statements.',
    workflowSteps: ['Catalogue', 'Orders', 'Invoices', 'Claims'],
    restrictionNote: 'External portal isolation: only your own dealer account is accessible.',
  },
  SUPPLIER: {
    workspaceTitle: 'Supplier Collaboration Portal',
    subtitle: 'Purchase orders, RFQs, ASN delivery schedules, and invoice submissions.',
    workflowSteps: ['RFQs', 'Purchase Orders', 'ASN / Delivery', 'Invoices'],
    restrictionNote: 'External portal isolation: only your own supplier transactions are accessible.',
  },
  ARCHITECT: {
    workspaceTitle: 'Architect & Facade Portal',
    subtitle: 'Assigned projects, BOQ schedules, 3D glass drawings, and technical submittals.',
    workflowSteps: ['Assigned Projects', 'Drawings & 3D', 'Submittals', 'Approvals'],
    restrictionNote: 'External portal isolation: scoped to assigned projects only.',
  },
};

export function getRoleDashboardConfig(role?: string | null): RoleDashboardConfig {
  const normalized = (role || '').toUpperCase();
  if (ROLE_DASHBOARD_REGISTRY[normalized]) {
    return ROLE_DASHBOARD_REGISTRY[normalized];
  }
  return {
    workspaceTitle: 'Manufacturing Role Workspace',
    subtitle: 'Displaying only authorized modules and terminals configured for your assigned role.',
    workflowSteps: ['Authorized Queue', 'Execute Task', 'Verify Output'],
    restrictionNote: 'Role-Based Access Control Enforced',
  };
}
