package com.project;

import com.project.modules.featuremanagement.application.service.FeatureRegistryCatalog;
import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanFeatureEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanFeatureRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.util.List;
import java.util.UUID;

/**
 * Seeds plan catalogue and platform features for H2 tests.
 */
@Component
@Profile({"test", "e2e"})
public class H2DatabaseInitializer implements ApplicationRunner {

    private final SubscriptionPlanRepository planRepository;
    private final PlatformFeatureRepository platformFeatureRepository;
    private final ObjectMapper objectMapper;
    private final SubscriptionPlanFeatureRepository planFeatureRepository;
    private final DataSource dataSource;
    private final JdbcTemplate jdbcTemplate;

    public H2DatabaseInitializer(
            SubscriptionPlanRepository planRepository,
            PlatformFeatureRepository platformFeatureRepository,
            ObjectMapper objectMapper,
            SubscriptionPlanFeatureRepository planFeatureRepository,
            DataSource dataSource,
            JdbcTemplate jdbcTemplate
    ) {
        this.planRepository = planRepository;
        this.platformFeatureRepository = platformFeatureRepository;
        this.objectMapper = objectMapper;
        this.planFeatureRepository = planFeatureRepository;
        this.dataSource = dataSource;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        registerH2PostgresCompatibilityFunctions();
        if (platformFeatureRepository.count() == 0) {
            for (FeatureRegistryCatalog.FeatureDefinition def : FeatureRegistryCatalog.defaultDefinitions()) {
                PlatformFeatureEntity entity = new PlatformFeatureEntity();
                entity.setFeatureKey(def.featureKey());
                entity.setName(def.name());
                entity.setDescription(def.description());
                entity.setParentModule(def.parentModule());
                entity.setParentFeatureKey(def.parentFeatureKey());
                entity.setCategory(def.category());
                entity.setModule(def.isModule());
                entity.setDefaultAvailable(def.defaultAvailable());
                entity.setGloballyEnabled(true);
                entity.setDependenciesJson(objectMapper.writeValueAsString(def.dependencies()));
                entity.setApiPermissionsJson(objectMapper.writeValueAsString(def.apiPermissions()));
                entity.setUiNavigationJson(objectMapper.writeValueAsString(def.uiNavigation()));
                entity.setStatus(def.status());
                entity.setMetadataJson(objectMapper.writeValueAsString(def.metadata()));
                entity.setSortOrder(def.sortOrder());
                platformFeatureRepository.save(entity);
            }
        }

        if (planRepository.count() == 0) {
            SubscriptionPlanEntity starter = seedPlan("STARTER", "Starter", 0.00);
            SubscriptionPlanEntity professional = seedPlan("PROFESSIONAL", "Professional", 99.00);
            SubscriptionPlanEntity business = seedPlan("BUSINESS", "Business", 199.00);
            SubscriptionPlanEntity enterprise = seedPlan("ENTERPRISE", "Enterprise", 499.00);

            // Seed subscription_plan_features for H2 tests to match V56 migration
            if (planFeatureRepository != null && planFeatureRepository.count() == 0) {
                seedPlanFeatures(starter, professional, business, enterprise);
            }
        }
    }

