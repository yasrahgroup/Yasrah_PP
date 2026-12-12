import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter

# Load existing workbook
wb = openpyxl.load_workbook("Weekly_Project_Tracker.xlsx")
ws = wb["Weekly Tracker"]

# Define styles
status_working = PatternFill(start_color="C6EFCE", end_color="C6EFCE", fill_type="solid")
status_partially = PatternFill(start_color="FFEB9C", end_color="FFEB9C", fill_type="solid")
status_not = PatternFill(start_color="FFC7CE", end_color="FFC7CE", fill_type="solid")
status_font_working = Font(name="Arial", size=10, color="006100")
status_font_partially = Font(name="Arial", size=10, color="9C5700")
status_font_not = Font(name="Arial", size=10, color="9C0000")
wrap_alignment = Alignment(wrap_text=True, vertical="top")
thin_border = Border(
    left=Side(style="thin"),
    right=Side(style="thin"),
    top=Side(style="thin"),
    bottom=Side(style="thin")
)

# Clear existing example rows (rows 2-4)
for row in range(2, 5):
    for col in range(1, 6):
        cell = ws.cell(row=row, column=col)
        cell.value = None
        cell.fill = PatternFill()
        cell.font = Font(name="Calibri", size=11)

# Actual implementation data from Nov 29 to Dec 9, 2026
actual_data = [
    # Week 1: Nov 29 - Dec 5, 2026
    ["W1", "2026-11-29",
     "Glass 3D Studio: 3D engine refactor & API integration; Curved glass support; Glass configurator, structural visualizer, product catalogue, real-time dashboards",
     "Working",
     "Full Glass3D module with 3D visualization, configurator, structural analysis - glassGeometry, glassOptics, glbExporter engines"],

    ["W1", "2026-11-29",
     "Site Survey Module: Opening capture, dispatch POD, offline queue hardening; Mobile survey page with photo attachments",
     "Working",
     "Mobile site survey with offline sync queue, POD dispatch, photo capture - survey.tsx, dispatch.tsx, queue-manager.ts"],

    ["W1", "2026-11-29",
     "Estimation Module: Glass processing rate cards, linear edging, fabrication costing engine; BOQ records and items",
     "Working",
     "Complete estimation flow with rate cards (V15), edging costing, BOQ generation - BoqService, EstimationService, BoqController"],

    ["W1", "2026-11-29",
     "CRM & Sales Module: Customers, leads, opportunities, follow-ups, documents; Site surveys integration",
     "Working",
     "CRM entities with leads/opportunities, Sales orders & production orders - CrmService, SalesService, OrderController"],

    ["W1", "2026-11-29",
     "Core Glass Manufacturing MES: Cutting optimizer, business workflows; Production workflow (10-step) - later removed",
     "Partially Implemented",
     "Cutting optimizer with deterministic 2D nesting; 10-step production workflow removed Dec 5 (2c7da21)"],

    ["W1", "2026-11-29",
     "Procurement Module: Purchase orders, goods receipts, supplier invoices, payments, approvals; Warehouse management",
     "Working",
     "Full procurement flow with PO, GRN, supplier invoices, payments, approvals - V14, V17 migrations"],

    ["W1", "2026-11-29",
     "Inventory Module: Raw material tracking, stock movements, warehouse racks, dispatch notes, packing batches",
     "Working",
     "Complete inventory with raw materials, stock, movements, racks, dispatch, packing - V17 migration"],

    ["W1", "2026-11-29",
     "Quality Management: QC inspections, defect categories, inspection templates, rework decisions/dispositions",
     "Working",
     "QC flow with inspections, defect categories (V17), templates, rework - QcController, templates"],

    ["W1", "2026-11-29",
     "Production Module: Job cards, routing steps, operation runs, scan events, work centers, downtime, shift handovers",
     "Working",
     "Full production execution with job cards, routing, operations, scanning, work centers - V17, V18"],

    ["W1", "2026-11-29",
     "Finance Module: Chart of accounts, invoices, payments, expenses, VAT 5%, bank statements, journal entries",
     "Working",
     "Core finance with COA, invoicing, VAT 5% (V18), payments, bank, journals - V19 GL/COA"],

    ["W1", "2026-11-29",
     "Projects & Installation: Project management, installation teams/tasks, project snags, warranties, after-sales",
     "Working",
     "Projects with installation teams, tasks, snags, warranties, after-sales tickets - V18, V30"],

    ["W1", "2026-11-29",
     "Authorization & RBAC: Centralized RBAC, global IAM, branch scopes, role assignments, permission overrides",
     "Working",
     "Complete RBAC framework with branch scoping, user roles, permission overrides - V20, V31"],

    ["W1", "2026-11-29",
     "Tenancy & Multi-tenancy: Tenant management, company settings, platform/tenant features, subscriptions, custom domains",
     "Working",
     "Full multi-tenancy with tenant isolation, subscriptions, custom domain resolution - V6, V24"],

    ["W1", "2026-11-29",
     "Feature Management: Platform features, tenant feature flags, feature-gated routing, configuration history",
     "Working",
     "Feature flags with tenant-level config, frontend route gating - V8"],

    ["W1", "2026-11-29",
     "Reporting & Observability: Dashboards, notifications, sync operations, webhook delivery, audit logs, health checks",
     "Working",
     "RealTimeDashboard, AuditPage, NotificationsPage, integration outbox, sync - V10, V32"],

    # Week 2: Dec 6 - Dec 9, 2026
    ["W2", "2026-12-05",
     "Removed 10-step production workflow demo feature (cleanup)",
     "Working",
     "Removed demo workflow: ManufacturingStep, 10 step components, workflowData.ts - cleanup for production use"],

    ["W2", "2026-12-07",
     "Phase 0: Complete system audit & tenant-scoped raw materials; Architecture test, dependency audit",
     "Working",
     "Full repo audit (PHASE0_REPOSITORY_AUDIT_REPORT), tenant-scoped raw materials (V34), ArchitectureTest"],

    ["W2", "2026-12-07",
     "V35: Fail-closed RLS enforcement - deny-by-default tenant isolation; rls_tenant_isolation_check() function",
     "Working",
     "Fail-closed RLS on 60+ tables; super-admin bypass via has_platform_super_admin_role(); RlsEnforcementTest"],

    ["W2", "2026-12-07",
     "Fix PostgresTestcontainersTest & web TypeScript builds; TenantAwareDataSourceConfig, navigation fixes",
     "Working",
     "Testcontainers RLS tests passing; TypeScript build fixes for CommandPalette, navigation, guards"],

    ["W2", "2026-12-08",
     "V37: Glass Configuration Engine migration (tables: glass_configurations, RLS policies, indexes)",
     "Partially Implemented",
     "Migration created; backend services & frontend UI pending per Phase 1 plan"],

    ["W2", "2026-12-08",
     "V38: AI Cutting Optimization & Remnants migration (jobs, patterns, remnant_inventory, RLS)",
     "Partially Implemented",
     "Migration created; engine abstraction, optimizers, adapters, frontend pending"],

    ["W2", "2026-12-08",
     "V39: Advanced Production Planning & Passport migration (shift_plans, schedule_events, bottlenecks)",
     "Partially Implemented",
     "Migration created; scheduler, shift planning, bottleneck detection, ECT pending"],

    ["W2", "2026-12-09",
     "V40: Glass Configuration Engine (duplicate numbering?); V41: Manufacturing Cost Approvals & Documents",
     "Partially Implemented",
     "Migrations created; cost aggregates, planned/actuals, machine costs, energy consumption tables"],

    ["W2", "2026-12-09",
     "V42: Advanced Quality Intelligence migration (inspection_plans, defect_severities, supplier_scores, CAPA)",
     "Partially Implemented",
     "Migration created; inspection plans, severity scoring, supplier quality, CAPA workflows pending"],

    ["W2", "2026-12-09",
     "V43: Domain B Feature Registry Seed migration (platform_features, tenant_features seed data)",
     "Partially Implemented",
     "Migration created; feature registry seed data for new Phase 1 capabilities"],

    ["W2", "2026-12-09",
     "V44: White-Label Portals migration (tenant portal_theme, logo, colors, custom CSS, white_label_configurations)",
     "Partially Implemented",
     "Migration created; theme token system, domain provisioning, frontend integration pending"],

    ["W2", "2026-12-09",
     "V45: Grant RLS test user to current user; V46: Public schema usage for RLS test user",
     "Working",
     "Test user setup for RLS verification in Testcontainers"],
]

