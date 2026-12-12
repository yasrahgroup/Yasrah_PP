package com.project;

import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.inventory.application.service.DispatchService;
import com.project.modules.inventory.application.service.DispatchService.UpdateDispatchStatusRequest;
import com.project.modules.inventory.domain.model.DispatchNoteEntity;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteItemRepository;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.qualitymanagement.api.QcReleasePort;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sales.domain.model.SalesOrderEntity;
import com.project.modules.sales.infrastructure.repository.*;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DispatchProjectPhase9Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void dispatchEnforcesTransitionsPodAndSyncsSalesOrderDeliveryStatus() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID noteId = UUID.randomUUID();
        UUID soId = UUID.randomUUID();

        SalesOrderEntity so = new SalesOrderEntity();
        so.setId(soId);
        so.setTenantId(tenantId);
        so.setSalesOrderNo("SO-900");
        so.setStatus("CONFIRMED");

        SalesOrderRepository soRepo = mock(SalesOrderRepository.class);
        when(soRepo.findByIdAndTenantId(soId, tenantId)).thenReturn(Optional.of(so));
        when(soRepo.save(any(SalesOrderEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        SalesService salesService = new SalesService(
                mock(SalesEnquiryRepository.class),
                mock(QuotationRepository.class),
                mock(QuotationItemRepository.class),
                soRepo,
                mock(SalesOrderAmendmentRepository.class),
                (ObjectProvider<EntitlementPort>) null,
                mock(ProductionOrderRepository.class),
                mock(ProductRepository.class),
                mock(AuthorizationEvaluator.class)
        );

        DispatchNoteRepository noteRepo = mock(DispatchNoteRepository.class);
        DispatchNoteItemRepository itemRepo = mock(DispatchNoteItemRepository.class);
        DispatchNoteEntity note = new DispatchNoteEntity();
        note.setId(noteId);
        note.setTenantId(tenantId);
        note.setDispatchNo("DN-900");
        note.setSalesOrderId(soId);
        note.setStatus("DRAFT");

        when(noteRepo.findByIdAndTenantId(noteId, tenantId)).thenReturn(Optional.of(note));
        when(noteRepo.saveAndFlush(any(DispatchNoteEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.findByDispatchNoteIdOrderByCreatedAtAsc(noteId)).thenReturn(List.of());

        DispatchService dispatchService = new DispatchService(
                noteRepo, itemRepo, (QcReleasePort) null, salesService
        );

        // Invalid jump DRAFT -> DELIVERED
        assertThrows(ConflictException.class, () -> dispatchService.updateStatus(
                noteId, new UpdateDispatchStatusRequest("DELIVERED", null, null, null, "Site Manager", null)));

        // Valid DRAFT -> DISPATCHED syncs SalesOrder -> DISPATCHED
        dispatchService.updateStatus(noteId, new UpdateDispatchStatusRequest("DISPATCHED", "DXB-123", "Ali", null, null, null));
        assertEquals("DISPATCHED", so.getStatus());

        // DISPATCHED -> DELIVERED without POD fails
        BusinessRuleException podEx = assertThrows(BusinessRuleException.class, () -> dispatchService.updateStatus(
                noteId, new UpdateDispatchStatusRequest("DELIVERED", null, null, null, " ", null)));
        assertEquals("POD_REQUIRED", podEx.getCode());

        // DISPATCHED -> DELIVERED with POD syncs SalesOrder -> DELIVERED
        dispatchService.updateStatus(noteId, new UpdateDispatchStatusRequest("DELIVERED", null, null, null, "Site Engineer", "Signed"));
        assertEquals("DELIVERED", so.getStatus());
    }
}
