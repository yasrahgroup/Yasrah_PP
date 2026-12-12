package com.project;

import com.project.modules.inventory.application.service.DispatchService;
import com.project.modules.inventory.application.service.DispatchService.UpdateDispatchStatusRequest;
import com.project.modules.inventory.domain.model.DispatchNoteEntity;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteItemRepository;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteRepository;
import com.project.modules.inventory.infrastructure.repository.PackingBatchRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.production.api.JobCardLookupHelper;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.infrastructure.repository.OperationRunRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.qualitymanagement.application.service.QcService;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.ReworkItemRepository;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class QualityDispatchGatePhase8Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void dispatchBlockedWithoutQcApprovalOrWithOpenNcrAndAllowedAfterQcPass() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID jobCardId = UUID.randomUUID();
        UUID stepId = UUID.randomUUID();
        UUID noteId = UUID.randomUUID();

        RoutingStepRepository stepRepo = mock(RoutingStepRepository.class);
        QcInspectionRepository insRepo = mock(QcInspectionRepository.class);
        NcrRepository ncrRepo = mock(NcrRepository.class);

        QcService qcService = new QcService(
                stepRepo,
                mock(OperationRunRepository.class),
                insRepo,
                mock(ReworkItemRepository.class),
                mock(PackingBatchRepository.class),
                mock(JobCardLookupHelper.class),
                mock(SyncChangePublisher.class),
                mock(NotificationService.class),
                ncrRepo
        );

        DispatchNoteRepository noteRepo = mock(DispatchNoteRepository.class);
        DispatchNoteItemRepository itemRepo = mock(DispatchNoteItemRepository.class);
        DispatchNoteEntity note = new DispatchNoteEntity();
        note.setId(noteId);
        note.setTenantId(tenantId);
        note.setDispatchNo("DN-2026-001");
        note.setJobCardId(jobCardId);
        note.setStatus("DRAFT");

        when(noteRepo.findByIdAndTenantId(noteId, tenantId)).thenReturn(Optional.of(note));
        when(noteRepo.saveAndFlush(any(DispatchNoteEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.findByDispatchNoteIdOrderByCreatedAtAsc(noteId)).thenReturn(List.of());

        DispatchService dispatchService = new DispatchService(noteRepo, itemRepo, qcService);

        // 1. No QC inspection -> blocked
        RoutingStepEntity step = new RoutingStepEntity();
        step.setId(stepId);
        when(stepRepo.findByJobCardIdOrderBySequenceAsc(jobCardId)).thenReturn(List.of(step));
        when(insRepo.findByRoutingStepIdOrderByInspectedAtAsc(stepId)).thenReturn(List.of());
        when(ncrRepo.findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId)).thenReturn(List.of());

        BusinessRuleException noQcEx = assertThrows(BusinessRuleException.class,
                () -> dispatchService.updateStatus(noteId,
                        new UpdateDispatchStatusRequest("DISPATCHED", null, null, null, null, null)));
        assertEquals("QC_APPROVAL_REQUIRED", noQcEx.getCode());

        // 2. Open NCR -> blocked even with passing QC inspection
        QcInspectionEntity passed = new QcInspectionEntity();
        passed.setApprovedQty(5);
        when(insRepo.findByRoutingStepIdOrderByInspectedAtAsc(stepId)).thenReturn(List.of(passed));

        NcrEntity openNcr = new NcrEntity();
        openNcr.setStatus("OPEN");
        when(ncrRepo.findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId))
                .thenReturn(List.of(openNcr));

        BusinessRuleException ncrEx = assertThrows(BusinessRuleException.class,
                () -> dispatchService.updateStatus(noteId,
                        new UpdateDispatchStatusRequest("DISPATCHED", null, null, null, null, null)));
        assertEquals("QC_OPEN_NCR_BLOCK", ncrEx.getCode());

        // 3. NCR closed + QC passed -> DISPATCHED succeeds
        openNcr.setStatus("CLOSED");
        var view = dispatchService.updateStatus(noteId,
                new UpdateDispatchStatusRequest("DISPATCHED", null, null, null, null, null));
        assertEquals("DISPATCHED", view.status());
    }
}
