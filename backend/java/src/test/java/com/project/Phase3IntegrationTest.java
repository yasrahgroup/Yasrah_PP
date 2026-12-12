package com.project;

import com.project.modules.finance.application.service.FinanceService;
import com.project.modules.finance.application.service.FinanceService.*;
import com.project.modules.finance.domain.model.ExpenseEntity;
import com.project.modules.finance.domain.model.PaymentEntity;
import com.project.modules.inventory.application.service.DispatchService;
import com.project.modules.inventory.application.service.DispatchService.*;
import com.project.modules.projects.application.service.ProjectManagementService;
import com.project.modules.projects.application.service.ProjectManagementService.*;
import com.project.modules.projects.domain.model.HandoverChecklistEntity;
import com.project.modules.projects.domain.model.HandoverChecklistItemEntity;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.InstallationTeamMemberEntity;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import com.project.modules.projects.domain.model.SiteMaterialConsumptionEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.reporting.application.service.AnalyticsService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.SubscriptionStatus;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "spring.main.allow-bean-definition-overriding=true")
@ActiveProfiles("test")
@Transactional
class Phase3IntegrationTest {

    @Autowired private SubscriptionValidationService subscriptionService;
    @Autowired private SubscriptionLifecycleService lifecycleService;
    @Autowired private DispatchService dispatchService;
    @Autowired private ProjectManagementService projectManagementService;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private FinanceService financeService;
    @Autowired private AnalyticsService analyticsService;

    @AfterEach
    void clearTenant() {
        TenantContext.clear();
    }

    @Test
    void subscriptionPersistence_persistsAndEnforcesUserLimits() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        // A GET / read must never create or activate a subscription.
        SubscriptionStatus untouched = subscriptionService.getStatusForCurrentTenant();
        assertThat(untouched.tenantId()).isEqualTo(tenantId);
        assertThat(untouched.planCode()).isEqualTo(SubscriptionValidationService.STATUS_NONE);
        assertThat(untouched.status()).isEqualTo(SubscriptionValidationService.STATUS_NONE);
        assertThat(subscriptionService.getStatusForCurrentTenant().status())
                .as("GET must be side-effect free")
                .isEqualTo(SubscriptionValidationService.STATUS_NONE);
        assertThat(subscriptionService.isActive()).isFalse();
        assertThat(subscriptionService.canAddUser(tenantId, 0)).isFalse();

