import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Briefcase,
  TrendingUp,
  ShoppingCart,
  Factory,
  FileText,
  QrCode,
  Scissors,
  Disc,
  Flame,
  Boxes,
  ShieldCheck,
  RotateCcw,
  PackageCheck,
  Activity,
  CheckCircle2,
  Warehouse,
  Package,
  Box,
  Layers3,
  Clock3,
  PackagePlus,
  ArrowLeftRight,
  Grid3x3,
  Wrench,
  ClipboardCheck,
  AlertTriangle,
  Cpu,
  BarChart3,
  Database,
  Users,
  KeyRound,
  Settings,
  CalendarRange,
  ShieldAlert,
  Cog,
  Bell,
  Ruler,
  Calculator,
  Plus,
  Palette,
  Microscope,
  Sliders,
  Library,
  CreditCard,
  Brain,
  Award,
} from 'lucide-react';

import { canAccessPath } from '../authorization/path-permissions';
import { resolveUserEffectiveRole, type ModulePermission } from '../authorization/permissions';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** Additional pathnames (without query string) that should mark this item active */
  matchPaths?: string[];
  /** Optional workflow step number for 10-step glass manufacturing alignment */
  workflowStep?: number;
  /** Optional static badge text (e.g. "10 Steps") */
  staticBadge?: string;
  /** Key used to attach live pending task counts */
  badgeKey?: 'pendingOrders' | 'activeJobCards' | 'inProduction' | 'completedOrders' | 'overdueOrders';
  /** Optional search keywords to improve navigation search discoverability */
  keywords?: string[];
  /** Optional RBAC allowed roles; undefined means accessible to all authenticated roles */
  roles?: string[];
  /** Optional Centralized Feature Registry key controlling visibility */
  featureKey?: string;
}

export interface NavSubgroup {
  id: string;
  label: string;
  icon: LucideIcon;
  stepRange?: string;
  roles?: string[];
  /** Extra paths that belong to this subgroup even without a direct item query match (e.g. /scan, /work-centers) */
  matchPaths?: string[];
  items: NavItem[];
}

export interface NavCategory {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Highlight style: 'primary' gives the Manufacturing category its signature blue ERP accent */
  variant?: 'default' | 'primary';
  /** Optional direct items (for categories without subgroups) */
  items?: NavItem[];
  /** Optional subgroups (used by Manufacturing Operations) */
  subgroups?: NavSubgroup[];
  /** Key used to show aggregate pending badge on the category header */
  badgeKey?: 'inProduction' | 'overdueOrders';
  /** Optional RBAC allowed roles; undefined means all authenticated roles */
  roles?: string[];
  /** Optional Centralized Feature Registry key controlling visibility */
  featureKey?: string;
}

