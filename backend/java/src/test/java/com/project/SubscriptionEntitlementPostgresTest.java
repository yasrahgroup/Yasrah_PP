package com.project;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.subscriptionmanagement.infrastructure.repository.TenantSubscriptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.*;

/**
 * PostgreSQL/Testcontainers verification of the subscription entitlement
 * foundation: plan catalogue seeding, subscription provisioning, atomic quota
 * enforcement, feature entitlements and tenant isolation under real RLS.
 */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class SubscriptionEntitlementPostgresTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.autoconfigure.exclude", () ->
                "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,"
                        + "org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired TenantRepository tenantRepository;
    @Autowired TenantSubscriptionRepository subscriptionRepository;
    @Autowired SubscriptionPlanRepository planRepository;
    @Autowired SubscriptionLifecycleService lifecycleService;
    @Autowired EntitlementPort entitlementPort;
    @Autowired UserRepository userRepository;
    @Autowired JdbcTemplate jdbcTemplate;

    private UUID previousContext;

    @AfterEach
    void resetContext() {
        TenantContext.setTenantId(previousContext);
    }

    private TenantEntity newTenant(String slug) {
        TenantEntity t = new TenantEntity();
        t.setSlug(slug + "-" + UUID.randomUUID().toString().substring(0, 8));
        t.setName("Test " + slug);
        t.setStatus("ACTIVE");
        t.setSubscriptionTier("STARTER");
        // tenants table carries no tenant_id column, so it is not RLS-scoped.
        return tenantRepository.save(t);
    }

    private void asTenant(UUID tenantId) {
        previousContext = TenantContext.getTenantId();
        TenantContext.setTenantId(tenantId);
    }

    @Test
    void v56SeedsPlanCatalogueWithQuotasAndFeatures() {
        assertThat(planRepository.findByPlanCodeIgnoreCase("STARTER")).isPresent();
        assertThat(planRepository.findByPlanCodeIgnoreCase("ENTERPRISE")).isPresent();
        Integer quotaCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM subscription_plan_quotas", Integer.class);
        assertThat(quotaCount).isGreaterThanOrEqualTo(40); // 10 quotas x 4 plans
        Integer featureCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM subscription_plan_features", Integer.class);
        assertThat(featureCount).isGreaterThan(0);
    }

    @Test
    void onboardingStyleProvisioningCreatesUsableSubscription() {
        TenantEntity tenant = newTenant("prov");
        asTenant(tenant.getId());
        TenantSubscriptionEntity sub = lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");
        assertThat(sub.getStatus()).isEqualTo("ACTIVE");
        assertThat(sub.getPlanCode()).isEqualTo("STARTER");
        assertThatCode(() -> entitlementPort.assertSubscriptionActive(tenant.getId()))
                .doesNotThrowAnyException();
    }

    @Test
    void starterPlanUserQuotaIsEnforcedAtomically() {
        TenantEntity tenant = newTenant("quota");
        asTenant(tenant.getId());
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        // STARTER allows 5 active users. Fill the quota with real user rows.
        for (int i = 0; i < 5; i++) {
            UserEntity u = new UserEntity();
            u.setTenantId(tenant.getId());
            u.setUsername("quota-user-" + tenant.getId() + "-" + i);
            u.setFullName("Quota User " + i);
            u.setPasswordHash("x");
            u.setRole(UserRole.OPERATOR);
            u.setActive(true);
            userRepository.save(u);
        }

        BusinessRuleException ex = catchThrowableOfType(
                () -> entitlementPort.consumeQuota(tenant.getId(), "USERS", "overflow-" + UUID.randomUUID(), "COMPANY_USER"),
                BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_QUOTA_EXCEEDED");

        // Deactivating a user releases capacity.
        UserEntity one = userRepository.findByTenantId(tenant.getId()).get(0);
        one.setActive(false);
        userRepository.save(one);
        assertThatCode(() -> entitlementPort.consumeQuota(tenant.getId(), "USERS",
                "after-release-" + UUID.randomUUID(), "COMPANY_USER"))
                .doesNotThrowAnyException();
    }

    @Test
    void planFeaturesGateEntitlements() {
        TenantEntity tenant = newTenant("feat");
        asTenant(tenant.getId());
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        // STARTER includes CRM.LEAD_MANAGEMENT but not QUALITY.INSPECTION.
        assertThat(entitlementPort.isFeatureEntitled(tenant.getId(), "CRM.LEAD_MANAGEMENT")).isTrue();
        assertThat(entitlementPort.isFeatureEntitled(tenant.getId(), "QUALITY.INSPECTION")).isFalse();
    }

    @Test
    void suspendedSubscriptionBlocksEntitlements() {
        TenantEntity tenant = newTenant("susp");
        asTenant(tenant.getId());
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");
        lifecycleService.transition(tenant.getId(), "SUSPENDED", null, "tester", "non-payment");

        assertThat(entitlementPort.isFeatureEntitled(tenant.getId(), "CRM.LEAD_MANAGEMENT")).isFalse();
        BusinessRuleException ex = catchThrowableOfType(
                () -> entitlementPort.assertSubscriptionActive(tenant.getId()), BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_SUSPENDED");
    }

    @Test
    void tenantIsolationBlocksCrossTenantSubscriptionAccess() {
        TenantEntity tenantA = newTenant("isoA");
        TenantEntity tenantB = newTenant("isoB");
        asTenant(tenantA.getId());
        lifecycleService.createSubscription(tenantA.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        // Switch to tenant B's context: tenant A's subscription must be invisible.
        TenantContext.setTenantId(tenantB.getId());
        assertThat(subscriptionRepository.findById(tenantA.getId())).isEmpty();
        BusinessRuleException ex = catchThrowableOfType(
                () -> entitlementPort.consumeQuota(tenantA.getId(), "USERS", "x", "T"),
                BusinessRuleException.class);
        assertThat(ex.getCode()).isEqualTo("SUBSCRIPTION_NOT_FOUND");
    }
}
