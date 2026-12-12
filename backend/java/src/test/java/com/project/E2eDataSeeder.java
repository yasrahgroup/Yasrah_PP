package com.project;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Deterministic seed data for isolated E2E test execution.
 * Only active under the "e2e" Spring profile.
 */
@Component
@Profile("e2e")
public class E2eDataSeeder implements ApplicationRunner {

    public static final UUID COMPANY_A_ID = UUID.fromString("00000000-0000-0000-0000-0000000000a1");
    public static final UUID COMPANY_B_ID = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    public static final UUID COMPANY_C_ID = UUID.fromString("00000000-0000-0000-0000-0000000000c3");
    public static final UUID SUSPENDED_TENANT_ID = UUID.fromString("00000000-0000-0000-0000-0000000000d4");

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final TestDataHelper testDataHelper;

    public E2eDataSeeder(
            TenantRepository tenantRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            TestDataHelper testDataHelper
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.testDataHelper = testDataHelper;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        System.out.println("[E2E-SEED] Starting E2E data seeding...");
        final String defaultHash = passwordEncoder.encode("password123");
        // 1. Seed Tenants (Default + Isolated Companies A, B, C + Suspended)
        ensureTenant(TenantContext.DEFAULT_TENANT_ID, "default", "Default Glass ERP Tenant", "ACTIVE", "ENTERPRISE");
        ensureTenant(COMPANY_A_ID, "company-a", "Alpha Glass Industries", "ACTIVE", "ENTERPRISE");
        ensureTenant(COMPANY_B_ID, "company-b", "Beta Architectural Glass", "ACTIVE", "ENTERPRISE");
        ensureTenant(COMPANY_C_ID, "company-c", "Gamma Facade Solutions", "ACTIVE", "PROFESSIONAL");
        ensureTenant(SUSPENDED_TENANT_ID, "suspended-co", "Suspended Glass Co", "SUSPENDED", "TRIAL");

        // 2. Seed Platform Users (tenant_id = null)
        ensureUser(null, "superadmin", "Platform Super Admin", UserRole.PLATFORM_SUPER_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(null, "platformadmin", "Platform Admin", UserRole.PLATFORM_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(null, "support", "Platform Support", UserRole.PLATFORM_SUPPORT, true, "ACTIVE", defaultHash);
        ensureUser(null, "platformsupport", "Platform Support Admin", UserRole.PLATFORM_SUPPORT_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(null, "platformfinance", "Platform Finance Admin", UserRole.PLATFORM_FINANCE_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(null, "platformops", "Platform Operations Admin", UserRole.PLATFORM_OPERATIONS_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(null, "platformauditor", "Platform Auditor", UserRole.PLATFORM_AUDITOR, true, "ACTIVE", defaultHash);

        // 3. Seed Default Tenant Personas
        UUID def = TenantContext.DEFAULT_TENANT_ID;
        ensureUser(def, "owner", "Tariq Al-Mansoor", UserRole.COMPANY_OWNER, true, "ACTIVE", defaultHash);
        ensureUser(def, "companyadmin", "Sarah Jenkins", UserRole.COMPANY_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(def, "ahmed", "Ahmed Khan", UserRole.PRODUCTION_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "sales", "Khalid Mansoor", UserRole.SALES_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "salesexec", "Nadia Sales", UserRole.SALES_EXECUTIVE, true, "ACTIVE", defaultHash);
        ensureUser(def, "estimator", "Zainab Ali", UserRole.ESTIMATOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "procurement", "Faisal Al-Zaabi", UserRole.PROCUREMENT_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "warehouse", "Bilal Siddiqui", UserRole.STORE_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "rashid", "Rashid (OP-001)", UserRole.CUTTING_OPERATOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "joseph", "Joseph (OP-002)", UserRole.GRINDING_OPERATOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "arun", "Arun (OP-003)", UserRole.TEMPERING_OPERATOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "imran", "Imran (OP-004)", UserRole.ASSEMBLY_OPERATOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "mohammed", "Mohammed (OP-005)", UserRole.QC, true, "ACTIVE", defaultHash);
        ensureUser(def, "qcmgr", "Dr. Hassan Qasimi", UserRole.QUALITY_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "suresh", "Suresh (OP-006)", UserRole.PACKING, true, "ACTIVE", defaultHash);
        ensureUser(def, "dispatch", "Nasser Al-Nuaimi", UserRole.DISPATCH_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "finance", "Fatima Al-Marzooqi", UserRole.FINANCE_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(def, "accountant", "Rami Accountant", UserRole.ACCOUNTANT, true, "ACTIVE", defaultHash);
        ensureUser(def, "auditor", "Kareem Audit", UserRole.AUDITOR, true, "ACTIVE", defaultHash);
        ensureUser(def, "viewer", "Readonly Viewer", UserRole.VIEWER, true, "ACTIVE", defaultHash);
        ensureUser(def, "disabled_user", "Disabled Account", UserRole.VIEWER, false, "DEACTIVATED", defaultHash);

        // 4. Seed Multi-Tenant Company A, B, C, Suspended Users
        ensureUser(COMPANY_A_ID, "compa_admin", "Company A Admin", UserRole.COMPANY_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(COMPANY_A_ID, "compa_sales", "Company A Sales", UserRole.SALES_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(COMPANY_B_ID, "compb_admin", "Company B Admin", UserRole.COMPANY_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(COMPANY_B_ID, "compb_sales", "Company B Sales", UserRole.SALES_MANAGER, true, "ACTIVE", defaultHash);
        ensureUser(COMPANY_C_ID, "compc_admin", "Company C Admin", UserRole.COMPANY_ADMIN, true, "ACTIVE", defaultHash);
        ensureUser(SUSPENDED_TENANT_ID, "suspended_admin", "Suspended Tenant Admin", UserRole.COMPANY_ADMIN, true, "ACTIVE", defaultHash);

        // 5. Standard Work Centers & DGU Product
        testDataHelper.ensureStandardWorkCenters();
        testDataHelper.ensureDguProduct();
        System.out.println("[E2E-SEED] Completed E2E data seeding. Users count=" + userRepository.count());
    }

    private void ensureTenant(UUID id, String slug, String name, String status, String tier) {
        if (tenantRepository.findById(id).isPresent() || tenantRepository.findBySlug(slug).isPresent()) {
            return;
        }
        TenantEntity tenant = new TenantEntity();
        tenant.setId(id);
        tenant.setSlug(slug);
        tenant.setName(name);
        tenant.setStatus(status);
        tenant.setSubscriptionTier(tier);
        tenant.setDemo(false);
        tenantRepository.save(tenant);
    }

    private void ensureUser(UUID tenantId, String username, String fullName, UserRole role, boolean active, String status, String passwordHash) {
        if (userRepository.findByUsername(username).isPresent()) {
            return;
        }
        UserEntity user = new UserEntity();
        user.setTenantId(tenantId);
        user.setUsername(username);
        user.setEmail(username + "@yasrah.e2e");
        user.setFullName(fullName);
        user.setPasswordHash(passwordHash);
        user.setRole(role);
        user.setActive(active);
        user.setAccountStatus(status);
        userRepository.save(user);
    }
}