export const NAVIGATION_CATEGORIES: NavCategory[] = [
  {
    id: 'platform-admin',
    label: 'Platform Administration',
    icon: ShieldAlert,
    roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_FINANCE_ADMIN', 'PLATFORM_AUDITOR'],
    items: [
      {
        id: 'platform-dashboard',
        label: 'Platform Overview',
        path: '/platform-admin',
        icon: LayoutDashboard,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_FINANCE_ADMIN', 'PLATFORM_AUDITOR'],
        keywords: ['platform', 'super admin', 'companies', 'tenants'],
      },
      {
        id: 'platform-companies',
        label: 'Company Management',
        path: '/platform-admin?tab=companies',
        icon: Briefcase,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_FINANCE_ADMIN'],
        keywords: ['companies', 'management', 'tenants', 'demo', 'subscriptions', 'billing'],
      },
      {
        id: 'platform-onboarding',
        label: 'Company Onboarding',
        path: '/platform-admin?tab=onboarding',
        icon: Plus,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
        keywords: ['onboarding', 'new tenant', 'provision', 'company'],
      },
      {
        id: 'platform-features',
        label: 'Feature Management',
        path: '/platform-admin?tab=features',
        icon: Cog,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
        keywords: ['features', 'modules', 'dependencies', 'preview'],
      },
      {
        id: 'platform-registry',
        label: 'Feature Registry',
        path: '/platform-admin?tab=registry',
        icon: Database,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
        keywords: ['registry', 'catalog', 'capabilities', 'modules'],
      },
      {
        id: 'platform-global-users',
        label: 'Platform User Management',
        path: '/platform-admin?tab=users',
        icon: Users,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
        keywords: ['users', 'global users', 'directory', 'mfa', 'sessions', 'admins'],
      },
      {
        id: 'platform-global-roles',
        label: 'Global Roles & Matrix',
        path: '/platform-admin?tab=roles',
        icon: KeyRound,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
        keywords: ['roles', 'permissions', 'matrix', 'rbac'],
      },
      {
        id: 'platform-audit',
        label: 'Audit Logs',
        path: '/platform-admin?tab=audit',
        icon: ShieldCheck,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_AUDITOR'],
        keywords: ['audit', 'cross-company', 'admins', 'security', 'logs', 'compliance'],
      },
      {
        id: 'platform-health',
        label: 'System Health',
        path: '/platform-admin?tab=health',
        icon: Activity,
        roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
        keywords: ['health', 'system', 'telemetry', 'uptime', 'database', 'latency'],
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    icon: LayoutDashboard,
    roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'MACHINE_OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PROCUREMENT_EXECUTIVE', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'HR_MANAGER', 'AUDITOR', 'VIEWER', 'CUSTOMER', 'SUPPLIER'],
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        path: '/dashboard',
        matchPaths: ['/', '/dashboard'],
        icon: LayoutDashboard,
        featureKey: 'REPORTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'MACHINE_OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PROCUREMENT_EXECUTIVE', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'HR_MANAGER', 'AUDITOR', 'VIEWER', 'CUSTOMER', 'SUPPLIER'],
        keywords: ['home', 'overview', 'kpi', 'summary'],
      },
      {
        id: 'ai-intelligence',
        label: 'AI Intelligence Hub',
        path: '/ai-intelligence',
        matchPaths: ['/ai-intelligence'],
        icon: Brain,
        featureKey: 'REPORTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'QUALITY_MANAGER', 'PROCUREMENT_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'AUDITOR'],
        keywords: ['ai', 'intelligence', 'copilot', 'forecast', 'pricing', 'ocr', 'nl query', 'ml', 'optimization'],
      },
      {
        id: 'commercial-readiness',
        label: 'Commercial Launch',
        path: '/commercial-readiness',
        matchPaths: ['/commercial-readiness'],
        icon: Award,
        featureKey: 'REPORTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'QUALITY_MANAGER', 'PROCUREMENT_MANAGER', 'SALES_MANAGER', 'EXECUTIVE', 'FINANCE_MANAGER', 'AUDITOR'],
        keywords: ['commercial', 'readiness', 'launch', 'scorecard', 'modules', 'directory'],
      },
      {
        id: 'document-templates',
        label: 'Document Templates',
        path: '/templates',
        matchPaths: ['/templates'],
        icon: FileText,
        featureKey: 'REPORTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'QUALITY_MANAGER', 'PROCUREMENT_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'AUDITOR'],
        keywords: ['templates', 'bill', 'invoice', 'pdf', 'xlsx', 'excel', 'csv', 'export', 'custom'],
      },
      {
        id: 'notifications',
        label: 'Notifications',
        path: '/notifications',
        icon: Bell,
        featureKey: 'REPORTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'MACHINE_OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PROCUREMENT_EXECUTIVE', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'HR_MANAGER', 'AUDITOR', 'VIEWER', 'CUSTOMER', 'SUPPLIER'],
        keywords: ['alerts', 'inbox', 'messages', 'updates'],
      },
    ],
  },
  {
    id: 'business-operations',
    label: 'Business Operations',
    icon: Briefcase,
    roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE', 'PROCUREMENT_MANAGER', 'PROCUREMENT_EXECUTIVE', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CRM', 'CUSTOMER', 'SUPPLIER'],
    items: [
      {
        id: 'crm',
        label: 'CRM & Customers',
        path: '/crm',
        matchPaths: ['/crm', '/customers'],
        icon: Users,
        featureKey: 'CRM',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'EXECUTIVE'],
        keywords: ['customers', 'leads', 'enquiries', 'follow-ups', 'crm', 'clients'],
      },
      {
        id: 'sales-crm',
        label: 'Sales & Quotations',
        path: '/sales',
        matchPaths: ['/sales', '/quotations', '/sales-orders'],
        icon: TrendingUp,
        featureKey: 'SALES',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE', 'CUSTOMER'],
        keywords: ['quotations', 'sales orders', 'enquiries', 'pipeline'],
      },
      {
        id: 'site-surveys',
        label: 'Site Surveys',
        path: '/site-surveys',
        matchPaths: ['/site-surveys'],
        icon: Ruler,
        featureKey: 'SITE_SURVEY',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'EXECUTIVE'],
        keywords: ['site survey', 'measurements', 'openings', 'drawings'],
      },
      {
        id: 'estimations',
        label: 'Estimation & Costing',
        path: '/estimations',
        matchPaths: ['/estimations'],
        icon: Calculator,
        featureKey: 'ESTIMATION',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE'],
        keywords: ['estimation', 'costing', 'area', 'vat', 'margin'],
      },
      {
        id: 'glass-configurations',
        label: 'Glass Configurations',
        path: '/glass-configurations',
        matchPaths: ['/glass-configurations'],
        icon: Layers3,
        featureKey: 'ESTIMATION',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
        keywords: ['glass', 'ig', 'dgu', 'laminated', 'u-value', 'bom', 'routing', 'buildup'],
      },
      {
        id: 'procurement',
        label: 'Procurement',
        path: '/purchasing',
        matchPaths: ['/purchasing', '/purchase'],
        icon: ShoppingCart,
        featureKey: 'PROCUREMENT',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'PROCUREMENT_MANAGER', 'PROCUREMENT_EXECUTIVE', 'SUPPLIER'],
        keywords: ['purchasing', 'purchase orders', 'suppliers', 'vendors'],
      },
    ],
  },
  {
    id: 'manufacturing-operations',
    label: 'Manufacturing Operations',
    icon: Factory,
    variant: 'primary',
    badgeKey: 'inProduction',
    roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'MACHINE_OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER'],
    subgroups: [
      {
        id: 'mfg-planning',
        label: 'Planning',
        icon: CalendarRange,
        stepRange: 'Steps 1–2',
        roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR'],
        items: [
          {
            id: 'cutting-optimization',
            label: 'Cutting Optimization',
            path: '/cutting-optimization',
            matchPaths: ['/cutting-optimization', '/planning'],
            icon: Scissors,
            featureKey: 'PRODUCTION',
            roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'CUTTING_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR'],
            keywords: ['sheet nesting', 'cut list', 'yield', 'glass sheets', 'optimizer', 'planning', 'schedule'],
          },
          {
            id: 'cutting-optimization-stock',
            label: 'Stock Sheet Optimizer',
            path: '/cutting-optimization/stock',
            matchPaths: ['/cutting-optimization/stock'],
            icon: Grid3x3,
            featureKey: 'PRODUCTION',
            roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'CUTTING_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR'],
            keywords: ['stock', 'jumbo', 'remnant', 'nesting', 'dxf', 'gcode', 'csv', 'cutting'],
          },
          {
            id: 'production-orders',
            label: 'Production Orders',
            path: '/orders',
            icon: FileText,
            featureKey: 'PRODUCTION',
            workflowStep: 1,
            badgeKey: 'pendingOrders',
            roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR'],
            keywords: ['orders', 'mo', 'step 1', 'create order'],
          },
          {
            id: 'job-cards-qr',
            label: 'Job Cards & QR',
            path: '/job-cards',
            matchPaths: ['/job-cards'],
            icon: QrCode,
            featureKey: 'PRODUCTION',
            workflowStep: 2,
            badgeKey: 'activeJobCards',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'MACHINE_OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'QC_INSPECTOR'],
            keywords: ['job cards', 'qr code', 'traveler', 'step 2'],
          },
        ],
      },
      {
        id: 'mfg-production-ops',
        label: 'Production Operations',
        icon: Cog,
        stepRange: 'Steps 3–6',
        matchPaths: ['/scan', '/work-centers'],
        roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'QC_INSPECTOR'],
        items: [
          {
            id: 'shift-handovers',
            label: 'Shift Handover',
            path: '/shift-handovers',
            icon: ArrowLeftRight,
            featureKey: 'PRODUCTION',
            roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'QC_INSPECTOR'],
            keywords: ['handover', 'shift notes', 'open issues', 'safety notes'],
          },
          {
            id: 'work-center-downtime',
            label: 'Work Center Downtime',
            path: '/work-centers/downtime',
            icon: AlertTriangle,
            featureKey: 'PRODUCTION',
            roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR'],
            keywords: ['downtime', 'outage', 'machine status', 'availability'],
          },
          {
            id: 'glass-cutting',
            label: 'Glass Cutting',
            path: '/scan?station=WC-CUT-01',
            icon: Scissors,
            featureKey: 'PRODUCTION',
            workflowStep: 3,
            roles: ['CUTTING_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['cutting', 'cnc', 'wc-cut-01', 'lites', 'step 3', 'scan'],
          },
          {
            id: 'edge-grinding',
            label: 'Edge Grinding',
            path: '/scan?station=WC-EDG-01',
            icon: Disc,
            featureKey: 'PRODUCTION',
            workflowStep: 4,
            roles: ['GRINDING_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['grinding', 'edger', 'arrising', 'wc-edg-01', 'step 4', 'scan'],
          },
          {
            id: 'tempering',
            label: 'Tempering',
            path: '/scan?station=WC-TMP-01',
            icon: Flame,
            featureKey: 'PRODUCTION',
            workflowStep: 5,
            roles: ['TEMPERING_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['tempering', 'furnace', 'heat treatment', 'wc-tmp-01', 'step 5', 'scan'],
          },
          {
            id: 'igu-assembly',
            label: 'IGU Assembly',
            path: '/scan?station=WC-IGU-01',
            icon: Boxes,
            featureKey: 'PRODUCTION',
            workflowStep: 6,
            roles: ['IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['igu', 'dgu', 'assembly', 'argon', 'wc-igu-01', 'step 6', 'scan'],
          },
        ],
      },
      {
        id: 'mfg-quality-rework',
        label: 'Quality & Rework',
        icon: ShieldAlert,
        stepRange: 'Steps 7 & 9',
        roles: ['ADMIN', 'MANAGER', 'QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR'],
        items: [
          {
            id: 'quality-control',
            label: 'Quality Control',
            path: '/qc',
            icon: ShieldCheck,
            featureKey: 'QUALITY',
            workflowStep: 7,
            roles: ['QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
            keywords: ['qc', 'inspection', 'approve', 'hold', 'step 7'],
          },
          {
            id: 'rework-management',
            label: 'Rework Management',
            path: '/qc?view=rework',
            icon: RotateCcw,
            featureKey: 'QUALITY',
            workflowStep: 9,
            roles: ['QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
            keywords: ['rework', 'hold', 'corrective action', 'release', 'step 9'],
          },
        ],
      },
      {
        id: 'mfg-packing-completion',
        label: 'Packing & Completion',
        icon: PackageCheck,
        stepRange: 'Steps 8 & 10',
        roles: ['ADMIN', 'MANAGER', 'PACKING_OPERATOR', 'PACKING', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'DISPATCH_MANAGER', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER'],
        items: [
          {
            id: 'packing-dispatch',
            label: 'Packing & Dispatch',
            path: '/packing',
            icon: PackageCheck,
            featureKey: 'PACKING',
            workflowStep: 8,
            roles: ['PACKING_OPERATOR', 'PACKING', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'DISPATCH_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['packing', 'dispatch', 'rack', 'packable balance', 'step 8'],
          },
          {
            id: 'production-tracking',
            label: 'Production Tracking',
            path: '/wip',
            icon: Activity,
            featureKey: 'PRODUCTION',
            badgeKey: 'inProduction',
            roles: ['PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'QC_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['wip', 'tracking', 'stations', 'bottlenecks', 'live'],
          },
          {
            id: 'completed-job-cards',
            label: 'Completed Job Cards',
            path: '/audit',
            icon: CheckCircle2,
            featureKey: 'REPORTS',
            workflowStep: 10,
            badgeKey: 'completedOrders',
            roles: ['PACKING_OPERATOR', 'PACKING', 'QC_INSPECTOR', 'QC', 'QUALITY_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_MANAGER', 'ADMIN', 'MANAGER'],
            keywords: ['audit', 'completed', 'trail', 'gst', 'locked', 'step 10'],
          },
        ],
      },
    ],
  },
  {
    id: 'inventory-warehouse',
    label: 'Inventory & Warehouse',
    icon: Warehouse,
    roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ADMIN', 'MANAGER'],
    items: [
      {
        id: 'inventory-management',
        label: 'Inventory Management',
        path: '/inventory',
        icon: Package,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'DISPATCH_MANAGER', 'PACKING_OPERATOR', 'PACKING', 'PRODUCTION_OPERATOR', 'OPERATOR', 'ADMIN', 'MANAGER'],
        keywords: ['inventory', 'stock', 'warehouse'],
      },
      {
        id: 'raw-materials',
        label: 'Raw Materials',
        path: '/materials',
        icon: Box,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'PACKING_OPERATOR', 'PACKING', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ADMIN', 'MANAGER'],
        keywords: ['materials', 'issue', 'spacer', 'sealant', 'argon'],
      },
      {
        id: 'glass-stock',
        label: 'Glass Stock',
        path: '/bom',
        icon: Layers3,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ADMIN', 'MANAGER'],
        keywords: ['glass sheets', 'bom', 'float glass', 'low-e'],
      },
      {
        id: 'work-in-progress',
        label: 'Work in Progress',
        path: '/routings',
        icon: Clock3,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'PACKING_OPERATOR', 'QC_INSPECTOR', 'ADMIN', 'MANAGER'],
        keywords: ['wip', 'routings', 'buffer', 'queue'],
      },
      {
        id: 'finished-goods',
        label: 'Finished Goods',
        path: '/inventory?tab=finished-goods',
        icon: PackagePlus,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'ADMIN', 'MANAGER'],
        keywords: ['finished', 'units', 'dgu', 'ready'],
      },
      {
        id: 'stock-movements',
        label: 'Stock Movements',
        path: '/materials?tab=return',
        icon: ArrowLeftRight,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PROCUREMENT_MANAGER', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_OPERATOR', 'OPERATOR', 'ADMIN', 'MANAGER'],
        keywords: ['movements', 'material return', 'transfers', 'issue'],
      },
      {
        id: 'rack-management',
        label: 'Rack Management',
        path: '/inventory?tab=racks',
        icon: Grid3x3,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PRODUCTION_MANAGER', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'DISPATCH_MANAGER', 'DISPATCH_OPERATOR', 'PRODUCTION_OPERATOR', 'OPERATOR', 'PACKING_OPERATOR', 'PACKING', 'ADMIN', 'MANAGER'],
        keywords: ['racks', 'a-frame', 'd-14', 'storage'],
      },
      {
        id: 'glass-remnants',
        label: 'Glass Remnants',
        path: '/inventory/remnants',
        icon: Scissors,
        featureKey: 'INVENTORY',
        roles: ['STORE_MANAGER', 'WAREHOUSE_MANAGER', 'WAREHOUSE_OPERATOR', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'OPERATIONS_MANAGER', 'GENERAL_MANAGER', 'CUTTING_OPERATOR', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'ADMIN', 'MANAGER'],
        keywords: ['remnants', 'offcuts', 'yield', 'reuse', 'glass'],
      },
    ],
  },
  {
    id: 'quality-maintenance',
    label: 'Quality & Maintenance',
    icon: Wrench,
    roles: ['QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
    items: [
      {
        id: 'quality-management',
        label: 'Quality Management',
        path: '/quality-control',
        icon: ShieldCheck,
        featureKey: 'QUALITY',
        roles: ['QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
        keywords: ['qa', 'qms', 'standards', 'quality'],
      },
      {
        id: 'inspections',
        label: 'Inspections',
        path: '/quality-control?tab=inspections',
        icon: ClipboardCheck,
        featureKey: 'QUALITY',
        roles: ['QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
        keywords: ['inspections', 'checklist', 'audit'],
      },
      {
        id: 'non-conformance',
        label: 'Non-Conformance',
        path: '/quality-control?tab=ncr',
        icon: AlertTriangle,
        featureKey: 'QUALITY',
        roles: ['QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
        keywords: ['ncr', 'defects', 'breakage', 'rejects'],
      },
      {
        id: 'maintenance',
        label: 'Maintenance',
        path: '/maintenance',
        icon: Wrench,
        featureKey: 'PRODUCTION',
        roles: ['PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
        keywords: ['preventive', 'service', 'repair'],
      },
      {
        id: 'equipment-management',
        label: 'Equipment Management',
        path: '/maintenance?tab=equipment',
        icon: Cpu,
        featureKey: 'PRODUCTION',
        roles: ['PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'ADMIN', 'MANAGER'],
        keywords: ['machines', 'furnace', 'cnc', 'work centers', 'bottero', 'glaston'],
      },
    ],
  },
  {
    id: 'insights-administration',
    label: 'Insights & Administration',
    icon: BarChart3,
    roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'QUALITY_MANAGER', 'DISPATCH_MANAGER', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'HR_MANAGER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'AUDITOR', 'PROCUREMENT_MANAGER', 'STORE_MANAGER', 'WAREHOUSE_MANAGER', 'SALES_MANAGER', 'EXECUTIVE', 'CUSTOMER'],
    items: [
      {
        id: 'reports-analytics',
        label: 'Reports & Analytics',
        path: '/reports',
        matchPaths: ['/reports', '/production-reports'],
        icon: BarChart3,
        featureKey: 'REPORTS',
        badgeKey: 'overdueOrders',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'QUALITY_MANAGER', 'DISPATCH_MANAGER', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'AUDITOR', 'PROCUREMENT_MANAGER', 'STORE_MANAGER', 'WAREHOUSE_MANAGER', 'SALES_MANAGER', 'PROJECT_MANAGER', 'EXECUTIVE'],
        keywords: ['reports', 'analytics', 'kpi', 'production summary'],
      },
      {
        id: 'master-data',
        label: 'Master Data',
        path: '/master-data',
        icon: Database,
        featureKey: 'ORGANIZATION',
        roles: ['ADMIN', 'MANAGER', 'PRODUCTION_MANAGER', 'QUALITY_MANAGER', 'PROCUREMENT_MANAGER', 'STORE_MANAGER', 'SALES_MANAGER', 'DISPATCH_MANAGER'],
        keywords: ['customers', 'products', 'projects', 'specifications'],
      },
      {
        id: 'user-management',
        label: 'User Management',
        path: '/settings?tab=users',
        icon: Users,
        featureKey: 'ORGANIZATION',
        roles: ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'DEPARTMENT_MANAGER', 'HR_MANAGER'],
        keywords: ['users', 'operators', 'staff', 'accounts'],
      },
      {
        id: 'roles-permissions',
        label: 'Roles & Permissions',
        path: '/settings?tab=roles',
        icon: KeyRound,
        featureKey: 'ORGANIZATION',
        roles: ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN'],
        keywords: ['rbac', 'roles', 'permissions', 'access'],
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: Settings,
        featureKey: 'ORGANIZATION',
        roles: ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'DEPARTMENT_MANAGER'],
        keywords: ['configuration', 'system', 'preferences', 'timezone'],
      },
      {
        id: 'projects-installation',
        label: 'Projects & Installation',
        path: '/projects',
        icon: Briefcase,
        featureKey: 'PROJECTS',
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'OPERATIONS_MANAGER', 'PRODUCTION_MANAGER', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'PROJECTS_SITE', 'SALES_MANAGER', 'EXECUTIVE'],
        keywords: ['projects', 'installation', 'site', 'snags', 'teams'],
      },
      {
        id: 'finance-vat',
        label: 'Finance & VAT',
        path: '/finance',
        icon: Calculator,
        featureKey: 'FINANCE',
        roles: ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'FINANCE_MANAGER', 'ACCOUNTANT', 'FINANCE_VIEWER', 'AUDITOR', 'CUSTOMER'],
        keywords: ['finance', 'invoices', 'payments', 'expenses', 'vat', 'aed'],
      },
      {
        id: 'billing-portal',
        label: 'Subscription & Billing',
        path: '/billing',
        icon: CreditCard,
        featureKey: 'FINANCE',
        roles: ['ADMIN', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'TENANT_ADMIN', 'TENANT_OWNER', 'FINANCE_MANAGER', 'FINANCE_ADMIN'],
        keywords: ['subscription', 'billing', 'plan', 'upgrade', 'invoices', 'payments', 'quota'],
      },
    ],
  },
  {
    id: 'glass-3d-studio',
    label: 'Glass 3D Studio',
    icon: Box,
    featureKey: 'GLASS_3D_STUDIO',
    roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
    subgroups: [
      {
        id: '3d-catalogue',
        label: 'Product Catalogue',
        icon: Library,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
        items: [
          {
            id: '3d-product-catalogue',
            label: '3D Product Catalogue',
            path: '/glass3d/catalogue',
            icon: Library,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
            keywords: ['3d', 'catalogue', 'products', 'glass', 'viewer'],
          },
        ],
      },
      {
        id: '3d-design',
        label: 'Design Studio',
        icon: Palette,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
        items: [
          {
            id: '3d-design-studio',
            label: 'Glass Design Studio',
            path: '/glass3d/design-studio',
            icon: Palette,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
            keywords: ['design', 'studio', 'custom', 'customize', 'glass'],
          },
        ],
      },
      {
        id: '3d-structural',
        label: 'Structural Visualizer',
        icon: Microscope,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
        items: [
          {
            id: '3d-structural-visualizer',
            label: 'Structural & Cross-Section',
            path: '/glass3d/structural',
            icon: Microscope,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
            keywords: ['structural', 'cross-section', 'layers', 'assembly', 'technical'],
          },
        ],
      },
      {
        id: '3d-configurator',
        label: 'Configurator',
        icon: Sliders,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE'],
        items: [
          {
            id: '3d-glass-configurator',
            label: 'Glass Configurator',
            path: '/glass3d/configurator',
            icon: Sliders,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'EXECUTIVE'],
            keywords: ['configurator', 'configure', 'specifications', 'custom'],
          },
        ],
      },
      {
        id: '3d-library',
        label: 'Model Library',
        icon: Database,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_MANAGER'],
        items: [
          {
            id: '3d-model-library',
            label: '3D Model Library',
            path: '/glass3d/library',
            icon: Database,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_MANAGER'],
            keywords: ['library', 'models', 'upload', 'manage', 'assets'],
          },
        ],
      },
      {
        id: '3d-realtime',
        label: 'Real-Time Monitoring',
        icon: Activity,
        roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR'],
        items: [
          {
            id: '3d-realtime-dashboard',
            label: 'Real-Time 3D Dashboard',
            path: '/glass3d/realtime',
            icon: Activity,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR'],
            keywords: ['realtime', 'live', 'sensors', 'iot', 'monitoring', 'dashboard'],
          },
          {
            id: '3d-realtime-structural',
            label: 'Real-Time Structural',
            path: '/glass3d/structural-realtime',
            icon: Microscope,
            featureKey: 'GLASS_3D_STUDIO',
            roles: ['ADMIN', 'MANAGER', 'GENERAL_MANAGER', 'ESTIMATOR', 'ESTIMATION_ENGINEER', 'PRODUCTION_MANAGER', 'EXECUTIVE'],
            keywords: ['structural', 'layers', 'stress', 'strain', 'defects', 'live'],
          },
        ],
      },
    ],
  },
];

