package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.inventory.application.service.PackingService;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.production.application.service.ScanService;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.qualitymanagement.application.service.QcService;
import com.project.modules.reporting.application.dto.SyncDtos.SyncOperationResult;
import com.project.modules.reporting.application.dto.SyncDtos.SyncPushOperation;
import com.project.modules.reporting.application.dto.SyncDtos.SyncPushRequest;
import com.project.modules.reporting.application.dto.SyncDtos.SyncResolveRequest;
import com.project.modules.reporting.application.service.SyncService;
import com.project.modules.reporting.domain.model.SyncOperationEntity;
import com.project.modules.reporting.infrastructure.repository.NotificationRepository;
import com.project.modules.reporting.infrastructure.repository.SyncChangeRepository;
import com.project.modules.reporting.infrastructure.repository.SyncOperationRepository;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MobileOfflineSyncPhase11Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    private SyncService buildSyncService(
            SyncOperationRepository opRepo,
            SyncChangeRepository changeRepo
    ) {
        PlatformTransactionManager txMgr = mock(PlatformTransactionManager.class);
        when(txMgr.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        return new SyncService(
                opRepo,
                changeRepo,
                mock(NotificationRepository.class),
                mock(ProductionOrderRepository.class),
                mock(JobCardRepository.class),
                mock(RoutingStepRepository.class),
                mock(CustomerRepository.class),
                mock(ProjectRepository.class),
                mock(ProductRepository.class),
                mock(WorkCenterRepository.class),
                mock(OrderService.class),
                mock(JobCardService.class),
                mock(ScanService.class),
                mock(QcService.class),
                mock(PackingService.class),
                new ObjectMapper(),
                txMgr,
                mock(FeatureAccessService.class)
        );
    }

    private UserPrincipal buildPrincipal(UUID tenantId, UUID userId) {
        UserEntity user = new UserEntity();
        user.setId(userId);
        user.setTenantId(tenantId);
        user.setUsername("mobile_op");
        user.setRole(UserRole.PRODUCTION_OPERATOR);
        user.setActive(true);
        return new UserPrincipal(user, Set.of("PRODUCTION.QR_SCANNING"));
    }

    @Test
    void pushDeduplicatesAlreadyAcceptedOperationAndResolveKeepServerWorks() {
        UUID tenantId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UserPrincipal principal = buildPrincipal(tenantId, userId);

        SyncOperationRepository opRepo = mock(SyncOperationRepository.class);
        SyncChangeRepository changeRepo = mock(SyncChangeRepository.class);
        when(changeRepo.findTopByOrderByIdDesc()).thenReturn(Optional.empty());

        SyncOperationEntity existingOp = new SyncOperationEntity();
        existingOp.setOperationId("op-123");
        existingOp.setUserId(userId);
        existingOp.setEntityType("JOB_CARD");
        existingOp.setEntityId(UUID.randomUUID().toString());
        existingOp.setStatus("accepted");
        existingOp.setResult(Map.of("ok", true));

        when(opRepo.findByUserIdAndOperationId(userId, "op-123")).thenReturn(Optional.of(existingOp));
        when(opRepo.save(any(SyncOperationEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        SyncService syncService = buildSyncService(opRepo, changeRepo);

        var pushResp = syncService.push(new SyncPushRequest(
                "mobile-device-1",
                List.of(new SyncPushOperation("op-123", "UPDATE", "JOB_CARD",
                        existingOp.getEntityId(), 1, Map.of("status", "COMPLETED")))
        ), principal);

        assertEquals(1, pushResp.results().size());
        assertEquals("already_processed", pushResp.results().get(0).status());

        SyncOperationEntity conflictOp = new SyncOperationEntity();
        conflictOp.setOperationId("op-conflict");
        conflictOp.setUserId(userId);
        conflictOp.setEntityType("JOB_CARD");
        conflictOp.setEntityId(UUID.randomUUID().toString());
        conflictOp.setStatus("conflict");
        when(opRepo.findByUserIdAndOperationId(userId, "op-conflict")).thenReturn(Optional.of(conflictOp));

        SyncOperationResult resolved = syncService.resolve(
                new SyncResolveRequest("op-conflict", "KEEP_SERVER", null), principal);
        assertEquals("accepted", resolved.status());
        assertEquals("KEEP_SERVER", conflictOp.getResult().get("resolution"));
    }
}