        SubscriptionStatus updated = subscriptionService.upsertSubscription(
                tenantId,
                new UpsertSubscriptionRequest(
                        "PRO",
                        "ACTIVE",
                        15,
                        Instant.now().plus(30, ChronoUnit.DAYS),
                        "MONTHLY",
                        new BigDecimal("1499.00"),
                        "AED",
                        true,
                        "Upgraded to Pro"
                )
        );
        assertThat(updated.planCode()).isEqualTo("PRO");
        assertThat(updated.maxUsers()).isEqualTo(15);
        assertThat(updated.currency()).isEqualTo("AED");
        assertThat(subscriptionService.canAddUser(tenantId, 14)).isTrue();
        assertThat(subscriptionService.canAddUser(tenantId, 15)).isFalse();
    }

    @Test
    void dispatchWorkflow_createsAndDeliversWithPod() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        // Provision a STARTER subscription so entitlements resolve
        lifecycleService.createSubscription(tenantId,
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        DispatchNoteView created = dispatchService.create(
                new CreateDispatchNoteRequest(
                        null, null, null, null,
                        "DXB-A-9921", "Tariq", "+971501234567",
                        "Business Bay Tower 2, Dubai",
                        List.of(new DispatchItemRequest(null, null, "R-01", "Tempered DGU 24mm", 12, new BigDecimal("18.500")))
                ),
                UUID.randomUUID()
        );

        assertThat(created.dispatchNo()).startsWith("DN-");
        assertThat(created.status()).isEqualTo("DRAFT");
        assertThat(created.totalQty()).isEqualTo(12);
        assertThat(created.items()).hasSize(1);

        // Proper workflow: DRAFT -> DISPATCHED -> DELIVERED
        DispatchNoteView dispatched = dispatchService.updateStatus(
                created.id(),
                new UpdateDispatchStatusRequest("DISPATCHED", null, null, null, "Site Engineer Ali", "Dispatched to site")
        );
        assertThat(dispatched.status()).isEqualTo("DISPATCHED");
        assertThat(dispatched.dispatchedAt()).isNotNull();

        DispatchNoteView delivered = dispatchService.updateStatus(
                dispatched.id(),
                new UpdateDispatchStatusRequest("DELIVERED", null, null, null, "Site Engineer Ali", "All 12 units intact")
        );
        assertThat(delivered.status()).isEqualTo("DELIVERED");
        assertThat(delivered.dispatchedAt()).isNotNull();
        assertThat(delivered.deliveredAt()).isNotNull();
        assertThat(delivered.receivedBy()).isEqualTo("Site Engineer Ali");
    }

    @Test
    void installationAndProjects_managesTeamsTasksAndSnags() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        ProjectEntity project = new ProjectEntity();
        project.setCustomerId(UUID.randomUUID());
        project.setName("Marina Gate Facade");
        project.setCode("PRJ-MG-01");
        project = projectRepository.saveAndFlush(project);

        InstallationTeamEntity team = projectManagementService.createTeam(
                new CreateTeamRequest("TEAM-A", "Facade Crew Alpha", "Hassan", "+971502223333", 6)
        );
        assertThat(team.getTeamCode()).isEqualTo("TEAM-A");

        InstallationTaskEntity task = projectManagementService.createTask(
                project.getId(),
                new CreateTaskRequest(team.getId(), "Install Curtain Wall Level 5", "Level 5 East", LocalDate.now().plusDays(3), "Night shift")
        );
        assertThat(task.getStatus()).isEqualTo("PENDING");

        InstallationTaskEntity completed = projectManagementService.updateTask(
                task.getId(),
                new UpdateTaskRequest(null, "COMPLETED", 100, null, "Signed off")
        );
        assertThat(completed.getStatus()).isEqualTo("COMPLETED");
        assertThat(completed.getProgressPct()).isEqualTo(100);

        ProjectSnagEntity snag = projectManagementService.createSnag(
                project.getId(),
                new CreateSnagRequest("Silicone joint gap", "Level 5 Mullion 3", "HIGH", team.getId(), "QA Inspector",
                        LocalDate.now().plusDays(2), "Site Engineer")
        );
        assertThat(snag.getStatus()).isEqualTo("OPEN");

        projectManagementService.transitionSnag(snag.getId(), "IN_PROGRESS", "QA Inspector");

        ProjectSnagEntity resolved = projectManagementService.updateSnag(
                snag.getId(),
                new UpdateSnagRequest("RESOLVED", null, null, null, "Resealed and inspected")
        );
        assertThat(resolved.getStatus()).isEqualTo("RESOLVED");
        assertThat(resolved.getResolvedAt()).isNotNull();

        ProjectDetailsView details = projectManagementService.getProjectDetails(project.getId());
        assertThat(details.taskCount()).isEqualTo(1);
        assertThat(details.completedTaskCount()).isEqualTo(1);
        assertThat(details.openSnagCount()).isZero();
    }

    @Test
    void installationCompletion_coversTeamMembersSnagLifecycleHandoversAndMaterialConsumption() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        ProjectEntity project = new ProjectEntity();
        project.setCustomerId(UUID.randomUUID());
        project.setName("Business Bay Retrofit");
        project.setCode("PRJ-BB-02");
        project = projectRepository.saveAndFlush(project);

        InstallationTeamEntity team = projectManagementService.createTeam(
                new CreateTeamRequest("TEAM-B", "Install Crew Beta", "Omar", "+971509998877", 4)
        );

        // Extended team roles
        InstallationTeamMemberEntity inspector = projectManagementService.createTeamMember(
                team.getId(),
                new CreateTeamMemberRequest("Layla QC", "QC_INSPECTOR", "+971501112222", "layla@example.com")
        );
        assertThat(inspector.getRole()).isEqualTo("QC_INSPECTOR");
        assertThat(inspector.isActive()).isTrue();

        assertThatThrownBy(() -> projectManagementService.createTeamMember(
                team.getId(), new CreateTeamMemberRequest("Bad Role", "CEO", null, null)))
                .isInstanceOf(IllegalArgumentException.class);

        InstallationTeamMemberEntity deactivated = projectManagementService.updateTeamMember(
                inspector.getId(), new UpdateTeamMemberRequest(null, null, null, null, false));
        assertThat(deactivated.isActive()).isFalse();
        assertThat(projectManagementService.listTeamMembers(team.getId())).hasSize(1);

        // Snag lifecycle with photos, verification and sign-off
        ProjectSnagEntity snag = projectManagementService.createSnag(
                project.getId(),
                new CreateSnagRequest("Cracked lite corner", "Level 2 North", "CRITICAL", team.getId(),
                        "Site Engineer", LocalDate.now().plusDays(1), "Hassan")
        );
        projectManagementService.addSnagPhoto(snag.getId(),
                new AddSnagPhotoRequest("https://cdn.example.com/snags/before-1.jpg", "Before repair", "BEFORE", "Hassan"));

        assertThatThrownBy(() -> projectManagementService.transitionSnag(snag.getId(), "CLOSED", "Admin"))
                .isInstanceOf(com.project.modules.platformsettings.domain.exception.BusinessRuleException.class);

        projectManagementService.transitionSnag(snag.getId(), "IN_PROGRESS", "Hassan");
        projectManagementService.updateSnag(snag.getId(),
                new UpdateSnagRequest("RESOLVED", null, null, null, "Lite replaced"));
        projectManagementService.addSnagPhoto(snag.getId(),
                new AddSnagPhotoRequest("https://cdn.example.com/snags/after-1.jpg", "After repair", "AFTER", "Hassan"));

        SnagDetailView detail = projectManagementService.getSnag(snag.getId());
        assertThat(detail.photos()).hasSize(2);

        projectManagementService.transitionSnag(snag.getId(), "VERIFIED", "Layla QC");
        ProjectSnagEntity signedOff = projectManagementService.snagCustomerSignoff(
                snag.getId(), new SnagSignoffRequest("Client Rep", "Accepted on site"));
        assertThat(signedOff.getCustomerSignoffBy()).isEqualTo("Client Rep");

        ProjectSnagEntity closed = projectManagementService.transitionSnag(snag.getId(), "CLOSED", "Admin");
        assertThat(closed.getStatus()).isEqualTo("CLOSED");
        assertThat(closed.getClosedAt()).isNotNull();

        // Reopen flow
        ProjectSnagEntity snag2 = projectManagementService.createSnag(
                project.getId(),
                new CreateSnagRequest("Handle loose", "Door D-04", "LOW", null, null, null, "Hassan")
        );
        projectManagementService.transitionSnag(snag2.getId(), "IN_PROGRESS", "Hassan");
        projectManagementService.updateSnag(snag2.getId(),
                new UpdateSnagRequest("RESOLVED", null, null, null, "Tightened"));
        ProjectSnagEntity reopened = projectManagementService.transitionSnag(snag2.getId(), "REOPENED", "Layla QC");
        assertThat(reopened.getStatus()).isEqualTo("REOPENED");
        assertThat(reopened.getReopenedCount()).isEqualTo(1);

        // Handover checklist with seeded items, completion gating and dual sign-off
        HandoverChecklistEntity handover = projectManagementService.createHandover(
                project.getId(),
                new CreateHandoverRequest("Final Handover", LocalDate.now().plusDays(7), null, true)
        );
        assertThat(handover.getChecklistNo()).startsWith("HOV-");

        HandoverDetailView handoverView = projectManagementService.getHandover(handover.getId());
        assertThat(handoverView.totalItems()).isGreaterThanOrEqualTo(10);
        assertThat(handoverView.requiredPendingItems()).isEqualTo(handoverView.totalItems());

        for (HandoverChecklistItemEntity item : handoverView.items()) {
            projectManagementService.updateHandoverItem(
                    item.getId(), new UpdateHandoverItemRequest("COMPLETED", "Site Team", null, null, null, null));
        }

        HandoverDetailView ready = projectManagementService.getHandover(handover.getId());
        assertThat(ready.checklist().getStatus()).isEqualTo("READY_FOR_SIGNOFF");
        assertThat(ready.requiredPendingItems()).isZero();

        projectManagementService.handoverSignoff(handover.getId(),
                new HandoverSignoffRequest("CUSTOMER", "Ahmed Al-Mansoori"));
        HandoverChecklistEntity signed = projectManagementService.handoverSignoff(handover.getId(),
                new HandoverSignoffRequest("PM", "Project Manager"));
        assertThat(signed.getStatus()).isEqualTo("SIGNED_OFF");
        assertThat(signed.getCustomerSignoffName()).isEqualTo("Ahmed Al-Mansoori");
        assertThat(signed.getPmSignoffName()).isEqualTo("Project Manager");

        // Site material consumption correlation
        SiteMaterialConsumptionEntity consumption = projectManagementService.createMaterialConsumption(
                project.getId(),
                new CreateMaterialConsumptionRequest(null, null, "Silicone Sealant", new BigDecimal("4.5"),
                        "LITRES", LocalDate.now(), "Perimeter seals", "Hassan")
        );
        assertThat(consumption.getUnit()).isEqualTo("LITRES");

        projectManagementService.createMaterialConsumption(
                project.getId(),
                new CreateMaterialConsumptionRequest(null, null, "Silicone Sealant", new BigDecimal("1.5"),
                        "litres", LocalDate.now().minusDays(1), null, "Hassan")
        );

        List<MaterialConsumptionSummary> summaries = projectManagementService.materialConsumptionSummary(project.getId());
        assertThat(summaries).hasSize(1);
        assertThat(summaries.get(0).totalQuantity()).isEqualByComparingTo("6.0");
        assertThat(summaries.get(0).entryCount()).isEqualTo(2);
        assertThat(summaries.get(0).unit()).isEqualTo("LITRES");

        projectManagementService.deleteMaterialConsumption(consumption.getId());
        assertThat(projectManagementService.listMaterialConsumptions(project.getId())).hasSize(1);
    }

    @Test
    void financeUaeVat5_computesOutputInputVatAndPayments() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        // Provision a STARTER subscription so entitlements resolve
        lifecycleService.createSubscription(tenantId,
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        financeService.updateSettings(new UpdateSettingsRequest("100123456789012", "AED", new BigDecimal("5.00"), "TAX-INV-", 30));

        InvoiceView inv = financeService.createInvoice(
                new CreateInvoiceRequest(
                        UUID.randomUUID(),
                        "Al Futtaim Contracting",
                        "100987654321098",
                        null,
                        null,
                        LocalDate.now(),
                        LocalDate.now().plusDays(30),
                        "AED",
                        "STANDARD_5",
                        "Dubai Creek Project",
                        List.of(new InvoiceItemRequest("Tempered Low-E DGU", new BigDecimal("10"), new BigDecimal("100.00")))
                ),
                UUID.randomUUID()
        );

        assertThat(inv.subtotal()).isEqualByComparingTo("1000.00");
        assertThat(inv.vatRate()).isEqualByComparingTo("5.00");
        assertThat(inv.vatAmount()).isEqualByComparingTo("50.00");
        assertThat(inv.totalAmount()).isEqualByComparingTo("1050.00");
        assertThat(inv.status()).isEqualTo("ISSUED");

        PaymentEntity partial = financeService.recordPayment(
                inv.id(),
                new RecordPaymentRequest(new BigDecimal("500.00"), LocalDate.now(), "BANK_TRANSFER", "REF-001", "Advance"),
                UUID.randomUUID()
        );
        assertThat(partial.getPaymentNo()).startsWith("PAY-");
        assertThat(financeService.getInvoice(inv.id()).status()).isEqualTo("PARTIALLY_PAID");

        financeService.recordPayment(
                inv.id(),
                new RecordPaymentRequest(new BigDecimal("550.00"), LocalDate.now(), "BANK_TRANSFER", "REF-002", "Final"),
                UUID.randomUUID()
        );
        InvoiceView paidInv = financeService.getInvoice(inv.id());
        assertThat(paidInv.status()).isEqualTo("PAID");
        assertThat(paidInv.balanceDue()).isEqualByComparingTo("0.00");

        ExpenseEntity exp = financeService.createExpense(
                new CreateExpenseRequest(
                        "RAW_MATERIAL",
                        "Emirates Float Glass",
                        "100555666777888",
                        null,
                        LocalDate.now(),
                        "AED",
                        new BigDecimal("400.00"),
                        new BigDecimal("5.00"),
                        "Float glass batch"
                ),
                UUID.randomUUID()
        );
        assertThat(exp.getVatAmount()).isEqualByComparingTo("20.00");
        assertThat(exp.getTotalAmount()).isEqualByComparingTo("420.00");

        VatReturnSummary vatReturn = financeService.getVatReturnSummary(LocalDate.now().minusDays(1), LocalDate.now().plusDays(1));
        assertThat(vatReturn.outputVat()).isEqualByComparingTo("50.00");
        assertThat(vatReturn.recoverableInputVat()).isEqualByComparingTo("20.00");
        assertThat(vatReturn.netVatPayable()).isEqualByComparingTo("30.00");

        Map<String, Object> analytics = analyticsService.getExecutiveAnalytics();
        assertThat(analytics).containsKeys("finance", "projects", "dispatch", "sales", "inventory");
        String csv = analyticsService.exportInvoicesCsv();
        assertThat(csv).contains("Al Futtaim Contracting").contains("1050.00");
    }
}