export function hasRoleAccess(
  userRole: string | undefined | null,
  allowedRoles?: string[],
  username?: string | null
): boolean {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  const effective = resolveUserEffectiveRole(userRole, username);
  if (!effective) return false;
  if (['COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN'].includes(effective)) {
    const isPlatformOnly = allowedRoles.every((r) => r.startsWith('PLATFORM_'));
    if (!isPlatformOnly) return true;
  }
  return allowedRoles.includes(effective);
}

function splitPath(fullPath: string): { pathname: string; params: URLSearchParams } {
  const [pathname, queryString = ''] = fullPath.split('?');
  return { pathname, params: new URLSearchParams(queryString) };
}

/**
 * Determines whether a navigation item matches the current URL pathname + query string.
 * Prevents items sharing a base path (e.g. /scan?station=..., /qc vs /qc?view=rework,
 * /inventory vs /inventory?tab=...) from lighting up simultaneously.
 */
export function isNavItemActive(item: NavItem, currentPathname: string, currentSearch: string): boolean {
  const target = splitPath(item.path);
  const currentParams = new URLSearchParams(currentSearch);

  // If the item declares query parameters, require both pathname and every declared param to match
  const targetEntries = Array.from(target.params.entries());
  if (targetEntries.length > 0) {
    if (currentPathname !== target.pathname) return false;
    return targetEntries.every(([key, value]) => currentParams.get(key) === value);
  }

  // If current URL has a distinguishing query param (tab, view, station) that matches a sibling item,
  // don't highlight the bare base-path item at the same time.
  const hasDistinguishingParam =
    currentParams.has('tab') || currentParams.has('view') || currentParams.has('station');

  if (currentPathname === target.pathname) {
    return !hasDistinguishingParam;
  }

  if (item.matchPaths) {
    return item.matchPaths.some((p) => {
      if (p === '/') return currentPathname === '/';
      if (currentPathname === p) return !hasDistinguishingParam || p !== target.pathname;
      if (p === '/job-cards' && currentPathname.startsWith('/job-cards/')) return true;
      return false;
    });
  }

  return false;
}

