package com.project.modules.platformadmin.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService.AuditEventRequest;
import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.auditmanagement.infrastructure.repository.SecurityAuditLogRepository;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.subscriptionmanagement.domain.model.SubscriptionPlanEntity;
import com.project.modules.subscriptionmanagement.infrastructure.repository.SubscriptionPlanRepository;
import com.project.modules.tenancy.domain.model.CrossCompanyAccessGrantEntity;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.CrossCompanyAccessGrantRepository;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class PlatformAdminService {

    public record CompanySummaryView(
            UUID id,
            String slug,
            String name,
            String status,
            String subscriptionTier,
            boolean isDemo,
            int configVersion,
            String contactEmail,
            String customDomain,
            String deploymentUrl,
            long activeUsers,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record PlatformDashboardView(
            long totalCompanies,
            long activeCompanies,
            long suspendedCompanies,
            long deactivatedCompanies,
            long demoCompanies,
            long totalUsers,
            long registeredFeatures,
            long recentAuditCount
    ) {}

    public record CompanyHealthView(
            UUID companyId,
            String companyName,
            String status,
            int configVersion,
            long activeUsers,
            long enabledFeatureCount,
            boolean healthy,
            Instant checkedAt
    ) {}

    public record CreateCompanyRequest(
            String slug,
            String name,
            String subscriptionTier,
            String planCode,
            boolean isDemo,
            String contactEmail,
            String customDomain,
            String deploymentUrl,
            String adminUsername,
            String adminFullName,
            String adminPassword
    ) {}

    public record UpdateCompanyStatusRequest(String status, String reason, String customDomain, String deploymentUrl) {}

    public record PlatformAdminUserView(
            UUID id,
            String username,
            String fullName,
            boolean active,
            Instant createdAt
    ) {}

    public record CreatePlatformAdminRequest(String username, String fullName, String password) {}

    public record CrossCompanyAccessRequest(UUID targetTenantId, String reason, Integer durationMinutes) {}

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final SecurityAuditLogRepository auditLogRepository;
    private final CrossCompanyAccessGrantRepository grantRepository;
    private final FeatureAccessService featureAccessService;
    private final SecurityAuditService securityAuditService;
    private final PasswordEncoder passwordEncoder;
    private final SubscriptionPlanRepository subscriptionPlanRepository;
    private final SubscriptionLifecycleService subscriptionLifecycleService;

    public PlatformAdminService(
            TenantRepository tenantRepository,
            UserRepository userRepository,
            SecurityAuditLogRepository auditLogRepository,
            CrossCompanyAccessGrantRepository grantRepository,
            FeatureAccessService featureAccessService,
            SecurityAuditService securityAuditService,
            PasswordEncoder passwordEncoder,
            SubscriptionPlanRepository subscriptionPlanRepository,
            SubscriptionLifecycleService subscriptionLifecycleService
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.auditLogRepository = auditLogRepository;
        this.grantRepository = grantRepository;
        this.featureAccessService = featureAccessService;
        this.securityAuditService = securityAuditService;
        this.passwordEncoder = passwordEncoder;
        this.subscriptionPlanRepository = subscriptionPlanRepository;
        this.subscriptionLifecycleService = subscriptionLifecycleService;
    }

    public PlatformDashboardView getDashboard() {
        List<TenantEntity> all = tenantRepository.findAll();
        long active = all.stream().filter(t -> "ACTIVE".equalsIgnoreCase(t.getStatus())).count();
        long suspended = all.stream().filter(t -> "SUSPENDED".equalsIgnoreCase(t.getStatus())).count();
        long deactivated = all.stream().filter(t -> "DEACTIVATED".equalsIgnoreCase(t.getStatus())).count();
        long demo = all.stream().filter(TenantEntity::isDemo).count();
        long users = userRepository.count();
        long features = featureAccessService.listRegistry().size();
        long audits = auditLogRepository.count();
        return new PlatformDashboardView(all.size(), active, suspended, deactivated, demo, users, features, audits);
    }

    public List<CompanySummaryView> listCompanies() {
        return tenantRepository.findAll().stream()
                .sorted(Comparator.comparing(TenantEntity::getCreatedAt))
                .map(this::toSummary)
                .toList();
    }

    public CompanySummaryView getCompany(UUID companyId) {
        TenantEntity tenant = tenantRepository.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + companyId));
        return toSummary(tenant);
    }

    @Transactional
    public CompanySummaryView createCompany(CreateCompanyRequest req, UUID actorId, String actorUsername) {
        if (req.slug() == null || req.slug().isBlank() || req.name() == null || req.name().isBlank()) {
            throw new IllegalArgumentException("Company slug and name are required");
        }
        String normalizedSlug = req.slug().trim().toLowerCase().replaceAll("[^a-z0-9-]", "-");
        if (tenantRepository.existsBySlug(normalizedSlug)) {
            throw new IllegalArgumentException("Company slug already exists: " + normalizedSlug);
        }

        // Resolve the explicitly requested onboarding plan. planCode wins;
        // subscriptionTier is kept as a legacy alias. There is no implicit
        // plan: an unresolvable code fails the whole onboarding transaction.
        String requestedPlan = (req.planCode() != null && !req.planCode().isBlank())
                ? req.planCode().trim()
                : (req.subscriptionTier() != null && !req.subscriptionTier().isBlank()
                        ? req.subscriptionTier().trim() : null);
        SubscriptionPlanEntity plan = requestedPlan == null ? null
                : subscriptionPlanRepository.findByPlanCodeIgnoreCase(requestedPlan)
                        .filter(p -> "ACTIVE".equalsIgnoreCase(p.getStatus()))
                        .orElseThrow(() -> new com.project.modules.platformsettings.domain.exception
                                .BusinessRuleException("SUBSCRIPTION_PLAN_INVALID",
                                        "Unknown or inactive subscription plan: " + requestedPlan));
        if (plan == null) {
            throw new com.project.modules.platformsettings.domain.exception
                    .BusinessRuleException("SUBSCRIPTION_PLAN_INVALID",
                            "A subscription plan is required to onboard a company");
        }

        // Generate the tenant id up front and run the whole onboarding under the
        // NEW tenant's context: the connection-level RLS session variable is
        // fixed at checkout, so subscription/user inserts for the new tenant
        // would otherwise violate the tenant_isolation_policy WITH CHECK.
        UUID newTenantId = java.util.UUID.randomUUID();
        UUID previousTenantContext = com.project.modules.tenancy.api.TenantContext.getTenantId();
        com.project.modules.tenancy.api.TenantContext.setTenantId(newTenantId);
        try {
            return doCreateCompany(req, actorId, actorUsername, newTenantId, normalizedSlug, plan);
        } finally {
            com.project.modules.tenancy.api.TenantContext.setTenantId(previousTenantContext);
        }
    }

    private CompanySummaryView doCreateCompany(
            CreateCompanyRequest req, UUID actorId, String actorUsername,
            UUID newTenantId, String normalizedSlug, SubscriptionPlanEntity plan
    ) {
        TenantEntity tenant = new TenantEntity();
        tenant.setId(newTenantId);
        tenant.setSlug(normalizedSlug);
        tenant.setName(req.name().trim());
        tenant.setStatus(req.isDemo() ? "TRIAL" : "ACTIVE");
        tenant.setSubscriptionTier(plan.getPlanCode());
        tenant.setDemo(req.isDemo());
        if (req.customDomain() != null && !req.customDomain().isBlank()) {
            String domain = req.customDomain().trim().toLowerCase();
            if (tenantRepository.existsByCustomDomainIgnoreCase(domain)) {
                throw new IllegalArgumentException("Custom domain already registered: " + domain);
            }
            tenant.setCustomDomain(domain);
        }
        if (req.deploymentUrl() != null && !req.deploymentUrl().isBlank()) {
            tenant.setDeploymentUrl(req.deploymentUrl().trim());
        }
        tenant.setContactEmail(req.contactEmail());
        tenant.setConfigVersion(1);
        tenant.setUpdatedBy(actorId);
        TenantEntity saved = tenantRepository.save(tenant);

        // Provision the subscription from the selected plan before creating the
        // company administrator, so the admin user counts against the plan's
        // user quota from the start. All steps share this transaction.
        subscriptionLifecycleService.createSubscription(saved.getId(),
                new CreateSubscriptionRequest(plan.getPlanCode(), "ACTIVE", req.isDemo(),
                        false, null, "Tenant onboarding"),
                actorId, actorUsername);

        if (req.adminUsername() != null && !req.adminUsername().isBlank()
                && req.adminPassword() != null && !req.adminPassword().isBlank()) {
            UserEntity companyAdmin = new UserEntity();
            companyAdmin.setTenantId(saved.getId());
            companyAdmin.setUsername(req.adminUsername().trim());
            companyAdmin.setFullName(req.adminFullName() != null && !req.adminFullName().isBlank()
                    ? req.adminFullName().trim() : saved.getName() + " Super Admin");
            companyAdmin.setPasswordHash(passwordEncoder.encode(req.adminPassword()));
            companyAdmin.setRole(UserRole.COMPANY_SUPER_ADMIN);
            companyAdmin.setActive(true);
            userRepository.save(companyAdmin);
        }

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, saved.getId(),
                "COMPANY_MANAGEMENT", null,
                null, saved.getSlug() + ":" + saved.getStatus(),
                null, "Company onboarded", "PLATFORM_ADMIN", "SUCCESS",
                "COMPANY_CREATED", null,
                Map.of("companyId", saved.getId().toString(), "slug", saved.getSlug(), "isDemo", saved.isDemo())
        ));
        return toSummary(saved);
    }

    @Transactional
    public CompanySummaryView updateCompanyStatus(UUID companyId, UpdateCompanyStatusRequest req, UUID actorId, String actorUsername) {
        TenantEntity tenant = tenantRepository.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + companyId));
        String nextStatus = req.status() != null ? req.status().trim().toUpperCase() : "";
        if (!Set.of("ACTIVE", "SUSPENDED", "DEACTIVATED", "TRIAL").contains(nextStatus)) {
            throw new IllegalArgumentException("Invalid company status: " + nextStatus);
        }
        String prev = tenant.getStatus();
        if (req.status() != null && !req.status().isBlank()) {
            tenant.setStatus(nextStatus);
        }
        if (req.customDomain() != null) {
            String domain = req.customDomain().trim().toLowerCase();
            if (!domain.isEmpty()) {
                Optional<TenantEntity> existing = tenantRepository.findByCustomDomainIgnoreCase(domain);
                if (existing.isPresent() && !existing.get().getId().equals(companyId)) {
                    throw new IllegalArgumentException("Custom domain already in use by another company: " + domain);
                }
                tenant.setCustomDomain(domain);
            } else {
                tenant.setCustomDomain(null);
            }
        }
        if (req.deploymentUrl() != null) {
            tenant.setDeploymentUrl(req.deploymentUrl().trim().isEmpty() ? null : req.deploymentUrl().trim());
        }
        tenant.setConfigVersion(tenant.getConfigVersion() + 1);
        tenant.setUpdatedBy(actorId);
        TenantEntity saved = tenantRepository.save(tenant);
        featureAccessService.invalidateCache(companyId);

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, companyId,
                "COMPANY_MANAGEMENT", null,
                prev, nextStatus,
                null, req.reason(), "PLATFORM_ADMIN", "SUCCESS",
                "COMPANY_STATUS_CHANGED", null,
                Map.of("companyId", companyId.toString(), "previousStatus", prev, "newStatus", nextStatus)
        ));
        return toSummary(saved);
    }

    public CompanyHealthView getCompanyHealth(UUID companyId) {
        TenantEntity tenant = tenantRepository.findById(companyId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + companyId));
        long activeUsers = userRepository.countByTenantIdAndActiveTrue(companyId);
        long enabledCount = featureAccessService.getEffectiveFeaturesForTenant(companyId).features()
                .values().stream().filter(Boolean::booleanValue).count();
        boolean healthy = "ACTIVE".equalsIgnoreCase(tenant.getStatus()) || "TRIAL".equalsIgnoreCase(tenant.getStatus());
        return new CompanyHealthView(
                tenant.getId(), tenant.getName(), tenant.getStatus(),
                tenant.getConfigVersion(), activeUsers, enabledCount, healthy, Instant.now()
        );
    }

    public List<PlatformAdminUserView> listPlatformAdmins() {
        return userRepository.findByRole(UserRole.PLATFORM_SUPER_ADMIN).stream()
                .map(u -> new PlatformAdminUserView(u.getId(), u.getUsername(), u.getFullName(), u.isActive(), u.getCreatedAt()))
                .toList();
    }

    @Transactional
    public PlatformAdminUserView createPlatformAdmin(CreatePlatformAdminRequest req, UUID actorId, String actorUsername) {
        if (req.username() == null || req.username().isBlank() || req.password() == null || req.password().isBlank()) {
            throw new IllegalArgumentException("Username and password are required");
        }
        if (userRepository.findByUsername(req.username().trim()).isPresent()) {
            throw new IllegalArgumentException("Username already exists: " + req.username());
        }
        UserEntity admin = new UserEntity();
        admin.setTenantId(null);
        admin.setUsername(req.username().trim());
        admin.setFullName(req.fullName() != null && !req.fullName().isBlank() ? req.fullName().trim() : req.username().trim());
        admin.setPasswordHash(passwordEncoder.encode(req.password()));
        admin.setRole(UserRole.PLATFORM_SUPER_ADMIN);
        admin.setActive(true);
        UserEntity saved = userRepository.save(admin);

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, null,
                "PLATFORM_ADMIN", null,
                null, saved.getUsername(),
                null, "Platform admin created", "PLATFORM_ADMIN", "SUCCESS",
                "PLATFORM_ADMIN_CREATED", null,
                Map.of("targetUserId", saved.getId().toString(), "targetUsername", saved.getUsername())
        ));
        return new PlatformAdminUserView(saved.getId(), saved.getUsername(), saved.getFullName(), saved.isActive(), saved.getCreatedAt());
    }

    @Transactional
    public PlatformAdminUserView setPlatformAdminActive(UUID userId, boolean active, UUID actorId, String actorUsername) {
        UserEntity admin = userRepository.findById(userId)
                .filter(u -> u.getRole() == UserRole.PLATFORM_SUPER_ADMIN)
                .orElseThrow(() -> new IllegalArgumentException("Platform admin not found: " + userId));
        boolean prevActive = admin.isActive();
        admin.setActive(active);
        UserEntity saved = userRepository.save(admin);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, null,
                "PLATFORM_ADMIN", null,
                String.valueOf(prevActive), String.valueOf(active),
                null, active ? "Platform admin activated" : "Platform admin deactivated",
                "PLATFORM_ADMIN", "SUCCESS",
                active ? "USER_ACTIVATED" : "USER_DEACTIVATED", null,
                Map.of("targetUserId", userId.toString(), "active", active)
        ));
        return new PlatformAdminUserView(saved.getId(), saved.getUsername(), saved.getFullName(), saved.isActive(), saved.getCreatedAt());
    }

    public List<SecurityAuditLogEntity> listPlatformAuditLogs(UUID companyId, String eventType, String outcome, int limit) {
        int clamped = Math.max(1, Math.min(limit, 200));
        PageRequest page = PageRequest.of(0, clamped, Sort.by(Sort.Direction.DESC, "createdAt"));
        if (companyId != null) {
            return auditLogRepository.findByCompanyIdOrderByCreatedAtDesc(companyId, page);
        }
        if (eventType != null && !eventType.isBlank()) {
            return auditLogRepository.findByEventTypeOrderByCreatedAtDesc(eventType.trim(), page);
        }
        if (outcome != null && !outcome.isBlank()) {
            return auditLogRepository.findByOutcomeOrderByCreatedAtDesc(outcome.trim().toUpperCase(), page);
        }
        return auditLogRepository.findAll(page).getContent();
    }

    @Transactional
    public CrossCompanyAccessGrantEntity grantCrossCompanyAccess(
            CrossCompanyAccessRequest req, UUID actorId, String actorUsername
    ) {
        if (req.targetTenantId() == null || req.reason() == null || req.reason().isBlank()) {
            throw new IllegalArgumentException("targetTenantId and reason are required");
        }
        if (!tenantRepository.existsById(req.targetTenantId())) {
            throw new IllegalArgumentException("Company not found: " + req.targetTenantId());
        }
        int minutes = req.durationMinutes() != null ? Math.max(5, Math.min(req.durationMinutes(), 240)) : 30;
        CrossCompanyAccessGrantEntity grant = new CrossCompanyAccessGrantEntity();
        grant.setAdminUserId(actorId);
        grant.setAdminUsername(actorUsername);
        grant.setTargetTenantId(req.targetTenantId());
        grant.setReason(req.reason().trim());
        grant.setExpiresAt(Instant.now().plus(minutes, ChronoUnit.MINUTES));
        CrossCompanyAccessGrantEntity saved = grantRepository.save(grant);

        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, req.targetTenantId(),
                "CROSS_COMPANY_ACCESS", null,
                null, "expires:" + saved.getExpiresAt(),
                null, req.reason().trim(), "PLATFORM_ADMIN", "SUCCESS",
                "CROSS_COMPANY_ACCESS_GRANTED", null,
                Map.of("grantId", saved.getId().toString(), "targetTenantId", req.targetTenantId().toString(),
                        "durationMinutes", minutes)
        ));
        return saved;
    }

    public List<CrossCompanyAccessGrantEntity> listCrossCompanyGrants() {
        return grantRepository.findTop50ByOrderByGrantedAtDesc();
    }

    @Transactional
    public void revokeCrossCompanyGrant(UUID grantId, UUID actorId, String actorUsername) {
        CrossCompanyAccessGrantEntity grant = grantRepository.findById(grantId)
                .orElseThrow(() -> new IllegalArgumentException("Grant not found: " + grantId));
        grant.setRevokedAt(Instant.now());
        grantRepository.save(grant);
        securityAuditService.recordAudit(new AuditEventRequest(
                actorId, actorUsername, null, grant.getTargetTenantId(),
                "CROSS_COMPANY_ACCESS", null,
                "ACTIVE", "REVOKED",
                null, "Grant revoked", "PLATFORM_ADMIN", "SUCCESS",
                "CROSS_COMPANY_ACCESS_REVOKED", null,
                Map.of("grantId", grantId.toString())
        ));
    }

    private CompanySummaryView toSummary(TenantEntity t) {
        long activeUsers = userRepository.countByTenantIdAndActiveTrue(t.getId());
        return new CompanySummaryView(
                t.getId(), t.getSlug(), t.getName(), t.getStatus(),
                t.getSubscriptionTier(), t.isDemo(), t.getConfigVersion(),
                t.getContactEmail(), t.getCustomDomain(), t.getDeploymentUrl(),
                activeUsers, t.getCreatedAt(), t.getUpdatedAt()
        );
    }
}
