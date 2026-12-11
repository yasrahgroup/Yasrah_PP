package com.project;

import com.project.modules.estimation.application.service.BoqService;
import com.project.modules.estimation.domain.model.BoqItemEntity;
import com.project.modules.estimation.domain.model.BoqRecordEntity;
import com.project.modules.estimation.infrastructure.repository.BoqItemRepository;
import com.project.modules.estimation.infrastructure.repository.BoqRecordRepository;
import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.glassengineering.application.service.EngineeringDesignRevisionService;
import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import com.project.modules.glassengineering.infrastructure.repository.EngineeringDesignRevisionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class LifecycleMissingModulesTest {

    @BeforeEach
    void setTenant() {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
    }

    @AfterEach
    void clearTenant() {
        TenantContext.clear();
    }

    @Test
    void boqCreationCalculatesAreaAndAmount() {
        BoqRecordRepository boqRepository = mock(BoqRecordRepository.class);
        BoqItemRepository itemRepository = mock(BoqItemRepository.class);
        when(boqRepository.saveAndFlush(any(BoqRecordEntity.class))).thenAnswer(invocation -> {
            BoqRecordEntity boq = invocation.getArgument(0);
            if (boq.getId() == null) {
                java.lang.reflect.Field id = BoqRecordEntity.class.getDeclaredField("id");
                id.setAccessible(true);
                id.set(boq, UUID.randomUUID());
            }
            return boq;
        });
        when(boqRepository.save(any(BoqRecordEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(itemRepository.findByTenantIdAndBoqIdOrderByLineNoAsc(any(), any()))
                .thenReturn(List.of());

        BoqService service = new BoqService(boqRepository, itemRepository);
        BoqService.BoqCreateRequest request = new BoqService.BoqCreateRequest(
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                null,
                null,
                null,
                "Baseline BOQ",
                List.of(new BoqService.BoqItemInput(
                        1, "GL-10", "10mm tempered glass", "TEMPERED",
                        new BigDecimal("10"), new BigDecimal("1000"), new BigDecimal("2000"),
                        new BigDecimal("2"), new BigDecimal("4"), new BigDecimal("8"),
                        new BigDecimal("150")
                ))
        );

        BoqService.BoqDetail detail = service.create(request);
        assertThat(detail.boq().getTotalAreaM2()).isEqualByComparingTo("4");
        assertThat(detail.boq().getTotalAmount()).isEqualByComparingTo("300");
        verify(itemRepository).save(any(BoqItemEntity.class));
    }

    @Test
    void outboxPublishIsIdempotentByEventId() {
        IntegrationOutboxEventRepository repository = mock(IntegrationOutboxEventRepository.class);
        UUID eventId = UUID.randomUUID();
        IntegrationOutboxEventEntity existing = new IntegrationOutboxEventEntity();
        existing.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        existing.setEventId(eventId);
        existing.setEventType("PROJECT.CREATED");
        existing.setAggregateType("PROJECT");
        existing.setAggregateId(UUID.randomUUID());
        existing.setPayload("{\"project\":\"existing\"}");
        existing.setStatus("PENDING");

        when(repository.findByTenantIdAndEventId(TenantContext.DEFAULT_TENANT_ID, eventId))
                .thenReturn(Optional.of(existing));

        IntegrationOutboxService service = new IntegrationOutboxService(repository);
        IntegrationOutboxEventEntity result = service.publish(new IntegrationOutboxService.OutboxPublishRequest(
                eventId, "PROJECT.CREATED", "PROJECT", UUID.randomUUID(),
                "corr-1", "{\"project\":\"duplicate\"}"
        ));

        assertThat(result).isSameAs(existing);
        assertThat(result.getPayload()).isEqualTo("{\"project\":\"existing\"}");
        verify(repository, never()).save(any());
    }

    @Test
    void warrantyRejectsEndDateBeforeStartDate() {
        com.project.modules.projects.infrastructure.repository.ProjectRepository projectRepository =
                mock(com.project.modules.projects.infrastructure.repository.ProjectRepository.class);
        com.project.modules.projects.infrastructure.repository.ProjectWarrantyRepository warrantyRepository =
                mock(com.project.modules.projects.infrastructure.repository.ProjectWarrantyRepository.class);
        com.project.modules.projects.infrastructure.repository.AfterSalesServiceTicketRepository ticketRepository =
                mock(com.project.modules.projects.infrastructure.repository.AfterSalesServiceTicketRepository.class);
        com.project.modules.projects.infrastructure.repository.ProjectLifecycleReferenceRepository lifecycleRepository =
                mock(com.project.modules.projects.infrastructure.repository.ProjectLifecycleReferenceRepository.class);

        com.project.modules.projects.application.service.AfterSalesAndProject360Service service =
                new com.project.modules.projects.application.service.AfterSalesAndProject360Service(
                        projectRepository, warrantyRepository, ticketRepository, lifecycleRepository
                );

        assertThatThrownBy(() -> service.createWarranty(
                new com.project.modules.projects.application.service.AfterSalesAndProject360Service.WarrantyCreateRequest(
                        UUID.randomUUID(), UUID.randomUUID(), "STANDARD",
                        java.time.LocalDate.of(2026, 12, 10),
                        java.time.LocalDate.of(2026, 12, 1),
                        "Invalid date range"
                )
        ))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("end date");
    }

    @Test
    void approvingDesignRevisionSupersedesPriorApprovedRevisionWithoutDeletingIt() {
        EngineeringDesignRevisionRepository repository = mock(EngineeringDesignRevisionRepository.class);
        UUID designId = UUID.randomUUID();
        EngineeringDesignRevisionEntity previous = new EngineeringDesignRevisionEntity();
        previous.setDesignId(designId);
        previous.setRevisionNo(1);
        previous.setStatus("APPROVED");
        EngineeringDesignRevisionEntity submitted = new EngineeringDesignRevisionEntity();
        UUID revisionId = UUID.randomUUID();
        submitted.setId(revisionId);
        submitted.setDesignId(designId);
        submitted.setRevisionNo(2);
        submitted.setStatus("SUBMITTED");
        when(repository.findByIdAndTenantId(revisionId, TenantContext.DEFAULT_TENANT_ID))
                .thenReturn(Optional.of(submitted));
        when(repository.findByTenantIdAndDesignIdOrderByRevisionNoDesc(
                TenantContext.DEFAULT_TENANT_ID, designId
        )).thenReturn(List.of(submitted, previous));
        when(repository.save(any(EngineeringDesignRevisionEntity.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        EngineeringDesignRevisionService service = new EngineeringDesignRevisionService(repository);
        EngineeringDesignRevisionEntity approved = service.approve(
                revisionId,
                new EngineeringDesignRevisionService.RevisionApprovalRequest("engineer")
        );

        assertThat(previous.getStatus()).isEqualTo("SUPERSEDED");
        assertThat(approved.getStatus()).isEqualTo("APPROVED");
        assertThat(approved.getApprovedBy()).isEqualTo("engineer");
        verify(repository, times(2)).save(any(EngineeringDesignRevisionEntity.class));
    }
}