export interface ActiveNavTrail {
  categoryId: string | null;
  categoryLabel: string;
  subgroupId: string | null;
  subgroupLabel: string | null;
  itemId: string | null;
  itemLabel: string;
}

export function findActiveNavTrail(currentPathname: string, currentSearch: string): ActiveNavTrail {
  for (const category of NAVIGATION_CATEGORIES) {
    if (category.items) {
      for (const item of category.items) {
        if (isNavItemActive(item, currentPathname, currentSearch)) {
          return {
            categoryId: category.id,
            categoryLabel: category.label,
            subgroupId: null,
            subgroupLabel: null,
            itemId: item.id,
            itemLabel: item.label,
          };
        }
      }
    }
    if (category.subgroups) {
      for (const subgroup of category.subgroups) {
        for (const item of subgroup.items) {
          if (isNavItemActive(item, currentPathname, currentSearch)) {
            return {
              categoryId: category.id,
              categoryLabel: category.label,
              subgroupId: subgroup.id,
              subgroupLabel: subgroup.label,
              itemId: item.id,
              itemLabel: item.label,
            };
          }
        }
      }
      // Fallback for bare /scan or /work-centers without ?station=
      for (const subgroup of category.subgroups) {
        if (subgroup.matchPaths?.some((p) => currentPathname === p)) {
          return {
            categoryId: category.id,
            categoryLabel: category.label,
            subgroupId: subgroup.id,
            subgroupLabel: subgroup.label,
            itemId: null,
            itemLabel: subgroup.label,
          };
        }
      }
    }
  }

  return {
    categoryId: 'workspace',
    categoryLabel: 'Workspace',
    subgroupId: null,
    subgroupLabel: null,
    itemId: null,
    itemLabel: 'Overview',
  };
}

