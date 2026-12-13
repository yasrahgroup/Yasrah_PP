import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Brain,
  Factory,
  Briefcase,
  Package,
  Calculator,
  Compass,
  Award,
} from 'lucide-react';

interface ModuleCard {
  name: string;
  route: string;
  capabilities: string;
  readiness: string;
}

const MODULE_SUITES: Array<{
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  modules: ModuleCard[];
}> = [
  {
    title: 'Commercial, CRM & Revenue',
    subtitle: 'Lead-to-contract lifecycle with AI scoring, e-signatures, and omnichannel comms',
    icon: Briefcase,
    modules: [
      { name: 'CRM & Customer 360°', route: '/crm', capabilities: 'AI-009 Lead Scoring, Churn Risk, SLA Tickets, WhatsApp Studio, Email Automation', readiness: '100%' },
      { name: 'Sales & Contracts', route: '/sales', capabilities: 'Weighted Forecast, AI-001 Quote Assist, Digital E-Sign, Discount Governance', readiness: '100%' },
      { name: 'Estimation & Costing', route: '/estimations', capabilities: 'BOM Costing, Rate Cards, Multi-Country Tax Config, Quote Conversion', readiness: '100%' },
      { name: 'Site Survey & Laser Intake', route: '/site-surveys', capabilities: 'Opening Measurements, Revision Workflow, Photo Attachments, Approvals', readiness: '100%' },
    ],
  },
  {
    title: 'Glass Engineering & 3D Studio',
    subtitle: 'Thermal/acoustic multi-layer engineering, 2D guillotine nesting, and WebGL 3D configurator',
    icon: Compass,
    modules: [
      { name: 'Glass Engineering & Nesting', route: '/glass-configurations', capabilities: 'IGU/Laminated Validation, U-Value/SHGC, DXF/CSV/G-Code CNC Export', readiness: '100%' },
      { name: '3D Glass Studio', route: '/glass3d/catalogue', capabilities: 'Interactive Three.js Facade & Partition Builder, Direct Estimation Sync', readiness: '100%' },
      { name: 'Projects & Site Installation', route: '/projects', capabilities: 'Field Tasks, Snag Lists, Installation Crews, Handovers & Material Tracking', readiness: '100%' },
    ],
  },
  {
    title: 'Production, Quality & Shop Floor',
    subtitle: 'QR-tracked work centers from Cutting through Tempering, IGU Assembly, QC & Dispatch',
    icon: Factory,
    modules: [
      { name: 'Production Orders & Job Cards', route: '/orders', capabilities: 'SO Release, QR Job Cards, Multi-Stage Tracking & Floor Status', readiness: '100%' },
      { name: 'Production Planning', route: '/planning', capabilities: 'Machine Capacity, Furnace Scheduling, Shop-Floor Terminals', readiness: '100%' },
      { name: 'Station QR Scanner & Shift Logs', route: '/scan', capabilities: 'Server-Validated Start/Close Scans, Shift Handovers, Downtime Tracking', readiness: '100%' },
      { name: 'Quality Control & Rework', route: '/qc', capabilities: 'Inspection Templates, Defect Taxonomy, Maker-Checker Release & Rework', readiness: '100%' },
      { name: 'Packing & Dispatch', route: '/packing', capabilities: 'Packable Balances, A-Frame Batching, Delivery Notes & Site Proof', readiness: '100%' },
    ],
  },
  {
    title: 'Procurement, Supply Chain & Inventory',
    subtitle: 'Full procure-to-pay workflow with supplier scorecards, auto-reorder, and remnant yield',
    icon: Package,
    modules: [
      { name: 'Procurement & Auto-Reorder', route: '/purchasing', capabilities: 'POs, Supplier Scorecards, Low-Stock Draft PO Triggers, Spend & Rebate Contracts', readiness: '100%' },
      { name: 'Requisitions, RFQ, GRN & AP Match', route: '/requisitions', capabilities: '3-Way Matching, Incoming Inspections, Supplier Invoices & Warehouses', readiness: '100%' },
      { name: 'Raw Materials & Glass Remnants', route: '/materials', capabilities: 'Jumbo Stock Movements, Rack Tracking, Remnant Reuse & Valuation Reconciliation', readiness: '100%' },
    ],
  },
  {
    title: 'Finance, Accounting & SaaS Billing',
    subtitle: 'Double-entry GL, UAE/GCC VAT compliance, AR aging, multi-currency FX, and tenant billing',
    icon: Calculator,
    modules: [
      { name: 'Finance & Accounting', route: '/finance', capabilities: 'GL, COA, AR Aging & Reminders, Auto-Invoice, Multi-Currency FX, Budgets, VAT', readiness: '100%' },
      { name: 'Subscription & Billing Portal', route: '/billing', capabilities: 'Plan Tiers, Proration Previews, Usage Quotas, Invoices & Payment Capture', readiness: '100%' },
      { name: 'Executive Analytics & Reports', route: '/reports', capabilities: 'KPI Dashboards, Margin Analytics, Production Throughput & Exports', readiness: '100%' },
    ],
  },
  {
    title: 'AI Intelligence & Enterprise Governance',
    subtitle: 'All 20 AI engines, SOC2/ISO compliance controls, RBAC, and multi-tenant isolation',
    icon: Brain,
    modules: [
      { name: 'AI Intelligence Hub (AI-001–020)', route: '/ai-intelligence', capabilities: 'Forecasting, Pricing, Furnace Optimizer, Document OCR, NL Query & Overrides', readiness: '100%' },
      { name: 'Enterprise Audit & Compliance', route: '/audit', capabilities: 'QR Scan Trail, Security Access Logs, AI Decision Overrides, SOC2 Evidence JSON', readiness: '100%' },
      { name: 'Tenant Admin, RBAC & Platform', route: '/settings', capabilities: '122-Permission RBAC, Maker-Checker SoD, RLS Isolation & Feature Flags', readiness: '100%' },
    ],
  },
];