    private void registerH2PostgresCompatibilityFunctions() {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("h2")) {
                return;
            }
        } catch (Exception ignored) {
            return;
        }
        try {
            jdbcTemplate.execute(
                    "CREATE ALIAS IF NOT EXISTS resolve_login_user_tenant_id FOR \"com.project.H2DatabaseInitializer.resolveLoginUserTenantId\""
            );
            jdbcTemplate.execute(
                    "CREATE ALIAS IF NOT EXISTS resolve_user_tenant_id_by_id FOR \"com.project.H2DatabaseInitializer.resolveUserTenantIdById\""
            );
            jdbcTemplate.execute(
                    "CREATE ALIAS IF NOT EXISTS resolve_active_user_tenant_id FOR \"com.project.H2DatabaseInitializer.resolveActiveUserTenantId\""
            );
            jdbcTemplate.execute(
                    "CREATE ALIAS IF NOT EXISTS set_config FOR \"com.project.H2DatabaseInitializer.setConfig\""
            );
        } catch (Exception ignored) {
            // Aliases may already exist from a previous test run; idempotent
        }
    }

    public static UUID resolveLoginUserTenantId(Connection conn, String username) throws java.sql.SQLException {
        if (username == null) return null;
        try (java.sql.PreparedStatement ps = conn.prepareStatement(
                "SELECT tenant_id FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1")) {
            ps.setString(1, username);
            try (java.sql.ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    Object val = rs.getObject(1);
                    if (val == null) return null;
                    return val instanceof UUID u ? u : UUID.fromString(val.toString());
                }
            }
        }
        return null;
    }

    public static UUID resolveUserTenantIdById(Connection conn, UUID userId) throws java.sql.SQLException {
        if (userId == null) return null;
        try (java.sql.PreparedStatement ps = conn.prepareStatement(
                "SELECT tenant_id FROM users WHERE id = ? LIMIT 1")) {
            ps.setObject(1, userId);
            try (java.sql.ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    Object val = rs.getObject(1);
                    if (val == null) return null;
                    return val instanceof UUID u ? u : UUID.fromString(val.toString());
                }
            }
        }
        return null;
    }

    public static UUID resolveActiveUserTenantId(Connection conn, UUID userId) throws java.sql.SQLException {
        if (userId == null) return null;
        try (java.sql.PreparedStatement ps = conn.prepareStatement(
                "SELECT tenant_id FROM users WHERE id = ? AND active = TRUE LIMIT 1")) {
            ps.setObject(1, userId);
            try (java.sql.ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    Object val = rs.getObject(1);
                    if (val == null) return null;
                    return val instanceof UUID u ? u : UUID.fromString(val.toString());
                }
            }
        }
        return null;
    }

    public static String setConfig(String name, String value, boolean isLocal) {
        return value;
    }

    private SubscriptionPlanEntity seedPlan(String code, String name, double price) {
        SubscriptionPlanEntity p = new SubscriptionPlanEntity();
        p.setPlanCode(code);
        p.setName(name);
        p.setBillingCycle("MONTHLY");
        p.setCurrency("AED");
        p.setPrice(BigDecimal.valueOf(price));
        p.setStatus("ACTIVE");
        planRepository.save(p);
        return p;
    }

    private void seedPlanFeatures(
            SubscriptionPlanEntity starter,
            SubscriptionPlanEntity professional,
            SubscriptionPlanEntity business,
            SubscriptionPlanEntity enterprise
    ) {
        // STARTER plan features
        List<String> starterFeatures = List.of(
            "CRM", "CRM.CUSTOMER_MANAGEMENT", "CRM.LEAD_MANAGEMENT", "CRM.FOLLOW_UP",
            "SALES", "SALES.ENQUIRY_MANAGEMENT", "SALES.QUOTATION",
            "ORGANIZATION", "ORGANIZATION.MASTER_DATA", "ORGANIZATION.USER_MANAGEMENT", "ORGANIZATION.SETTINGS",
            "REPORTS", "REPORTS.PRODUCTION_DASHBOARD", "REPORTS.AUDIT_LOGS"
        );

        // PROFESSIONAL plan features (includes STARTER + more)
        List<String> professionalFeatures = List.of(
            "ESTIMATION", "ESTIMATION.GLASS_AREA_CALCULATION", "ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER",
            "ESTIMATION.CUTTING_COST",
            "PROCUREMENT", "PROCUREMENT.SUPPLIER_MANAGEMENT", "PROCUREMENT.PURCHASE_ORDER", "PROCUREMENT.GOODS_RECEIPT",
            "INVENTORY", "INVENTORY.STOCK_MANAGEMENT", "INVENTORY.STOCK_RESERVATION",
            "PRODUCTION", "PRODUCTION.WORK_ORDER", "PRODUCTION.JOB_CARD", "PRODUCTION.QR_SCANNING",
            "QUALITY", "QUALITY.INSPECTION",
            "PACKING", "PACKING.RACK_MANAGEMENT",
            "DISPATCH", "DISPATCH.DELIVERY",
            "FINANCE", "FINANCE.CUSTOMER_INVOICE",
            "SALES.QUOTATION_APPROVAL"
        );

        // BUSINESS plan features (includes PROFESSIONAL + more)
        List<String> businessFeatures = List.of(
            "PRODUCTION.QR_SCANNING.OFFLINE_MODE",
            "PRODUCTION.SHIFT_HANDOVER", "PRODUCTION.WORK_CENTER_DOWNTIME",
            "QUALITY.INSPECTION.CERTIFICATES", "QUALITY.REWORK",
            "GLASS_3D_STUDIO", "GLASS_3D_STUDIO.DESIGN_STUDIO", "GLASS_3D_STUDIO.CONFIGURATOR",
            "GLASS_3D_STUDIO.MODEL_LIBRARY", "GLASS_3D_STUDIO.EXPORT"
        );

        // ENTERPRISE plan features (all features)
        List<String> enterpriseFeatures = List.of(
            "CRM", "CRM.CUSTOMER_MANAGEMENT", "CRM.LEAD_MANAGEMENT", "CRM.FOLLOW_UP",
            "SALES", "SALES.ENQUIRY_MANAGEMENT", "SALES.QUOTATION", "SALES.QUOTATION_APPROVAL",
            "SITE_SURVEY",
            "ESTIMATION", "ESTIMATION.GLASS_AREA_CALCULATION", "ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER", "ESTIMATION.CUTTING_COST",
            "PROCUREMENT", "PROCUREMENT.SUPPLIER_MANAGEMENT", "PROCUREMENT.PURCHASE_ORDER", "PROCUREMENT.GOODS_RECEIPT",
            "INVENTORY", "INVENTORY.STOCK_MANAGEMENT", "INVENTORY.STOCK_RESERVATION",
            "PRODUCTION", "PRODUCTION.WORK_ORDER", "PRODUCTION.JOB_CARD", "PRODUCTION.QR_SCANNING", "PRODUCTION.QR_SCANNING.OFFLINE_MODE", "PRODUCTION.SHIFT_HANDOVER", "PRODUCTION.WORK_CENTER_DOWNTIME",
            "QUALITY", "QUALITY.INSPECTION", "QUALITY.INSPECTION.CERTIFICATES", "QUALITY.REWORK",
            "PACKING", "PACKING.RACK_MANAGEMENT",
            "DISPATCH", "DISPATCH.DELIVERY",
            "PROJECTS",
            "FINANCE", "FINANCE.CUSTOMER_INVOICE",
            "REPORTS", "REPORTS.PRODUCTION_DASHBOARD", "REPORTS.AUDIT_LOGS",
            "ORGANIZATION", "ORGANIZATION.MASTER_DATA", "ORGANIZATION.USER_MANAGEMENT", "ORGANIZATION.SETTINGS",
            "GLASS_3D_STUDIO", "GLASS_3D_STUDIO.DESIGN_STUDIO", "GLASS_3D_STUDIO.CONFIGURATOR", "GLASS_3D_STUDIO.MODEL_LIBRARY", "GLASS_3D_STUDIO.EXPORT",
            "GLASS_CONFIGURATOR", "CUTTING_OPTIMIZATION_AI", "ADVANCED_PLANNING", "DIGITAL_PASSPORT", "QUALITY_INTELLIGENCE", "COST_INTELLIGENCE",
            "LANGUAGE_ENABLED"
        );

        seedFeaturesForPlan(starter.getId(), starterFeatures);
        seedFeaturesForPlan(professional.getId(), professionalFeatures);
        seedFeaturesForPlan(business.getId(), businessFeatures);
        seedFeaturesForPlan(enterprise.getId(), enterpriseFeatures);
    }

    private void seedFeaturesForPlan(UUID planId, List<String> featureKeys) {
        for (String featureKey : featureKeys) {
            SubscriptionPlanFeatureEntity pf = new SubscriptionPlanFeatureEntity();
            pf.setPlanId(planId);
            pf.setFeatureKey(featureKey);
            planFeatureRepository.save(pf);
        }
    }
}
