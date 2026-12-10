package com.project.modules.authorization.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.authorization.api.CompanyRoleLookupPort;
import com.project.modules.authorization.api.Permission;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Central RBAC permission resolver mapping platform and company roles to granular permissions,
 * enriched dynamically with company-defined custom roles and user-level permission overrides.
 */
@Service
public class PermissionService {

    private static final Logger log = LoggerFactory.getLogger(PermissionService.class);
    private static final TypeReference<List<String>> LIST_TYPE = new TypeReference<>() {};

    private static final EnumSet<Permission> ALL_COMPANY_PERMISSIONS = buildAllCompanyPermissions();
    private static final Map<UserRole, Set<Permission>> ROLE_PERMISSIONS = buildRolePermissions();

    private final CompanyRoleLookupPort companyRoleLookupPort;
    private final RbacPermissionEngine rbacPermissionEngine;
    private final ObjectMapper objectMapper;

    public PermissionService(
            ObjectProvider<CompanyRoleLookupPort> companyRoleLookupProvider,
            ObjectMapper objectMapper
    ) {
        this(companyRoleLookupProvider, null, objectMapper);
    }

    @Autowired
    public PermissionService(
            ObjectProvider<CompanyRoleLookupPort> companyRoleLookupProvider,
            ObjectProvider<RbacPermissionEngine> rbacPermissionEngineProvider,
            ObjectMapper objectMapper
    ) {
        this.companyRoleLookupPort = companyRoleLookupProvider != null ? companyRoleLookupProvider.getIfAvailable() : null;
        this.rbacPermissionEngine = rbacPermissionEngineProvider != null ? rbacPermissionEngineProvider.getIfAvailable() : null;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    private static EnumSet<Permission> buildAllCompanyPermissions() {
        EnumSet<Permission> set = EnumSet.noneOf(Permission.class);
        for (Permission p : Permission.values()) {
            if (!p.isPlatformOnly()) {
                set.add(p);
            }
        }
        return set;
    }

    private static Map<UserRole, Set<Permission>> buildRolePermissions() {
        Map<UserRole, Set<Permission>> map = new EnumMap<>(UserRole.class);

        // Platform-level roles
        map.put(UserRole.PLATFORM_SUPER_ADMIN, EnumSet.of(
                Permission.PLATFORM_SUPER_ADMIN,
                Permission.PLATFORM_COMPANY_MANAGE,
                Permission.PLATFORM_USER_MANAGE,
                Permission.PLATFORM_ROLE_MANAGE,
                Permission.PLATFORM_SUBSCRIPTION_MANAGE,
                Permission.PLATFORM_BILLING_VIEW,
                Permission.PLATFORM_CONFIGURATION_MANAGE,
                Permission.PLATFORM_SECURITY_MANAGE,
                Permission.PLATFORM_FEATURE_CONFIGURATION_MANAGE,
                Permission.PLATFORM_AUDIT_LOG_VIEW,
                Permission.PLATFORM_MONITORING_VIEW,
                Permission.AUDIT_VIEW
        ));
        map.put(UserRole.PLATFORM_ADMIN, EnumSet.of(
                Permission.PLATFORM_COMPANY_MANAGE,
                Permission.PLATFORM_USER_MANAGE,
                Permission.PLATFORM_ROLE_MANAGE,
                Permission.PLATFORM_FEATURE_CONFIGURATION_MANAGE,
                Permission.PLATFORM_AUDIT_LOG_VIEW,
                Permission.PLATFORM_MONITORING_VIEW,
                Permission.AUDIT_VIEW
        ));
        EnumSet<Permission> supportPerms = EnumSet.of(
                Permission.PLATFORM_AUDIT_LOG_VIEW,
                Permission.PLATFORM_MONITORING_VIEW,
                Permission.AUDIT_VIEW
        );
        map.put(UserRole.PLATFORM_SUPPORT, supportPerms);
        map.put(UserRole.PLATFORM_SUPPORT_ADMIN, supportPerms);
        map.put(UserRole.PLATFORM_FINANCE_ADMIN, EnumSet.of(
                Permission.PLATFORM_SUBSCRIPTION_MANAGE,
                Permission.PLATFORM_BILLING_VIEW,
                Permission.REPORTING_VIEW
        ));
        map.put(UserRole.PLATFORM_AUDITOR, EnumSet.of(
                Permission.PLATFORM_AUDIT_LOG_VIEW,
                Permission.AUDIT_VIEW
        ));

        // Company-level admin & management roles
        map.put(UserRole.COMPANY_OWNER, ALL_COMPANY_PERMISSIONS);
        map.put(UserRole.COMPANY_SUPER_ADMIN, ALL_COMPANY_PERMISSIONS);
        map.put(UserRole.ADMIN, ALL_COMPANY_PERMISSIONS);

        // Company Admin: full company administration and operational modules, segregated from financial posting/period close
        EnumSet<Permission> companyAdminPerms = EnumSet.copyOf(ALL_COMPANY_PERMISSIONS);
        companyAdminPerms.remove(Permission.FINANCE_PAYMENT_APPROVE);
        companyAdminPerms.remove(Permission.FINANCE_JOURNAL_POST);
        companyAdminPerms.remove(Permission.ACCOUNTING_PERIOD_CLOSE);
        map.put(UserRole.COMPANY_ADMIN, companyAdminPerms);

        EnumSet<Permission> generalManagerPerms = EnumSet.of(
                Permission.CRM_MANAGE, Permission.CRM_CUSTOMER_VIEW, Permission.CRM_CUSTOMER_CREATE, Permission.CRM_CUSTOMER_UPDATE,
                Permission.SALES_READ, Permission.SALES_WRITE, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.SALES_QUOTATION_APPROVE, Permission.SALES_QUOTATION_DISCOUNT_APPROVE, Permission.SALES_ORDER_APPROVE,
                Permission.PROCUREMENT_READ, Permission.PROCUREMENT_WRITE, Permission.PROCUREMENT_PURCHASE_ORDER_APPROVE,
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_ADJUSTMENT_APPROVE,
                Permission.GLASS_ENGINEERING_MANAGE,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_CREATE, Permission.PRODUCTION_ORDER_UPDATE, Permission.PRODUCTION_JOB_CANCEL,
                Permission.PROJECTS_MANAGE, Permission.PROJECTS_INSTALLATION_COMPLETE,
                Permission.QUALITY_INSPECT, Permission.QUALITY_INSPECTION_APPROVE, Permission.QUALITY_NONCONFORMANCE_CLOSE,
                Permission.DISPATCH_DELIVERY_CONFIRM, Permission.REPORTING_VIEW
        );
        map.put(UserRole.GENERAL_MANAGER, generalManagerPerms);

        map.put(UserRole.OPERATIONS_MANAGER, EnumSet.of(
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW,
                Permission.INVENTORY_STOCK_ADJUST, Permission.INVENTORY_STOCK_ADJUSTMENT_APPROVE, Permission.INVENTORY_STOCK_TRANSFER,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_CREATE,
                Permission.PRODUCTION_ORDER_UPDATE, Permission.PRODUCTION_JOB_CANCEL,
                Permission.QUALITY_INSPECT, Permission.QUALITY_INSPECTION_APPROVE,
                Permission.DISPATCH_DELIVERY_CONFIRM, Permission.PROJECTS_MANAGE, Permission.PROJECTS_INSTALLATION_COMPLETE,
                Permission.REPORTING_VIEW
        ));

        EnumSet<Permission> managerPerms = EnumSet.of(
                Permission.COMPANY_ADMIN, Permission.COMPANY_USER_VIEW, Permission.ORGANIZATION_MANAGE,
                Permission.CRM_MANAGE, Permission.CRM_CUSTOMER_VIEW, Permission.CRM_CUSTOMER_CREATE, Permission.CRM_CUSTOMER_UPDATE,
                Permission.SALES_READ, Permission.SALES_WRITE, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.SALES_QUOTATION_APPROVE, Permission.SALES_QUOTATION_DISCOUNT_APPROVE, Permission.SALES_ORDER_APPROVE,
                Permission.PROCUREMENT_READ, Permission.PROCUREMENT_WRITE, Permission.PROCUREMENT_PURCHASE_ORDER_APPROVE,
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_ADJUST,
                Permission.INVENTORY_STOCK_ADJUSTMENT_APPROVE, Permission.INVENTORY_STOCK_TRANSFER,
                Permission.GLASS_ENGINEERING_MANAGE, Permission.GLASS_CONFIG_MANAGE, Permission.CUTTING_OPTIMIZE, Permission.CUTTING_EXPORT,
                Permission.GLASS3D_VIEW, Permission.GLASS3D_MANAGE,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_CREATE, Permission.PRODUCTION_ORDER_UPDATE, Permission.PRODUCTION_JOB_CANCEL,
                Permission.PLANNING_SCHEDULE, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.PROJECTS_MANAGE, Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.PROJECTS_INSTALLATION_COMPLETE,
                Permission.QUALITY_INSPECT, Permission.QUALITY_INSPECTION_CREATE, Permission.QUALITY_INSPECTION_APPROVE, Permission.QUALITY_NONCONFORMANCE_CLOSE, Permission.QUALITY_NCR_MANAGE,
                Permission.DISPATCH_DELIVERY_CONFIRM,
                Permission.FINANCE_READ, Permission.COST_INTELLIGENCE_VIEW, Permission.APPROVAL_DECIDE, Permission.REPORTING_VIEW
        );
        map.put(UserRole.MANAGER, managerPerms);
        map.put(UserRole.DEPARTMENT_MANAGER, managerPerms);
        map.put(UserRole.SUPERVISOR, EnumSet.of(
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_UPDATE,
                Permission.PLANNING_SCHEDULE, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW, Permission.QUALITY_INSPECT,
                Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.GLASS3D_VIEW
        ));
        map.put(UserRole.EXECUTIVE, EnumSet.of(
                Permission.CRM_CUSTOMER_VIEW, Permission.CRM_CUSTOMER_CREATE,
                Permission.SALES_READ, Permission.SALES_WRITE, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.REPORTING_VIEW
        ));

        // Functional company roles
        map.put(UserRole.SALES_MANAGER, EnumSet.of(
                Permission.CRM_MANAGE, Permission.CRM_CUSTOMER_VIEW, Permission.CRM_CUSTOMER_CREATE, Permission.CRM_CUSTOMER_UPDATE,
                Permission.SALES_READ, Permission.SALES_WRITE, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.SALES_QUOTATION_APPROVE, Permission.SALES_QUOTATION_DISCOUNT_APPROVE, Permission.SALES_ORDER_APPROVE,
                Permission.GLASS_ENGINEERING_MANAGE, Permission.PROJECTS_VIEW, Permission.GLASS3D_VIEW, Permission.APPROVAL_DECIDE,
                Permission.REPORTING_VIEW
        ));
        map.put(UserRole.SALES_EXECUTIVE, EnumSet.of(
                Permission.CRM_CUSTOMER_VIEW, Permission.CRM_CUSTOMER_CREATE,
                Permission.SALES_READ, Permission.SALES_WRITE, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.GLASS3D_VIEW
        ));
        EnumSet<Permission> estimationPerms = EnumSet.of(
                Permission.GLASS_ENGINEERING_MANAGE, Permission.SALES_READ, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE
        );
        map.put(UserRole.ESTIMATION_ENGINEER, estimationPerms);

        map.put(UserRole.PROCUREMENT_MANAGER, EnumSet.of(
                Permission.PROCUREMENT_READ, Permission.PROCUREMENT_WRITE, Permission.PROCUREMENT_PURCHASE_ORDER_APPROVE,
                Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW, Permission.APPROVAL_DECIDE, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.PROCUREMENT_EXECUTIVE, EnumSet.of(
                Permission.PROCUREMENT_READ, Permission.PROCUREMENT_WRITE, Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW
        ));

        EnumSet<Permission> warehouseMgrPerms = EnumSet.of(
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE,
                Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_ADJUST, Permission.INVENTORY_STOCK_ADJUSTMENT_APPROVE,
                Permission.INVENTORY_STOCK_TRANSFER, Permission.PROCUREMENT_READ, Permission.REPORTING_VIEW
        );
        map.put(UserRole.STORE_MANAGER, warehouseMgrPerms);
        map.put(UserRole.WAREHOUSE_MANAGER, warehouseMgrPerms);
        map.put(UserRole.WAREHOUSE_OPERATOR, EnumSet.of(
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_TRANSFER
        ));

        map.put(UserRole.PRODUCTION_MANAGER, EnumSet.of(
                Permission.GLASS_ENGINEERING_MANAGE, Permission.GLASS_CONFIG_MANAGE, Permission.CUTTING_OPTIMIZE, Permission.CUTTING_EXPORT,
                Permission.PROJECTS_MANAGE, Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.PROJECTS_INSTALLATION_COMPLETE,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_CREATE, Permission.PRODUCTION_ORDER_UPDATE, Permission.PRODUCTION_JOB_CANCEL,
                Permission.PLANNING_SCHEDULE, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.QUALITY_INSPECT, Permission.QUALITY_NCR_MANAGE, Permission.COST_INTELLIGENCE_VIEW, Permission.APPROVAL_DECIDE,
                Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW, Permission.GLASS3D_VIEW, Permission.GLASS3D_MANAGE, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.PRODUCTION_SUPERVISOR, EnumSet.of(
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_ORDER_UPDATE,
                Permission.PLANNING_SCHEDULE, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW,
                Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE
        ));
        EnumSet<Permission> operatorPerms = EnumSet.of(
                Permission.SALES_READ, Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW,
                Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.GLASS3D_VIEW
        );
        map.put(UserRole.PRODUCTION_OPERATOR, operatorPerms);
        map.put(UserRole.MACHINE_OPERATOR, EnumSet.of(Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW));
        map.put(UserRole.OPERATOR, operatorPerms);
        map.put(UserRole.CUTTING_OPERATOR, EnumSet.of(
                Permission.SALES_READ, Permission.INVENTORY_READ, Permission.INVENTORY_STOCK_VIEW,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW,
                Permission.CUTTING_EXPORT, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.GLASS3D_VIEW
        ));
        map.put(UserRole.GRINDING_OPERATOR, operatorPerms);
        map.put(UserRole.TEMPERING_OPERATOR, operatorPerms);
        map.put(UserRole.IGU_ASSEMBLY_OPERATOR, operatorPerms);
        map.put(UserRole.ASSEMBLY_OPERATOR, operatorPerms);

        map.put(UserRole.ESTIMATOR, EnumSet.of(
                Permission.CRM_CUSTOMER_VIEW,
                Permission.SALES_READ, Permission.SALES_QUOTATION_VIEW, Permission.SALES_QUOTATION_CREATE,
                Permission.GLASS_ENGINEERING_MANAGE, Permission.GLASS_CONFIG_MANAGE, Permission.CUTTING_OPTIMIZE, Permission.CUTTING_EXPORT,
                Permission.COST_INTELLIGENCE_VIEW,
                Permission.GLASS3D_VIEW, Permission.GLASS3D_MANAGE, Permission.PROJECTS_VIEW,
                Permission.REPORTING_VIEW
        ));

        map.put(UserRole.QUALITY_MANAGER, EnumSet.of(
                Permission.PRODUCTION_ORDER_VIEW, Permission.PRODUCTION_EXECUTE,
                Permission.QUALITY_INSPECT, Permission.QUALITY_INSPECTION_CREATE, Permission.QUALITY_INSPECTION_APPROVE,
                Permission.QUALITY_NCR_MANAGE, Permission.QUALITY_NONCONFORMANCE_CLOSE,
                Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE, Permission.APPROVAL_DECIDE,
                Permission.GLASS3D_VIEW, Permission.GLASS3D_MANAGE, Permission.REPORTING_VIEW
        ));
        EnumSet<Permission> qcPerms = EnumSet.of(
                Permission.SALES_READ, Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW,
                Permission.QUALITY_INSPECT, Permission.QUALITY_INSPECTION_CREATE,
                Permission.QUALITY_NCR_MANAGE, Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.PROJECTS_VIEW, Permission.PROJECTS_WRITE, Permission.GLASS3D_VIEW
        );
        map.put(UserRole.QC_INSPECTOR, qcPerms);
        map.put(UserRole.QC, qcPerms);

        EnumSet<Permission> packingPerms = EnumSet.of(
                Permission.SALES_READ, Permission.INVENTORY_READ, Permission.INVENTORY_WRITE,
                Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_TRANSFER,
                Permission.PRODUCTION_EXECUTE, Permission.PRODUCTION_ORDER_VIEW,
                Permission.PASSPORT_VIEW, Permission.PASSPORT_TRACE,
                Permission.PROJECTS_VIEW, Permission.GLASS3D_VIEW
        );
        map.put(UserRole.PACKING_OPERATOR, packingPerms);
        map.put(UserRole.PACKING, packingPerms);

        map.put(UserRole.DISPATCH_MANAGER, EnumSet.of(
                Permission.SALES_READ, Permission.SALES_WRITE,
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW, Permission.INVENTORY_STOCK_TRANSFER,
                Permission.DISPATCH_DELIVERY_CONFIRM, Permission.PRODUCTION_ORDER_VIEW, Permission.PASSPORT_VIEW, Permission.GLASS3D_VIEW, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.DISPATCH_OPERATOR, EnumSet.of(
                Permission.INVENTORY_READ, Permission.INVENTORY_WRITE, Permission.INVENTORY_STOCK_VIEW, Permission.DISPATCH_DELIVERY_CONFIRM
        ));

        map.put(UserRole.PROJECT_MANAGER, EnumSet.of(
                Permission.PROJECTS_MANAGE, Permission.PROJECTS_INSTALLATION_COMPLETE, Permission.SALES_READ, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.SITE_ENGINEER, EnumSet.of(
                Permission.PROJECTS_MANAGE, Permission.PROJECTS_INSTALLATION_COMPLETE
        ));

        map.put(UserRole.ACCOUNTANT, EnumSet.of(
                Permission.SALES_READ, Permission.PROCUREMENT_READ, Permission.FINANCE_READ, Permission.FINANCE_WRITE,
                Permission.COST_INTELLIGENCE_VIEW, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.FINANCE_MANAGER, EnumSet.of(
                Permission.SALES_READ, Permission.PROCUREMENT_READ, Permission.PROCUREMENT_PURCHASE_ORDER_APPROVE,
                Permission.FINANCE_READ, Permission.FINANCE_WRITE, Permission.FINANCE_INVOICE_APPROVE, Permission.FINANCE_PAYMENT_APPROVE,
                Permission.FINANCE_JOURNAL_POST, Permission.ACCOUNTING_PERIOD_CLOSE,
                Permission.COST_INTELLIGENCE_VIEW, Permission.APPROVAL_DECIDE,
                Permission.REPORTING_VIEW, Permission.REPORTS_FINANCIAL_EXPORT, Permission.AUDIT_VIEW
        ));
        map.put(UserRole.FINANCE_VIEWER, EnumSet.of(
                Permission.FINANCE_READ, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.HR_MANAGER, EnumSet.of(
                Permission.COMPANY_USER_VIEW, Permission.COMPANY_USER_CREATE, Permission.COMPANY_USER_UPDATE,
                Permission.ORGANIZATION_MANAGE, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.AUDITOR, EnumSet.of(
                Permission.SALES_READ, Permission.PROCUREMENT_READ, Permission.INVENTORY_READ,
                Permission.INVENTORY_STOCK_VIEW, Permission.CRM_CUSTOMER_VIEW,
                Permission.PRODUCTION_ORDER_VIEW, Permission.PASSPORT_VIEW,
                Permission.FINANCE_READ, Permission.COST_INTELLIGENCE_VIEW,
                Permission.PROJECTS_VIEW, Permission.GLASS3D_VIEW,
                Permission.REPORTING_VIEW, Permission.REPORTS_FINANCIAL_EXPORT, Permission.AUDIT_VIEW
        ));
        map.put(UserRole.VIEWER, EnumSet.of(
                Permission.CRM_CUSTOMER_VIEW, Permission.SALES_READ, Permission.SALES_QUOTATION_VIEW,
                Permission.INVENTORY_STOCK_VIEW, Permission.PRODUCTION_ORDER_VIEW, Permission.PASSPORT_VIEW,
                Permission.PROJECTS_VIEW, Permission.GLASS3D_VIEW, Permission.REPORTING_VIEW
        ));
        map.put(UserRole.CUSTOMER, EnumSet.of(
                Permission.SALES_READ, Permission.SALES_QUOTATION_VIEW, Permission.FINANCE_READ
        ));
        map.put(UserRole.SUPPLIER, EnumSet.of(
                Permission.PROCUREMENT_READ
        ));

        return Collections.unmodifiableMap(map);
    }

    public Set<Permission> permissionsFor(UserRole role) {
        return ROLE_PERMISSIONS.getOrDefault(role, EnumSet.noneOf(Permission.class));
    }

    public boolean hasPermission(UserRole role, Permission permission) {
        return permissionsFor(role).contains(permission);
    }

    /**
     * Resolves all permission codes (both dot-style and enum names) for a user,
     * combining base role permissions, custom company role permissions, and user overrides.
     */
    public Set<String> resolveEffectivePermissionCodes(UserEntity user) {
        Set<String> codes = new LinkedHashSet<>();
        for (Permission p : permissionsFor(user.getRole())) {
            codes.add(p.code());
            codes.add(p.name());
        }

        if (!user.getRole().isPlatformRole()) {
            if (user.getCompanyRoleId() != null && companyRoleLookupPort != null && user.getTenantId() != null) {
                for (String perm : companyRoleLookupPort.findRolePermissions(user.getCompanyRoleId(), user.getTenantId())) {
                    addNormalizedPermission(codes, perm);
                }
            }
            if (user.getCustomPermissionsJson() != null && !user.getCustomPermissionsJson().isBlank()) {
                try {
                    List<String> custom = objectMapper.readValue(user.getCustomPermissionsJson(), LIST_TYPE);
                    for (String perm : custom) {
                        addNormalizedPermission(codes, perm);
                    }
                } catch (Exception e) {
                    log.warn("Malformed custom_permissions_json for user {}: {}", user.getId(), e.getMessage());
                }
            }
        }

        if (rbacPermissionEngine != null && user.getId() != null) {
            codes.addAll(rbacPermissionEngine.resolveEffectivePermissionCodes(user));
            codes.removeAll(rbacPermissionEngine.resolveDeniedPermissionCodes(user));
        }
        return codes;
    }

    private void addNormalizedPermission(Set<String> target, String raw) {
        if (raw == null || raw.isBlank()) return;
        String trimmed = raw.trim().toUpperCase();
        // Never allow company-level overrides to grant platform-only permissions
        for (Permission p : Permission.values()) {
            if (p.name().equalsIgnoreCase(trimmed) || p.code().equalsIgnoreCase(trimmed)) {
                if (!p.isPlatformOnly()) {
                    target.add(p.code());
                    target.add(p.name());
                }
                return;
            }
        }
        if (!trimmed.startsWith("PLATFORM.")) {
            target.add(trimmed);
        }
    }
}
