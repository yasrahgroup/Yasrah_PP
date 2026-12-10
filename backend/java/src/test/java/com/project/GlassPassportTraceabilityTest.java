package com.project;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.production.api.GlassPassportRecordedEvent;
import com.project.modules.production.application.dto.PassportDtos.*;
import com.project.modules.production.application.service.GlassPassportService;
import com.project.modules.production.domain.model.GlassPassportEntity;
import com.project.modules.production.domain.model.GlassPassportEventEntity;
import com.project.modules.production.infrastructure.repository.GlassPassportEventRepository;
import com.project.modules.production.infrastructure.repository.GlassPassportRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Instant;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GlassPassportTraceabilityTest {

    @Mock private GlassPassportRepository passportRepository;
    @Mock private GlassPassportEventRepository eventRepository;
    @Mock private ApplicationEventPublisher eventPublisher;

    private final UUID tenantA = UUID.randomUUID();
    private final UUID tenantB = UUID.randomUUID();
    private GlassPassportService service;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(tenantA);
        service = new GlassPassportService(passportRepository, eventRepository, eventPublisher);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void createsLitePassportWithInitialEventAndPublishesDomainEvent() {
        UUID orderId = UUID.randomUUID();
        UUID jobCardId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UserPrincipal operator = principal(tenantA, UserRole.OPERATOR, Set.of("PASSPORT.TRACE", "PRODUCTION.EXECUTE"));

        when(passportRepository.findByTenantIdAndPassportCode(eq(tenantA), any())).thenReturn(Optional.empty());
        when(passportRepository.saveAndFlush(any(GlassPassportEntity.class))).thenAnswer(inv -> {
            GlassPassportEntity p = inv.getArgument(0);
            if (p.getId() == null) p.setId(UUID.randomUUID());
            return p;
        });
        when(eventRepository.saveAndFlush(any(GlassPassportEventEntity.class))).thenAnswer(inv -> {
            GlassPassportEventEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        GlassPassportResponse res = service.createPassport(
                new GlassPassportCreateRequest(
                        null, orderId, jobCardId, customerId, null,
                        "RAW-BATCH-01", "FURN-01", "CUTTING", 2
                ),
                operator
        );

        assertThat(res.id()).isNotNull();
        assertThat(res.qrToken()).isNotNull();
        assertThat(res.liteIndex()).isEqualTo(2);
        assertThat(res.passportCode()).endsWith("-L2");
        assertThat(res.accessLevel()).isEqualTo("FULL");
        assertThat(res.events()).hasSize(1);
        assertThat(res.events().get(0).eventType()).isEqualTo("PASSPORT_CREATED");

        ArgumentCaptor<GlassPassportRecordedEvent> captor = ArgumentCaptor.forClass(GlassPassportRecordedEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().tenantId()).isEqualTo(tenantA);
        assertThat(captor.getValue().eventType()).isEqualTo("PASSPORT_CREATED");
    }

    @Test
    void appendsCustodyEventsAndScopesQrLookupByPermission() {
        UUID passportId = UUID.randomUUID();
        UUID qrToken = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID workCenterId = UUID.randomUUID();
        UUID machineId = UUID.randomUUID();
        UUID operatorId = UUID.randomUUID();

        GlassPassportEntity entity = new GlassPassportEntity();
        entity.setId(passportId);
        entity.setTenantId(tenantA);
        entity.setPassportCode("GP-1001-L1");
        entity.setQrToken(qrToken);
        entity.setCustomerId(customerId);
        entity.setRawMaterialBatchRef("FLOAT-10MM-B9");
        entity.setFurnaceBatchRef("FURN-BATCH-42");
        entity.setCurrentStage("CUTTING");
        entity.setQcStatus("PENDING");
        entity.setLiteIndex(1);

        List<GlassPassportEventEntity> timeline = new ArrayList<>();
        GlassPassportEventEntity createdEvt = new GlassPassportEventEntity();
        createdEvt.setId(UUID.randomUUID());
        createdEvt.setTenantId(tenantA);
        createdEvt.setPassportId(passportId);
        createdEvt.setEventType("PASSPORT_CREATED");
        createdEvt.setStage("CUTTING");
        createdEvt.setOperatorUserId(operatorId);
        createdEvt.setPayloadJson("{\"lite_index\":1}");
        createdEvt.setRecordedAt(Instant.now().minusSeconds(120));
        timeline.add(createdEvt);

        when(passportRepository.findByIdAndTenantId(passportId, tenantA)).thenReturn(Optional.of(entity));
        when(passportRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        when(eventRepository.saveAndFlush(any(GlassPassportEventEntity.class))).thenAnswer(inv -> {
            GlassPassportEventEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            timeline.add(e);
            return e;
        });
        when(eventRepository.findByTenantIdAndPassportIdOrderByRecordedAtAsc(tenantA, passportId))
                .thenReturn(timeline);

        UserPrincipal qcUser = principal(tenantA, UserRole.QC_INSPECTOR, Set.of("QUALITY.INSPECT"));
        GlassPassportResponse afterQc = service.recordEvent(
                passportId,
                new GlassPassportEventCreateRequest(
                        "TEMPERING_COMPLETED", "TEMPERING", workCenterId, machineId,
                        "{\"peak_temp_c\":625}", "PASSED", "FURN-BATCH-42", null, null
                ),
                qcUser
        );
        assertThat(afterQc.currentStage()).isEqualTo("TEMPERING");
        assertThat(afterQc.qcStatus()).isEqualTo("PASSED");
        assertThat(afterQc.events()).hasSize(2);

        // QR lookup with FULL manufacturing permission
        when(passportRepository.findByQrTokenAndTenantId(qrToken, tenantA)).thenReturn(Optional.of(entity));
        GlassPassportResponse fullView = service.lookupByQrToken(qrToken, qcUser);
        assertThat(fullView.accessLevel()).isEqualTo("FULL");
        assertThat(fullView.customerId()).isEqualTo(customerId);
        assertThat(fullView.rawMaterialBatchRef()).isEqualTo("FLOAT-10MM-B9");
        assertThat(fullView.furnaceBatchRef()).isEqualTo("FURN-BATCH-42");
        assertThat(fullView.events().get(1).payloadJson()).isEqualTo("{\"peak_temp_c\":625}");

        // QR lookup with REDACTED caller (e.g., viewer or portal caller with only PASSPORT.VIEW)
        UserPrincipal limitedViewer = principal(tenantA, UserRole.VIEWER, Set.of("PASSPORT.VIEW"));
        GlassPassportResponse redactedView = service.lookupByQrToken(qrToken, limitedViewer);
        assertThat(redactedView.accessLevel()).isEqualTo("REDACTED");
        assertThat(redactedView.passportCode()).isEqualTo("GP-1001-L1");
        assertThat(redactedView.currentStage()).isEqualTo("TEMPERING");
        assertThat(redactedView.qcStatus()).isEqualTo("PASSED");
        assertThat(redactedView.customerId()).isNull();
        assertThat(redactedView.rawMaterialBatchRef()).isNull();
        assertThat(redactedView.furnaceBatchRef()).isNull();
        assertThat(redactedView.events().get(1).operatorUserId()).isNull();
        assertThat(redactedView.events().get(1).payloadJson()).isNull();
        assertThat(redactedView.events().get(1).eventType()).isEqualTo("TEMPERING_COMPLETED");
    }

    @Test
    void enforcesTenantIsolationOnLookup() {
        UUID qrToken = UUID.randomUUID();
        TenantContext.setTenantId(tenantB);
        when(passportRepository.findByQrTokenAndTenantId(qrToken, tenantB)).thenReturn(Optional.empty());

        UserPrincipal tenantBUser = principal(tenantB, UserRole.OPERATOR, Set.of("PASSPORT.VIEW"));
        assertThatThrownBy(() -> service.lookupByQrToken(qrToken, tenantBUser))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    private static UserPrincipal principal(UUID tenantId, UserRole role, Set<String> permissions) {
        UserEntity u = new UserEntity();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenantId);
        u.setUsername("user-" + role.name().toLowerCase());
        u.setFullName("Test User");
        u.setRole(role);
        u.setActive(true);
        return new UserPrincipal(u, permissions);
    }
}
