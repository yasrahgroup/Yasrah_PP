package com.project.modules.featuremanagement.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds the default tenant and Centralized Feature Registry entries on startup idempotently.
 * Only runs with PostgreSQL (production), not H2 (tests) due to PostgreSQL-specific ON CONFLICT syntax.
 */
@Component
@Order(1)
@ConditionalOnProperty(name = "spring.datasource.driver-class-name", havingValue = "org.postgresql.Driver")
public class FeatureRegistryInitializer implements ApplicationRunner {

    private final PlatformFeatureRepository platformFeatureRepository;
    private final TenantRepository tenantRepository;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;

    public FeatureRegistryInitializer(
            PlatformFeatureRepository platformFeatureRepository,
            TenantRepository tenantRepository,
            ObjectMapper objectMapper,
            JdbcTemplate jdbcTemplate
    ) {
        this.platformFeatureRepository = platformFeatureRepository;
        this.tenantRepository = tenantRepository;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        if (!tenantRepository.existsById(TenantContext.DEFAULT_TENANT_ID)) {
            TenantEntity defaultTenant = new TenantEntity();
            defaultTenant.setId(TenantContext.DEFAULT_TENANT_ID);
            defaultTenant.setSlug("default");
            defaultTenant.setName("Default Glass ERP Tenant");
            defaultTenant.setStatus("ACTIVE");
            defaultTenant.setSubscriptionTier("ENTERPRISE");
            defaultTenant.setConfigVersion(1);
            tenantRepository.save(defaultTenant);
        }

        for (FeatureRegistryCatalog.FeatureDefinition def : FeatureRegistryCatalog.defaultDefinitions()) {
            PlatformFeatureEntity entity = platformFeatureRepository.findById(def.featureKey())
                    .orElseGet(PlatformFeatureEntity::new);
            entity.setFeatureKey(def.featureKey());
            entity.setName(def.name());
            entity.setDescription(def.description());
            entity.setParentModule(def.parentModule());
            entity.setParentFeatureKey(def.parentFeatureKey());
            entity.setCategory(def.category());
            entity.setModule(def.isModule());
            entity.setDefaultAvailable(def.defaultAvailable());
            if (entity.getCreatedAt() == null) {
                entity.setGloballyEnabled(true);
            }
            entity.setDependenciesJson(objectMapper.writeValueAsString(def.dependencies()));
            entity.setApiPermissionsJson(objectMapper.writeValueAsString(def.apiPermissions()));
            entity.setUiNavigationJson(objectMapper.writeValueAsString(def.uiNavigation()));
            entity.setStatus(def.status());
            entity.setMetadataJson(objectMapper.writeValueAsString(def.metadata()));
            entity.setSortOrder(def.sortOrder());
            platformFeatureRepository.save(entity);
        }

        // Sync subscription plan features from FeatureRegistryCatalog using
        // plan-specific feature mappings. This runs after Flyway so platform_features
        // is already populated from FeatureRegistryCatalog.
        jdbcTemplate.execute(
                "INSERT INTO subscription_plan_features (plan_id, feature_key) " +
                "SELECT p.id, f.feature_key FROM subscription_plans p " +
                "JOIN platform_features f ON f.feature_key IN ( " +
                "  'CRM', 'CRM.CUSTOMER_MANAGEMENT', 'CRM.LEAD_MANAGEMENT', 'CRM.FOLLOW_UP', " +
                "  'SALES', 'SALES.ENQUIRY_MANAGEMENT', 'SALES.QUOTATION', " +
                "  'ORGANIZATION', 'ORGANIZATION.MASTER_DATA', 'ORGANIZATION.USER_MANAGEMENT', 'ORGANIZATION.SETTINGS', " +
                "  'REPORTS', 'REPORTS.PRODUCTION_DASHBOARD', 'REPORTS.AUDIT_LOGS' " +
                ") " +
                "WHERE p.plan_code = 'STARTER' " +
                "ON CONFLICT DO NOTHING"
        );
        jdbcTemplate.execute(
                "INSERT INTO subscription_plan_features (plan_id, feature_key) " +
                "SELECT p.id, f.feature_key FROM subscription_plans p " +
                "JOIN platform_features f ON f.feature_key IN ( " +
                "  'ESTIMATION', 'ESTIMATION.GLASS_AREA_CALCULATION', 'ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER', " +
                "  'ESTIMATION.CUTTING_COST', " +
                "  'PROCUREMENT', 'PROCUREMENT.SUPPLIER_MANAGEMENT', 'PROCUREMENT.PURCHASE_ORDER', 'PROCUREMENT.GOODS_RECEIPT', " +
                "  'INVENTORY', 'INVENTORY.STOCK_MANAGEMENT', 'INVENTORY.STOCK_RESERVATION', " +
                "  'PRODUCTION', 'PRODUCTION.WORK_ORDER', 'PRODUCTION.JOB_CARD', 'PRODUCTION.QR_SCANNING', " +
                "  'QUALITY', 'QUALITY.INSPECTION', " +
                "  'PACKING', 'PACKING.RACK_MANAGEMENT', " +
                "  'DISPATCH', 'DISPATCH.DELIVERY', " +
                "  'FINANCE', 'FINANCE.CUSTOMER_INVOICE', " +
                "  'SALES.QUOTATION_APPROVAL' " +
                ") " +
                "WHERE p.plan_code = 'PROFESSIONAL' " +
                "ON CONFLICT DO NOTHING"
        );
        jdbcTemplate.execute(
                "INSERT INTO subscription_plan_features (plan_id, feature_key) " +
                "SELECT p.id, f.feature_key FROM subscription_plans p " +
                "JOIN platform_features f ON f.feature_key IN ( " +
                "  'PRODUCTION.QR_SCANNING.OFFLINE_MODE', " +
                "  'PRODUCTION.SHIFT_HANDOVER', 'PRODUCTION.WORK_CENTER_DOWNTIME', " +
                "  'QUALITY.INSPECTION.CERTIFICATES', 'QUALITY.REWORK', " +
                "  'GLASS_3D_STUDIO', 'GLASS_3D_STUDIO.DESIGN_STUDIO', 'GLASS_3D_STUDIO.CONFIGURATOR', " +
                "  'GLASS_3D_STUDIO.MODEL_LIBRARY', 'GLASS_3D_STUDIO.EXPORT' " +
                ") " +
                "WHERE p.plan_code = 'BUSINESS' " +
                "ON CONFLICT DO NOTHING"
        );
        // ENTERPRISE receives every registered feature.
        jdbcTemplate.execute(
                "INSERT INTO subscription_plan_features (plan_id, feature_key) " +
                "SELECT p.id, f.feature_key FROM subscription_plans p " +
                "JOIN platform_features f ON true " +
                "WHERE p.plan_code = 'ENTERPRISE' " +
                "ON CONFLICT DO NOTHING"
        );
        try {
            TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
            jdbcTemplate.execute("SELECT set_config('app.current_tenant_id', '00000000-0000-0000-0000-000000000001', true)");
            jdbcTemplate.execute(
                    "INSERT INTO tenant_features (tenant_id, feature_key, enabled, availability_status, effective_from, updated_at) " +
                    "SELECT '00000000-0000-0000-0000-000000000001'::uuid, pf.feature_key, true, 'ACTIVE', NOW(), NOW() " +
                    "FROM platform_features pf " +
                    "WHERE pf.default_available = true " +
                    "ON CONFLICT (tenant_id, feature_key) DO NOTHING"
            );
        } finally {
            TenantContext.clear();
        }
    }
}