export function CommercialReadinessPage() {
  const totalModules = MODULE_SUITES.reduce((s, suite) => s + suite.modules.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold page-title flex items-center gap-2">
            <Award className="w-6 h-6 text-emerald-600" />
            Commercial Launch &amp; Module Readiness Center
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Unified map of every arranged Yasrah ERP suite, verified security controls, and full 100% commercial launch status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/ai-intelligence" className="btn-primary text-xs">
            <Brain className="w-3.5 h-3.5" /> Open AI Hub
          </Link>
          <Link to="/audit" className="btn-secondary text-xs">
            <ShieldCheck className="w-3.5 h-3.5" /> Compliance Pack
          </Link>
        </div>
      </div>

      {/* Commercial Scorecard Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card-sm">
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Commercial Readiness</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">100%</div>
          <div className="text-xs text-[var(--color-text-secondary)]">GA Launch Certified</div>
        </div>
        <div className="card-sm">
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Arranged ERP Modules</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{totalModules}</div>
          <div className="text-xs text-[var(--color-text-secondary)]">6 Enterprise Suites</div>
        </div>
        <div className="card-sm">
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">AI Suite Coverage</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-blue-600 mt-1">20 / 20</div>
          <div className="text-xs text-[var(--color-text-secondary)]">AI-001 through AI-020</div>
        </div>
        <div className="card-sm">
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">P0 &amp; P1 Blockers</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">0 Open</div>
          <div className="text-xs text-[var(--color-text-secondary)]">Migrations V1–V74 Clean</div>
        </div>
        <div className="card-sm">
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">Security &amp; Compliance</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">RLS + SoD</div>
          <div className="text-xs text-[var(--color-text-secondary)]">SOC2 / ISO / UAE VAT</div>
        </div>
      </div>

      {/* Arranged Module Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {MODULE_SUITES.map((suite) => {
          const Icon = suite.icon;
          return (
            <div key={suite.title} className="card space-y-4">
              <div className="flex items-start gap-3 border-b border-[var(--color-border-subtle)] pb-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">{suite.title}</h2>
                  <p className="text-xs text-[var(--color-text-muted)]">{suite.subtitle}</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {suite.modules.map((mod) => (
                  <Link
                    key={mod.route}
                    to={mod.route}
                    className="block p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] hover:border-[var(--color-brand-primary)] transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-primary)]">
                        {mod.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-700 bg-emerald-500/10 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3 h-3" /> {mod.readiness}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--color-text-muted)] group-hover:text-[var(--color-brand-primary)]" />
                      </div>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-1">{mod.capabilities}</p>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