# Write actual data starting from row 2
for i, row_data in enumerate(actual_data):
    row = i + 2
    for col, value in enumerate(row_data, 1):
        cell = ws.cell(row=row, column=col, value=value)
        cell.alignment = wrap_alignment
        cell.border = thin_border
        if col == 4:  # Status column
            status = value
            if status == "Working":
                cell.fill = status_working
                cell.font = status_font_working
            elif status == "Partially Implemented":
                cell.fill = status_partially
                cell.font = status_font_partially
            elif status == "Not Working":
                cell.fill = status_not
                cell.font = status_font_not

# Set row heights for all data rows
for row in range(2, 2 + len(actual_data)):
    ws.row_dimensions[row].height = 45

# Update legend section (move it down)
legend_start = 2 + len(actual_data) + 1
ws.cell(row=legend_start, column=1, value="Status Legend:").font = Font(name="Arial", bold=True, size=10)
ws.cell(row=legend_start+1, column=1, value="Working").fill = status_working
ws.cell(row=legend_start+1, column=2, value="Module is functional and actively used")
ws.cell(row=legend_start+2, column=1, value="Partially Implemented").fill = status_partially
ws.cell(row=legend_start+2, column=2, value="Migration/schema exists; backend services or frontend UI pending")
ws.cell(row=legend_start+3, column=1, value="Not Working").fill = status_not
ws.cell(row=legend_start+3, column=2, value="Module not yet started or blocked")

for row in range(legend_start+1, legend_start+4):
    for col in [1, 2]:
        ws.cell(row=row, column=col).font = Font(name="Arial", size=10)

# Save
wb.save("Weekly_Project_Tracker.xlsx")
print(f"Updated Weekly_Project_Tracker.xlsx with {len(actual_data)} rows of actual implementation data")
print(f"Legend moved to row {legend_start}")