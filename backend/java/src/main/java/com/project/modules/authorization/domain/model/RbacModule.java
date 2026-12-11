package com.project.modules.authorization.domain.model;

/**
 * 13 segregated Glass ERP modules for independent RBAC access configuration.
 */
public enum RbacModule {
    COMPANY_ADMINISTRATION("Company Administration", "COMPANY_ADMIN"),
    HR_WORKFORCE("HR & Workforce Management", "HR_WORKFORCE"),
    PROCUREMENT("Procurement & Purchase", "PROCUREMENT"),
    INVENTORY("Inventory & Warehouse", "INVENTORY"),
    PRODUCTION("Production Management", "PRODUCTION"),
    SALES_CRM("Sales & CRM", "SALES_CRM"),
    PROJECTS_SITE("Project & Site Operations", "PROJECTS"),
    FINANCE("Finance & Accounts", "FINANCE"),
    QUALITY("Quality Management", "QUALITY"),
    DISPATCH_LOGISTICS("Dispatch & Logistics", "DISPATCH"),
    REPORTING("Reports & Analytics", "REPORTING"),
    DOCUMENTS("Document Management", "DOCUMENTS"),
    NOTIFICATIONS("Notifications & Communication", "NOTIFICATIONS"),
    GLASS_ENGINEERING("Glass Engineering", "GLASS_CONFIGURATOR");

    private final String displayName;
    private final String featureKey;

    RbacModule(String displayName, String featureKey) {
        this.displayName = displayName;
        this.featureKey = featureKey;
    }

    public String displayName() {
        return displayName;
    }

    public String featureKey() {
        return featureKey;
    }
}
