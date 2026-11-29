package com.project;

import com.project.modules.finance.application.service.FinanceService;
import com.project.modules.finance.application.service.FinanceService.*;
import com.project.modules.finance.domain.model.ExpenseEntity;
import com.project.modules.finance.domain.model.PaymentEntity;
import com.project.modules.inventory.application.service.DispatchService;
import com.project.modules.inventory.application.service.DispatchService.*;
import com.project.modules.projects.application.service.ProjectManagementService;
import com.project.modules.projects.application.service.ProjectManagementService.*;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.reporting.application.service.AnalyticsService;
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

@SpringBootTest(properties = "spring.main.allow-bean-definition-overriding=true")
@ActiveProfiles("test")
@Transactional
class Phase3IntegrationTest {

    @Autowired private SubscriptionValidationService subscriptionService;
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

        SubscriptionStatus created = subscriptionService.getStatusForCurrentTenant();
        assertThat(created.tenantId()).isEqualTo(tenantId);
        assertThat(created.planCode()).isEqualTo("ENTERPRISE");
        assertThat(created.status()).isEqualTo("ACTIVE");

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

        DispatchNoteView delivered = dispatchService.updateStatus(
                created.id(),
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
                new CreateSnagRequest("Silicone joint gap", "Level 5 Mullion 3", "HIGH", team.getId(), "QA Inspector")
        );
        assertThat(snag.getStatus()).isEqualTo("OPEN");

        ProjectSnagEntity resolved = projectManagementService.updateSnag(
                snag.getId(),
                new UpdateSnagRequest("RESOLVED", null, "Resealed and inspected")
        );
        assertThat(resolved.getStatus()).isEqualTo("RESOLVED");
        assertThat(resolved.getResolvedAt()).isNotNull();

        ProjectDetailsView details = projectManagementService.getProjectDetails(project.getId());
        assertThat(details.taskCount()).isEqualTo(1);
        assertThat(details.completedTaskCount()).isEqualTo(1);
        assertThat(details.openSnagCount()).isZero();
    }

    @Test
    void financeUaeVat5_computesOutputInputVatAndPayments() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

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
