package com.project;

import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.application.service.OutboxDispatcherScheduler;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class IntegrationsAiPlatformPhase12Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void outboxDispatcherSkipsSuspendedAndDeactivatedTenantsAndClearsContext() {
        UUID activeId = UUID.randomUUID();
        UUID suspendedId = UUID.randomUUID();
        UUID deactivatedId = UUID.randomUUID();

        TenantEntity active = new TenantEntity();
        active.setId(activeId);
        active.setStatus("ACTIVE");

        TenantEntity suspended = new TenantEntity();
        suspended.setId(suspendedId);
        suspended.setStatus("SUSPENDED");

        TenantEntity deactivated = new TenantEntity();
        deactivated.setId(deactivatedId);
        deactivated.setStatus("DEACTIVATED");

        TenantRepository tenantRepo = mock(TenantRepository.class);
        when(tenantRepo.findAll()).thenReturn(List.of(active, suspended, deactivated));

        IntegrationOutboxService outboxService = mock(IntegrationOutboxService.class);
        when(outboxService.dispatchDueForCurrentTenant()).thenAnswer(inv -> {
            assertEquals(activeId, TenantContext.getTenantId());
            return 1;
        });

        OutboxDispatcherScheduler scheduler = new OutboxDispatcherScheduler(outboxService, tenantRepo);
        scheduler.dispatchDueOutboxEvents();

        verify(outboxService, times(1)).dispatchDueForCurrentTenant();
        assertNull(TenantContext.getTenantId());
    }

    @Test
    void outboxReplayDeadLetterResetsStatusAndRejectsPublishedEvents() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID eventId = UUID.randomUUID();

        IntegrationOutboxEventEntity deadLetter = new IntegrationOutboxEventEntity();
        deadLetter.setEventId(eventId);
        deadLetter.setTenantId(tenantId);
        deadLetter.setStatus("DEAD_LETTER");
        deadLetter.setAttempts(5);
        deadLetter.setLastError("HTTP 503");

        IntegrationOutboxEventRepository repo = mock(IntegrationOutboxEventRepository.class);
        when(repo.findByTenantIdAndEventId(tenantId, eventId)).thenReturn(Optional.of(deadLetter));
        when(repo.save(any(IntegrationOutboxEventEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        IntegrationOutboxService service = new IntegrationOutboxService(repo);
        IntegrationOutboxEventEntity replayed = service.replayDeadLetter(eventId, "platform_admin");

        assertEquals("PENDING", replayed.getStatus());
        assertEquals(0, replayed.getAttempts());
        assertNull(replayed.getLastError());
        assertEquals("platform_admin", replayed.getReplayedBy());
        assertNotNull(replayed.getReplayedAt());

        deadLetter.setStatus("PUBLISHED");
        assertThrows(IllegalStateException.class, () -> service.replayDeadLetter(eventId, "platform_admin"));
    }
}