export function itemMatchesQuery(item: NavItem, query: string, contextLabels: string[] = []): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (item.label.toLowerCase().includes(q)) return true;
  if (item.path.toLowerCase().includes(q)) return true;
  if (item.workflowStep && `step ${item.workflowStep}`.includes(q)) return true;
  if (item.keywords?.some((kw) => kw.toLowerCase().includes(q))) return true;
  if (contextLabels.some((lbl) => lbl.toLowerCase().includes(q))) return true;
  return false;
}

export function hasFeatureAccess(
  enabledFeatures: Record<string, boolean> | undefined,
  featureKey?: string
): boolean {
  if (!featureKey) return true;
  // Fail closed: when the effective feature set is unavailable (loading/error/empty)
  // a gated item must not be shown. Backend enforcement remains authoritative.
  if (!enabledFeatures || Object.keys(enabledFeatures).length === 0) return false;
  return enabledFeatures[featureKey] === true;
}

export function filterNavigationCategories(
  categories: NavCategory[],
  query: string,
  userRole?: string | null,
  enabledFeatures?: Record<string, boolean>,
  username?: string | null,
  checkModulePermission?: (permission: ModulePermission) => boolean | null
): NavCategory[] {
  const q = query.trim().toLowerCase();

  return categories
    .filter((cat) => hasRoleAccess(userRole, cat.roles, username) && hasFeatureAccess(enabledFeatures, cat.featureKey))
    .map((cat): NavCategory | null => {
      if (cat.items) {
        const items = cat.items.filter(
          (item) =>
            hasRoleAccess(userRole, item.roles, username) &&
            hasFeatureAccess(enabledFeatures, item.featureKey) &&
            canAccessPath(item.path, userRole, username, checkModulePermission) &&
            itemMatchesQuery(item, q, [cat.label])
        );
        return items.length > 0 ? { ...cat, items } : null;
      }

      if (cat.subgroups) {
        const subgroups = cat.subgroups
          .filter((sg) => hasRoleAccess(userRole, sg.roles, username))
          .map((sg): NavSubgroup | null => {
            const items = sg.items.filter(
              (item) =>
                hasRoleAccess(userRole, item.roles, username) &&
                hasFeatureAccess(enabledFeatures, item.featureKey) &&
                canAccessPath(item.path, userRole, username, checkModulePermission) &&
                itemMatchesQuery(item, q, [cat.label, sg.label])
            );
            return items.length > 0 ? { ...sg, items } : null;
          })
          .filter((sg): sg is NavSubgroup => sg !== null);

        return subgroups.length > 0 ? { ...cat, subgroups } : null;
      }

      return null;
    })
    .filter((cat): cat is NavCategory => cat !== null);
}
