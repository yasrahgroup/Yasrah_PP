package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.sales.application.dto.OrderDtos.ProductionOrderCreate;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.reporting.api.SyncChangePublisher;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ServiceUnitTests {

    @Mock private ProductionOrderRepository orderRepository;
    @Mock private CustomerRepository customerRepository;
    @Mock private ProjectRepository projectRepository;
    @Mock private ProductRepository productRepository;
    @Mock private JobCardRepository jobCardRepository;
    @Mock private WorkCenterRepository workCenterRepository;
    @Mock private RoutingStepRepository routingStepRepository;
    @Mock private SyncChangePublisher syncChangePublisher;
    @Mock private NotificationService notificationService;
    @Mock private com.project.modules.glassengineering.api.ApprovedDesignRevisionPort designRevisionPort;

    @Test
    void jwtAccessAndRefreshTokensValidateCorrectly() {
        AppProperties props = new AppProperties();
        props.setSecretKey("unit-test-secret-key-minimum-32-chars");
        props.setAccessTokenMinutes(60);
        props.setRefreshTokenDays(7);

        JwtService jwtService = new JwtService(props);
        UUID userId = UUID.randomUUID();
        String access = jwtService.createAccessToken(userId, "MANAGER", "ahmed.khan");
        String refresh = jwtService.createRefreshToken(userId, "MANAGER");

        Claims accessClaims = jwtService.parseAndValidate(access, "access");
        assertThat(accessClaims).isNotNull();
        assertThat(accessClaims.getSubject()).isEqualTo(userId.toString());
        assertThat(accessClaims.get("role", String.class)).isEqualTo("MANAGER");
        assertThat(jwtService.parseAndValidate(access, "refresh")).isNull();

        Claims refreshClaims = jwtService.parseAndValidate(refresh, "refresh");
        assertThat(refreshClaims).isNotNull();
        assertThat(jwtService.parseAndValidate(refresh, "access")).isNull();
    }

    @Test
    void orderServiceCalculatesAreaAndRejectsMissingCustomer() {
        AppProperties orderProps = new AppProperties();
        OrderService service = new OrderService(
                orderRepository, customerRepository, projectRepository, productRepository,
                jobCardRepository, workCenterRepository, routingStepRepository,
                syncChangePublisher, notificationService, orderProps,
                mock(com.project.modules.glassengineering.api.ApprovedDesignRevisionPort.class)
        );
        UUID customerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();

        UUID tenantId = com.project.modules.tenancy.api.TenantContext.currentOrDefault();
        when(customerRepository.findByIdAndTenantId(customerId, tenantId)).thenReturn(Optional.empty());
        ProductionOrderCreate badReq = new ProductionOrderCreate(
                customerId, null, productId, "6mm Clear",
                new BigDecimal("1200"), new BigDecimal("1800"), 40,
                LocalDate.now().plusDays(10), null, null, 2
        );

        assertThatThrownBy(() -> service.createOrder(badReq, UUID.randomUUID()))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Customer not found");

        CustomerEntity cust = new CustomerEntity();
        cust.setId(customerId);
        cust.setName("Al Noor");
        ProductEntity prod = new ProductEntity();
        prod.setId(productId);
        prod.setCode("DGU");
        prod.setName("DGU");
        prod.setLitesPerUnit(2);

        when(customerRepository.findByIdAndTenantId(customerId, tenantId)).thenReturn(Optional.of(cust));
        when(productRepository.findByIdAndTenantId(productId, tenantId)).thenReturn(Optional.of(prod));
        when(orderRepository.saveAndFlush(any())).thenAnswer(inv -> {
            ProductionOrderEntity e = inv.getArgument(0);
            e.setId(UUID.randomUUID());
            return e;
        });

        var res = service.createOrder(badReq, UUID.randomUUID());
        assertThat(res.areaM2()).isEqualByComparingTo("86.400");
        verify(customerRepository, times(2)).findByIdAndTenantId(customerId, tenantId);
        verify(productRepository).findByIdAndTenantId(productId, tenantId);
        verify(syncChangePublisher).publishUpsert(eq("production_order"), any(), any());
    }

    @Test
    void productionReleaseRequiresCurrentApprovedDesignRevision() {
        UUID orderId = UUID.randomUUID();
        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setId(orderId);
        order.setStatus(com.project.modules.sales.domain.model.OrderStatus.DRAFT);
        order.setDesignRevisionId(UUID.randomUUID());
        when(orderRepository.findByIdAndTenantId(
                orderId, com.project.modules.tenancy.api.TenantContext.currentOrDefault()
        )).thenReturn(Optional.of(order));
        when(designRevisionPort.isApprovedCurrentRevision(order.getDesignRevisionId())).thenReturn(false);

        OrderService service = new OrderService(
                orderRepository, customerRepository, projectRepository, productRepository,
                jobCardRepository, workCenterRepository, routingStepRepository,
                syncChangePublisher, notificationService, new AppProperties(), designRevisionPort
        );

        assertThatThrownBy(() -> service.generateJobCard(orderId))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("current approved engineering design revision");
        verify(jobCardRepository, never()).saveAndFlush(any());
    }

    @Test
    void scanServicePreventsDuplicateActiveOperationRuns() {
        com.project.modules.identity.infrastructure.repository.UserRepository userRepo = mock(com.project.modules.identity.infrastructure.repository.UserRepository.class);
        com.project.modules.production.infrastructure.repository.OperationRunRepository runRepo = mock(com.project.modules.production.infrastructure.repository.OperationRunRepository.class);
        com.project.modules.production.infrastructure.repository.ScanEventRepository eventRepo = mock(com.project.modules.production.infrastructure.repository.ScanEventRepository.class);
        com.project.modules.sales.infrastructure.repository.ProductionOrderRepository poRepo = mock(com.project.modules.sales.infrastructure.repository.ProductionOrderRepository.class);
        com.project.modules.production.internal.ScanAuditHelper auditHelper = mock(com.project.modules.production.internal.ScanAuditHelper.class);
        com.project.modules.production.application.service.JobCardService jcService = mock(com.project.modules.production.application.service.JobCardService.class);

        com.project.modules.production.application.service.ScanService scanService = new com.project.modules.production.application.service.ScanService(
                userRepo, jobCardRepository, workCenterRepository, routingStepRepository,
                runRepo, poRepo, customerRepository, productRepository,
                eventRepo, auditHelper, jcService, syncChangePublisher, notificationService
        );

        UUID qrToken = UUID.randomUUID();
        UUID stepId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID workCenterId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        com.project.modules.production.domain.model.JobCardEntity jc = new com.project.modules.production.domain.model.JobCardEntity();
        jc.setId(jobCardId);
        jc.setJobCardNo("JC-001");
        jc.setQrToken(qrToken);
        jc.setStatus(com.project.modules.production.domain.model.JobCardStatus.OPEN);

        com.project.modules.production.domain.model.RoutingStepEntity step = new com.project.modules.production.domain.model.RoutingStepEntity();
        step.setId(stepId);
        step.setJobCardId(jobCardId);
        step.setWorkCenterId(workCenterId);
        step.setSequence(1);
        step.setStage(com.project.modules.organization.domain.model.StageEnum.CUTTING);
        step.setStatus(com.project.modules.production.domain.model.RoutingStepStatus.NOT_STARTED);

        com.project.modules.organization.domain.model.WorkCenterEntity wc = new com.project.modules.organization.domain.model.WorkCenterEntity();
        wc.setId(workCenterId);
        wc.setCode("CUT-01");
        wc.setName("Cutting Center 1");
        wc.setStage(com.project.modules.organization.domain.model.StageEnum.CUTTING);

        com.project.modules.identity.domain.model.UserEntity user = new com.project.modules.identity.domain.model.UserEntity();
        user.setId(userId);
        user.setUsername("test.operator");
        user.setRole(com.project.modules.identity.domain.model.UserRole.OPERATOR);

        when(userRepo.findById(userId)).thenReturn(Optional.of(user));
        when(jobCardRepository.findByQrTokenForUpdate(qrToken)).thenReturn(Optional.of(jc));
        when(workCenterRepository.findByCodeAndActiveTrue("CUT-01")).thenReturn(Optional.of(wc));
        when(routingStepRepository.findByJobCardIdAndWorkCenterIdForUpdate(jobCardId, workCenterId)).thenReturn(Optional.of(step));

        // Simulate that an active operation run is already in progress
        when(runRepo.findFirstByRoutingStepIdAndStatus(stepId, com.project.modules.production.domain.model.OperationRunStatus.IN_PROGRESS))
                .thenReturn(Optional.of(new com.project.modules.production.domain.model.OperationRunEntity()));

        com.project.modules.production.application.dto.ScanDtos.ScanRequest req =
                new com.project.modules.production.application.dto.ScanDtos.ScanRequest(
                        qrToken, "CUT-01", "START", null, null, null, null, null
                );

        assertThatThrownBy(() -> scanService.processScan(req, userId))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("already in progress for this step");
    }

    @Test
    void scanServiceRejectsExpiredQrToken() {
        com.project.modules.identity.infrastructure.repository.UserRepository userRepo = mock(com.project.modules.identity.infrastructure.repository.UserRepository.class);
        com.project.modules.production.infrastructure.repository.OperationRunRepository runRepo = mock(com.project.modules.production.infrastructure.repository.OperationRunRepository.class);
        com.project.modules.production.infrastructure.repository.ScanEventRepository eventRepo = mock(com.project.modules.production.infrastructure.repository.ScanEventRepository.class);
        com.project.modules.sales.infrastructure.repository.ProductionOrderRepository poRepo = mock(com.project.modules.sales.infrastructure.repository.ProductionOrderRepository.class);
        com.project.modules.production.internal.ScanAuditHelper auditHelper = mock(com.project.modules.production.internal.ScanAuditHelper.class);
        com.project.modules.production.application.service.JobCardService jcService = mock(com.project.modules.production.application.service.JobCardService.class);

        com.project.modules.production.application.service.ScanService scanService = new com.project.modules.production.application.service.ScanService(
                userRepo, jobCardRepository, workCenterRepository, routingStepRepository,
                runRepo, poRepo, customerRepository, productRepository,
                eventRepo, auditHelper, jcService, syncChangePublisher, notificationService
        );

        UUID qrToken = UUID.randomUUID();
        UUID userId = UUID.randomUUID();

        com.project.modules.production.domain.model.JobCardEntity jc = new com.project.modules.production.domain.model.JobCardEntity();
        jc.setId(UUID.randomUUID());
        jc.setJobCardNo("JC-EXPIRED");
        jc.setQrToken(qrToken);
        jc.setQrExpiresAt(java.time.Instant.now().minus(2, java.time.temporal.ChronoUnit.HOURS)); // Expired 2 hours ago
        jc.setStatus(com.project.modules.production.domain.model.JobCardStatus.OPEN);

        com.project.modules.identity.domain.model.UserEntity user = new com.project.modules.identity.domain.model.UserEntity();
        user.setId(userId);
        user.setUsername("test.operator");
        user.setRole(com.project.modules.identity.domain.model.UserRole.OPERATOR);

        when(userRepo.findById(userId)).thenReturn(Optional.of(user));
        when(jobCardRepository.findByQrTokenForUpdate(qrToken)).thenReturn(Optional.of(jc));

        com.project.modules.production.application.dto.ScanDtos.ScanRequest req =
                new com.project.modules.production.application.dto.ScanDtos.ScanRequest(
                        qrToken, "CUT-01", "START", null, null, null, null, null
                );

        assertThatThrownBy(() -> scanService.processScan(req, userId))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("expired");
    }

    @Test
    void productionStartupFailsWhenSecretKeyIsInsecure() {
        org.springframework.mock.env.MockEnvironment mockEnv = new org.springframework.mock.env.MockEnvironment();
        mockEnv.setActiveProfiles("production");

        AppProperties insecureProps = new AppProperties();
        insecureProps.setEnv("production");
        insecureProps.setSecretKey("prod-only-replace-this-in-production-with-32-chars-random");

        ProjectApplication appWithDefaultSecret = new ProjectApplication(mockEnv, insecureProps);
        assertThatThrownBy(appWithDefaultSecret::validateProductionSecuritySecrets)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CRITICAL SECURITY CONFIGURATION ERROR");

        insecureProps.setSecretKey("short-secret");
        assertThatThrownBy(appWithDefaultSecret::validateProductionSecuritySecrets)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("CRITICAL SECURITY CONFIGURATION ERROR");

        insecureProps.setSecretKey("a-very-strong-production-secret-key-32-chars-plus");
        org.junit.jupiter.api.Assertions.assertDoesNotThrow(appWithDefaultSecret::validateProductionSecuritySecrets);
    }

    @Test
    void defaultRoutingStagesAdaptToGlassProductType() {
        OrderService service = new OrderService(
                orderRepository, customerRepository, projectRepository, productRepository,
                jobCardRepository, workCenterRepository, routingStepRepository,
                syncChangePublisher, notificationService, new AppProperties(),
                mock(com.project.modules.glassengineering.api.ApprovedDesignRevisionPort.class)
        );

        var temperedStages = service.defaultRoutingStages("TEMPERED_GLASS");
        assertThat(temperedStages).hasSize(5);
        assertThat(temperedStages.stream().map(s -> s.get("stage"))).containsExactly(
                "CUTTING", "GRINDING", "TEMPERING", "QC", "PACKING"
        );

        var laminatedStages = service.defaultRoutingStages("LAMINATED_ARCHITECTURAL");
        assertThat(laminatedStages).hasSize(5);
        assertThat(laminatedStages.stream().map(s -> s.get("stage"))).containsExactly(
                "CUTTING", "GRINDING", "ASSEMBLY", "QC", "PACKING"
        );

        var defaultStages = service.defaultRoutingStages(null);
        assertThat(defaultStages).hasSize(6);
        assertThat(defaultStages.stream().map(s -> s.get("stage"))).containsExactly(
                "CUTTING", "GRINDING", "TEMPERING", "ASSEMBLY", "QC", "PACKING"
        );
    }
}
