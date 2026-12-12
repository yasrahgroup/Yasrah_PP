package com.project.modules.featuremanagement.application.service;

import java.util.List;
import java.util.Map;

/**
 * Canonical Centralized Feature Registry definitions for the Glass ERP Platform.
 * Feature keys remain stable across display name updates.
 */
public final class FeatureRegistryCatalog {

    public record FeatureDefinition(
            String featureKey,
            String name,
            String description,
            String parentModule,
            String parentFeatureKey,
            String category,
            boolean isModule,
            boolean defaultAvailable,
            List<String> dependencies,
            List<String> apiPermissions,
            List<String> uiNavigation,
            String status,
            Map<String, Object> metadata,
            int sortOrder
    ) {}

    private FeatureRegistryCatalog() {}

    public static List<FeatureDefinition> defaultDefinitions() {
        return List.of(
                // Modules
                mod("CRM", "CRM", "Customer relationship, lead tracking, and follow-ups", "CUSTOMER_ENGAGEMENT", true, List.of("/customers"), 10),
                mod("SALES", "Sales", "Enquiries, quotations, approvals, and sales orders", "COMMERCIAL", true, List.of("/sales", "/quotations", "/sales-orders", "/orders"), 20),
                mod("SITE_SURVEY", "Site Surveys", "Field site measurements, opening specs, and survey verification", "COMMERCIAL", true, List.of("/site-surveys"), 25),
                mod("ESTIMATION", "Estimation & Glass Engineering", "Glass area calculation, cutting optimization, and cost estimation", "ENGINEERING", true, List.of("/cutting-optimization"), 30),
                mod("PROCUREMENT", "Procurement", "Suppliers, purchase orders, and goods receipts", "SUPPLY_CHAIN", true, List.of("/purchasing"), 40),
                mod("INVENTORY", "Inventory", "Raw glass stock management, reservations, and material issue", "SUPPLY_CHAIN", true, List.of("/inventory", "/materials", "/bom"), 50),
                mod("PRODUCTION", "Production", "Work orders, job cards, QR scanning, shift handovers, and downtime", "MANUFACTURING", true, List.of("/workflow", "/planning", "/job-cards", "/scan", "/work-centers", "/wip", "/shift-handovers", "/maintenance"), 60),
                mod("QUALITY", "Quality", "QC inspections, quality certificates, and rework management", "MANUFACTURING", true, List.of("/qc", "/quality-control"), 70),
                mod("PACKING", "Packing", "Rack management and finished goods packing batches", "LOGISTICS", true, List.of("/packing"), 80),
                mod("DISPATCH", "Dispatch", "Delivery confirmation and dispatch tracking", "LOGISTICS", true, List.of("/dispatch"), 90),
                mod("PROJECTS", "Projects & Installation", "Site installation, snags, handover, warranty, and after-sales", "LOGISTICS", true, List.of("/projects"), 95),
                mod("FINANCE", "Finance", "Customer invoicing and financial summaries", "FINANCE", false, List.of("/finance"), 100),
                mod("REPORTS", "Reports & Audit", "Production dashboards, analytics, and audit logs", "ANALYTICS", true, List.of("/reports", "/production-reports", "/audit", "/notifications"), 110),
                mod("ORGANIZATION", "Organization & Settings", "Company users, roles, master data, and company settings", "ADMINISTRATION", true, List.of("/master-data", "/settings"), 120),

                // CRM features
                feat("CRM.CUSTOMER_MANAGEMENT", "Customer Management", "Manage customer accounts and contacts", "CRM", null, "CUSTOMER_ENGAGEMENT", true, List.of(), List.of("CRM_MANAGE", "/api/v1/customers/**"), List.of("/customers"), 11),
                feat("CRM.LEAD_MANAGEMENT", "Lead Management", "Track prospective customer leads", "CRM", null, "CUSTOMER_ENGAGEMENT", true, List.of("CRM.CUSTOMER_MANAGEMENT"), List.of("CRM_MANAGE"), List.of("/customers"), 12),
                feat("CRM.FOLLOW_UP", "Customer Follow-up", "Schedule and log customer follow-ups", "CRM", null, "CUSTOMER_ENGAGEMENT", true, List.of("CRM.LEAD_MANAGEMENT"), List.of("CRM_MANAGE"), List.of("/customers"), 13),

                // Sales features
                feat("SALES.ENQUIRY_MANAGEMENT", "Enquiry Management", "Capture and qualify sales enquiries", "SALES", null, "COMMERCIAL", true, List.of(), List.of("SALES_READ", "SALES_WRITE"), List.of("/sales"), 21),
                feat("SALES.QUOTATION", "Quotations", "Create and manage customer quotations", "SALES", null, "COMMERCIAL", true, List.of("SALES.ENQUIRY_MANAGEMENT"), List.of("SALES_WRITE", "/api/v1/orders/**"), List.of("/quotations", "/sales-orders"), 22),
                feat("SALES.QUOTATION_APPROVAL", "Quotation Approval", "Multi-step approval workflow for quotations", "SALES", null, "COMMERCIAL", true, List.of("SALES.QUOTATION"), List.of("SALES_WRITE"), List.of("/quotations"), 23),

                // Estimation features & subfeature
                feat("ESTIMATION.GLASS_AREA_CALCULATION", "Glass Area Calculation", "Calculate glass dimensions, sq.m, and lites", "ESTIMATION", null, "ENGINEERING", true, List.of(), List.of("GLASS_ENGINEERING_MANAGE", "/api/v1/products/**"), List.of("/cutting-optimization"), 31),
                feat("ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER", "2D Cutting Optimizer", "Automated 2D sheet nesting and waste minimization", "ESTIMATION", "ESTIMATION.GLASS_AREA_CALCULATION", "ENGINEERING", true, List.of("ESTIMATION.GLASS_AREA_CALCULATION"), List.of("GLASS_ENGINEERING_MANAGE"), List.of("/cutting-optimization"), 32),
                feat("ESTIMATION.CUTTING_COST", "Cutting Cost Estimation", "Compute processing and cutting cost breakdowns", "ESTIMATION", null, "ENGINEERING", true, List.of("ESTIMATION.GLASS_AREA_CALCULATION"), List.of("GLASS_ENGINEERING_MANAGE"), List.of("/cutting-optimization"), 33),

                // Procurement features
                feat("PROCUREMENT.SUPPLIER_MANAGEMENT", "Supplier Management", "Maintain approved glass and raw material suppliers", "PROCUREMENT", null, "SUPPLY_CHAIN", true, List.of(), List.of("PROCUREMENT_READ", "PROCUREMENT_WRITE", "/api/v1/procurement/**"), List.of("/purchasing"), 41),
                feat("PROCUREMENT.PURCHASE_ORDER", "Purchase Orders", "Create and track supplier purchase orders", "PROCUREMENT", null, "SUPPLY_CHAIN", true, List.of("PROCUREMENT.SUPPLIER_MANAGEMENT"), List.of("PROCUREMENT_WRITE", "/api/v1/procurement/**"), List.of("/purchasing"), 42),
                feat("PROCUREMENT.GOODS_RECEIPT", "Goods Receipt", "Receive and verify incoming material deliveries", "PROCUREMENT", null, "SUPPLY_CHAIN", true, List.of("PROCUREMENT.PURCHASE_ORDER"), List.of("PROCUREMENT_WRITE", "/api/v1/procurement/**"), List.of("/purchasing"), 43),

                // Inventory features
                feat("INVENTORY.STOCK_MANAGEMENT", "Stock Management", "Track raw glass sheets and consumables", "INVENTORY", null, "SUPPLY_CHAIN", true, List.of(), List.of("INVENTORY_READ", "INVENTORY_WRITE", "/api/v1/raw-materials/**", "/api/v1/inventory/**"), List.of("/inventory", "/bom", "/materials"), 51),
                feat("INVENTORY.STOCK_RESERVATION", "Stock Reservation", "Reserve raw glass stock for production orders", "INVENTORY", null, "SUPPLY_CHAIN", true, List.of("INVENTORY.STOCK_MANAGEMENT"), List.of("INVENTORY_WRITE"), List.of("/inventory", "/materials"), 52),

                // Production features & subfeature
                feat("PRODUCTION.WORK_ORDER", "Production Work Orders", "Release and schedule glass production orders", "PRODUCTION", null, "MANUFACTURING", true, List.of(), List.of("PRODUCTION_EXECUTE", "/api/v1/orders/**"), List.of("/orders", "/workflow", "/planning", "/wip"), 61),
                feat("PRODUCTION.JOB_CARD", "Production Job Cards", "Generate and track shop-floor job cards", "PRODUCTION", null, "MANUFACTURING", true, List.of("PRODUCTION.WORK_ORDER"), List.of("PRODUCTION_EXECUTE", "/api/v1/job-cards/**"), List.of("/job-cards"), 62),
                feat("PRODUCTION.QR_SCANNING", "QR Floor Scanning", "Scan job card QR codes at work centers", "PRODUCTION", null, "MANUFACTURING", true, List.of("PRODUCTION.JOB_CARD"), List.of("PRODUCTION_EXECUTE", "/api/v1/scan/**"), List.of("/scan", "/work-centers"), 63),
                feat("PRODUCTION.QR_SCANNING.OFFLINE_MODE", "Offline Mobile Sync", "Queue QR scans offline and sync on reconnect", "PRODUCTION", "PRODUCTION.QR_SCANNING", "MANUFACTURING", true, List.of("PRODUCTION.QR_SCANNING"), List.of("PRODUCTION_EXECUTE", "/api/v1/sync/**"), List.of("/scan"), 64),
                feat("PRODUCTION.SHIFT_HANDOVER", "Shift Handovers", "Record shift handover notes between operators", "PRODUCTION", null, "MANUFACTURING", true, List.of("PRODUCTION.WORK_ORDER"), List.of("PRODUCTION_EXECUTE", "/api/v1/shift-handovers/**"), List.of("/shift-handovers"), 65),
                feat("PRODUCTION.WORK_CENTER_DOWNTIME", "Work Center Downtime", "Track machine downtime and maintenance", "PRODUCTION", null, "MANUFACTURING", true, List.of("PRODUCTION.WORK_ORDER"), List.of("PRODUCTION_EXECUTE", "/api/v1/work-center-downtimes/**"), List.of("/work-centers/downtime", "/maintenance"), 66),

                // Quality features & subfeature
                feat("QUALITY.INSPECTION", "QC Inspection", "Inspect glass units for defects and release batches", "QUALITY", null, "MANUFACTURING", true, List.of(), List.of("QUALITY_INSPECT", "/api/v1/qc/**"), List.of("/qc", "/quality-control"), 71),
                feat("QUALITY.INSPECTION.CERTIFICATES", "QC Certificates", "Generate PDF quality compliance certificates", "QUALITY", "QUALITY.INSPECTION", "MANUFACTURING", true, List.of("QUALITY.INSPECTION"), List.of("QUALITY_INSPECT"), List.of("/qc"), 72),
                feat("QUALITY.REWORK", "QC Rework", "Manage rework tickets for rejected glass units", "QUALITY", null, "MANUFACTURING", true, List.of("QUALITY.INSPECTION"), List.of("QUALITY_INSPECT", "/api/v1/qc/rework/**"), List.of("/qc"), 73),

                // Packing & Dispatch
                feat("PACKING.RACK_MANAGEMENT", "Packing & Rack Management", "Pack QC-released glass onto shipping racks", "PACKING", null, "LOGISTICS", true, List.of("PRODUCTION.WORK_ORDER", "QUALITY.INSPECTION"), List.of("INVENTORY_WRITE", "/api/v1/packing/**"), List.of("/packing"), 81),
                feat("DISPATCH.DELIVERY", "Dispatch & Delivery", "Confirm dispatch and customer delivery", "DISPATCH", null, "LOGISTICS", true, List.of("PACKING.RACK_MANAGEMENT"), List.of("SALES_WRITE"), List.of("/dispatch"), 91),

                // Finance (configurable invoiceTrigger dependency)
                new FeatureDefinition(
                        "FINANCE.CUSTOMER_INVOICE",
                        "Customer Invoicing",
                        "Generate and issue customer invoices",
                        "FINANCE",
                        null,
                        "FINANCE",
                        false,
                        false,
                        List.of("SALES.QUOTATION"),
                        List.of("FINANCE_READ", "/api/v1/finance/**"),
                        List.of("/finance"),
                        "ACTIVE",
                        Map.of("configurableDependency", "invoiceTrigger", "allowedTriggers", List.of("SALES_ORDER", "DELIVERY_CONFIRMATION")),
                        101
                ),

                // Reports & Organization
                feat("REPORTS.PRODUCTION_DASHBOARD", "Production Dashboard", "Operational KPIs and production analytics", "REPORTS", null, "ANALYTICS", true, List.of(), List.of("REPORTING_VIEW", "/api/v1/reports/**"), List.of("/dashboard", "/reports", "/production-reports"), 111),
                feat("REPORTS.AUDIT_LOGS", "Company Audit Logs", "View company-level security and change audit trails", "REPORTS", null, "ANALYTICS", true, List.of(), List.of("AUDIT_VIEW", "/api/v1/audit/**"), List.of("/audit"), 112),
                feat("ORGANIZATION.MASTER_DATA", "Master Data", "Manage products, work centers, and plant master data", "ORGANIZATION", null, "ADMINISTRATION", true, List.of(), List.of("ORGANIZATION_MANAGE", "/api/v1/work-centers/**"), List.of("/master-data"), 121),
                feat("ORGANIZATION.USER_MANAGEMENT", "User & Role Management", "Manage company users, roles, and permissions", "ORGANIZATION", null, "ADMINISTRATION", true, List.of(), List.of("COMPANY_ADMIN", "/api/v1/company/users/**", "/api/v1/company/roles/**"), List.of("/settings"), 122),
                feat("ORGANIZATION.SETTINGS", "Company Settings", "Configure company timezone, currency, and workflows", "ORGANIZATION", null, "ADMINISTRATION", true, List.of(), List.of("COMPANY_ADMIN", "/api/v1/company/settings/**"), List.of("/settings"), 123),

                // Glass 3D Studio module & subfeatures
                mod("GLASS_3D_STUDIO", "Glass 3D Studio", "Interactive 3D glass product visualization, parametric design studio, structural visualizer, and GLB/PDF export", "ENGINEERING", true, List.of("/glass3d/catalogue", "/glass3d/design-studio", "/glass3d/structural", "/glass3d/configurator", "/glass3d/library", "/glass3d/realtime", "/glass3d/structural-realtime"), 130),
                feat("GLASS_3D_STUDIO.DESIGN_STUDIO", "3D Design Studio", "Parametric 3D glass modeling, shapes, curvature, and optical preview", "GLASS_3D_STUDIO", null, "ENGINEERING", true, List.of(), List.of("GLASS3D_VIEW", "/api/glass3d/**"), List.of("/glass3d/design-studio"), 131),
                feat("GLASS_3D_STUDIO.CONFIGURATOR", "3D Glass Configurator", "Save, approve, and link 3D glass configurations to ERP quotations and orders", "GLASS_3D_STUDIO", null, "ENGINEERING", true, List.of(), List.of("GLASS3D_CREATE", "/api/glass3d/configurations/**"), List.of("/glass3d/configurator"), 132),
                feat("GLASS_3D_STUDIO.MODEL_LIBRARY", "3D Model Library", "Upload, version, publish, and preview tenant-scoped GLB/glTF 3D assets", "GLASS_3D_STUDIO", null, "ENGINEERING", true, List.of(), List.of("GLASS3D_UPLOAD", "/api/glass3d/models/**"), List.of("/glass3d/library", "/glass3d/catalogue"), 133),
                feat("GLASS_3D_STUDIO.EXPORT", "3D GLB & Technical Export", "Export parametric GLB 2.0 3D models, JSON/CSV specs, and PDF engineering reports", "GLASS_3D_STUDIO", null, "ENGINEERING", true, List.of(), List.of("GLASS3D_EXPORT", "/api/glass3d/export/**"), List.of("/glass3d/configurator"), 134),

                // Domain B Advanced Glass Manufacturing Intelligence (fail-closed defaultAvailable = false)
                feat("GLASS_CONFIGURATOR", "Glass Configuration Engine", "Rule-based multi-layer glass configuration, glazing validation, and dynamic BOM/routing generation", "ESTIMATION", null, "DOMAIN_B", false, List.of("ESTIMATION"), List.of("GLASS.CONFIG.MANAGE", "/api/v1/glass-configurations/**"), List.of("/glass-configurator"), 210),
                feat("CUTTING_OPTIMIZATION_AI", "AI Glass Cutting & Yield Optimization", "Multi-order 2D nesting optimization SPI, remnant offcut tracking, and machine export adapters", "ESTIMATION", null, "DOMAIN_B", false, List.of("ESTIMATION", "INVENTORY"), List.of("CUTTING.OPTIMIZE", "CUTTING.EXPORT", "/api/v1/cutting-optimizations/**"), List.of("/cutting-optimization"), 220),
                feat("ADVANCED_PLANNING", "Advanced Finite-Capacity Planning", "Finite-capacity shift & furnace batch scheduling, bottleneck detection, and dynamic rescheduling", "PRODUCTION", null, "DOMAIN_B", false, List.of("PRODUCTION"), List.of("PLANNING.SCHEDULE", "/api/v1/planning/finite-schedule/**", "/api/v1/planning/bottlenecks/**", "/api/v1/planning/reschedule/**"), List.of("/planning"), 230),
                feat("DIGITAL_PASSPORT", "Digital Glass Passport", "End-to-end per-lite traceability passport with QR-based permission-controlled lifecycle timeline", "PRODUCTION", null, "DOMAIN_B", false, List.of("PRODUCTION"), List.of("PASSPORT.VIEW", "PASSPORT.TRACE", "/api/v1/passports/**"), List.of("/passports"), 240),
                feat("QUALITY_INTELLIGENCE", "Advanced Quality Intelligence", "Non-conformance report (NCR) workflow, defect Pareto, SPC analytics, and automatic scrap posting", "QUALITY", null, "DOMAIN_B", false, List.of("QUALITY"), List.of("QUALITY.NCR.MANAGE", "/api/v1/qc/ncrs/**", "/api/v1/qc/analytics/**"), List.of("/qc"), 250),
                feat("COST_INTELLIGENCE", "Manufacturing Cost Intelligence", "Planned-vs-actual material, furnace, labor, rework, and scrap cost ledger and variance analytics", "FINANCE", null, "DOMAIN_B", false, List.of("FINANCE"), List.of("COST_INTELLIGENCE.VIEW", "/api/v1/finance/manufacturing-costs/**"), List.of("/finance"), 260)
        );
    }

    private static FeatureDefinition mod(
            String key,
            String name,
            String desc,
            String category,
            boolean defaultAvailable,
            List<String> uiNav,
            int sortOrder
    ) {
        return new FeatureDefinition(
                key, name, desc, key, null, category, true, defaultAvailable,
                List.of(), List.of(), uiNav, "ACTIVE", Map.of(), sortOrder
        );
    }

    private static FeatureDefinition feat(
            String key,
            String name,
            String desc,
            String parentModule,
            String parentFeatureKey,
            String category,
            boolean defaultAvailable,
            List<String> deps,
            List<String> apiPerms,
            List<String> uiNav,
            int sortOrder
    ) {
        return new FeatureDefinition(
                key, name, desc, parentModule, parentFeatureKey, category, false, defaultAvailable,
                deps, apiPerms, uiNav, "ACTIVE", Map.of(), sortOrder
        );
    }
}
