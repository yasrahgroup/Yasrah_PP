package com.project.modules.qualitymanagement.application.service;

import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.inventory.infrastructure.repository.PackingBatchRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.OperationRunEntity;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.infrastructure.repository.OperationRunRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.production.api.JobCardLookupHelper;
import com.project.modules.qualitymanagement.api.QcReleasePort;
import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import com.project.modules.qualitymanagement.domain.model.ReworkDecision;
import com.project.modules.qualitymanagement.domain.model.ReworkDisposition;
import com.project.modules.qualitymanagement.domain.model.ReworkItemEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.NcrRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.ReworkItemRepository;

import com.project.modules.qualitymanagement.application.dto.QcDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.reporting.api.SyncChangePublisher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class QcService implements QcReleasePort {

    private final RoutingStepRepository routingStepRepository;
    private final OperationRunRepository operationRunRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final ReworkItemRepository reworkItemRepository;
    private final PackingBatchRepository packingBatchRepository;
    private final JobCardLookupHelper jobCardLookupHelper;
    private final SyncChangePublisher syncChangePublisher;
    private final NotificationService notificationService;
    private final NcrRepository ncrRepository;

    public QcService(
            RoutingStepRepository routingStepRepository,
            OperationRunRepository operationRunRepository,
            QcInspectionRepository qcInspectionRepository,
            ReworkItemRepository reworkItemRepository,
            PackingBatchRepository packingBatchRepository,
            JobCardLookupHelper jobCardLookupHelper,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService
    ) {
        this(routingStepRepository, operationRunRepository, qcInspectionRepository,
                reworkItemRepository, packingBatchRepository, jobCardLookupHelper,
                syncChangePublisher, notificationService, (NcrRepository) null);
    }

    @Autowired
    public QcService(
            RoutingStepRepository routingStepRepository,
            OperationRunRepository operationRunRepository,
            QcInspectionRepository qcInspectionRepository,
            ReworkItemRepository reworkItemRepository,
            PackingBatchRepository packingBatchRepository,
            JobCardLookupHelper jobCardLookupHelper,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService,
            ObjectProvider<NcrRepository> ncrRepositoryProvider
    ) {
        this(routingStepRepository, operationRunRepository, qcInspectionRepository,
                reworkItemRepository, packingBatchRepository, jobCardLookupHelper,
                syncChangePublisher, notificationService,
                ncrRepositoryProvider != null ? ncrRepositoryProvider.getIfAvailable() : null);
    }

    public QcService(
            RoutingStepRepository routingStepRepository,
            OperationRunRepository operationRunRepository,
            QcInspectionRepository qcInspectionRepository,
            ReworkItemRepository reworkItemRepository,
            PackingBatchRepository packingBatchRepository,
            JobCardLookupHelper jobCardLookupHelper,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService,
            NcrRepository ncrRepository
    ) {
        this.routingStepRepository = routingStepRepository;
        this.operationRunRepository = operationRunRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.reworkItemRepository = reworkItemRepository;
        this.packingBatchRepository = packingBatchRepository;
        this.jobCardLookupHelper = jobCardLookupHelper;
        this.syncChangePublisher = syncChangePublisher;
        this.notificationService = notificationService;
        this.ncrRepository = ncrRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public void assertJobCardQualityApproved(UUID jobCardId, UUID tenantId) {
        if (jobCardId == null) {
            return;
        }
        if (ncrRepository != null) {
            boolean hasOpenNcr = ncrRepository
                    .findByTenantIdAndJobCardIdOrderByCreatedAtDesc(tenantId, jobCardId)
                    .stream()
                    .anyMatch(n -> "OPEN".equalsIgnoreCase(n.getStatus())
                            || "IN_PROGRESS".equalsIgnoreCase(n.getStatus())
                            || "PENDING".equalsIgnoreCase(n.getStatus()));
            if (hasOpenNcr) {
                throw new BusinessRuleException("QC_OPEN_NCR_BLOCK",
                        "Dispatch blocked: open NCR exists for job card " + jobCardId);
            }
        }
        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCardId);
        int totalApproved = 0;
        for (RoutingStepEntity step : steps) {
            List<QcInspectionEntity> inspections = qcInspectionRepository
                    .findByRoutingStepIdOrderByInspectedAtAsc(step.getId());
            for (QcInspectionEntity ins : inspections) {
                if (ins.getApprovedQty() != null && ins.getApprovedQty() > 0) {
                    totalApproved += ins.getApprovedQty();
                }
            }
        }
        if (totalApproved <= 0) {
            throw new BusinessRuleException("QC_APPROVAL_REQUIRED",
                    "Dispatch blocked: quality inspection approval is required for job card " + jobCardId);
        }
    }

    @Transactional
    public QcInspectionResponse createInspection(QcInspectionCreate req, UUID inspectorId) {
        JobCardEntity jobCard = jobCardLookupHelper.resolveRequired(req.jobCardId());
        UUID resolvedJobCardId = jobCard.getId();

        RoutingStepEntity qcStep = routingStepRepository.findByJobCardIdAndStage(resolvedJobCardId, StageEnum.QC)
                .orElseThrow(() -> new BusinessRuleException("QC routing step not found"));

        if (req.approvedQty() + req.holdQty() != req.checkedQty()) {
            throw new BusinessRuleException("Approved + Hold must equal Checked quantity");
        }

        RoutingStepEntity assemblyStep = routingStepRepository.findByJobCardIdAndStage(resolvedJobCardId, StageEnum.ASSEMBLY)
                .orElse(null);
        int assembledQty = 0;
        if (assemblyStep != null) {
            assembledQty = operationRunRepository.findFirstByRoutingStepIdOrderByIdDesc(assemblyStep.getId())
                    .map(OperationRunEntity::getCompletedQty)
                    .orElse(0);
        }

        List<QcInspectionEntity> prevInspections = qcInspectionRepository.findByRoutingStepIdOrderByInspectedAtAsc(qcStep.getId());
        int prevChecked = prevInspections.stream().mapToInt(QcInspectionEntity::getCheckedQty).sum();
        int available = assembledQty - prevChecked;
        if (req.checkedQty() > available) {
            throw new BusinessRuleException("Cannot inspect more than available assembled quantity. Available: " + available);
        }

        QcInspectionEntity inspection = new QcInspectionEntity();
        inspection.setRoutingStepId(qcStep.getId());
        inspection.setInspectorId(inspectorId);
        inspection.setCheckedQty(req.checkedQty());
        inspection.setApprovedQty(req.approvedQty());
        inspection.setHoldQty(req.holdQty());
        inspection.setComments(req.comments());
        inspection.setInspectedAt(Instant.now());
        QcInspectionEntity saved = qcInspectionRepository.saveAndFlush(inspection);
        syncChangePublisher.publishUpsert("qc_inspection", saved.getId().toString(), saved.getVersion());

        if (req.holds() != null) {
            for (HoldItemCreate hold : req.holds()) {
                if (reworkItemRepository.findByReferenceNo(hold.referenceNo()).isPresent()) {
                    throw new BusinessRuleException("Rework reference number already exists: " + hold.referenceNo());
                }
                ReworkItemEntity rw = new ReworkItemEntity();
                rw.setQcInspectionId(saved.getId());
                rw.setReferenceNo(hold.referenceNo());
                rw.setQuantity(hold.quantity());
                rw.setReason(hold.reason());
                rw.setDisposition(ReworkDisposition.REWORK_REQUIRED);
                ReworkItemEntity savedRw = reworkItemRepository.saveAndFlush(rw);
                syncChangePublisher.publishUpsert("rework_item", savedRw.getId().toString(), savedRw.getVersion());
            }
        }

        if (req.holdQty() > 0) {
            notificationService.notifyRoles(
                    List.of(UserRole.MANAGER, UserRole.QC),
                    "QC Hold Recorded",
                    jobCard.getJobCardNo() + ": " + req.holdQty() + " units placed on QC hold",
                    "QC_HOLD",
                    "job_card",
                    jobCard.getId().toString(),
                    "/workflows/" + jobCard.getId()
            );
        } else if (req.approvedQty() > 0) {
            notificationService.notifyRoles(
                    List.of(UserRole.PACKING),
                    "Units Released for Packing",
                    jobCard.getJobCardNo() + ": " + req.approvedQty() + " units QC approved",
                    "PACKING",
                    "job_card",
                    jobCard.getId().toString(),
                    "/workflows/" + jobCard.getId()
            );
        }

        return toInspectionResponse(saved, getPackableBalance(resolvedJobCardId));
    }

    @Transactional(readOnly = true)
    public List<QcInspectionResponse> getInspections(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardLookupHelper.resolveOptionalId(jobCardIdOrOrderId);
        if (resolvedId == null) return List.of();
        RoutingStepEntity qcStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.QC)
                .orElse(null);
        if (qcStep == null) return List.of();
        int balance = getPackableBalance(resolvedId);
        return qcInspectionRepository.findByRoutingStepIdOrderByInspectedAtAsc(qcStep.getId()).stream()
                .map(i -> toInspectionResponse(i, balance))
                .toList();
    }

    @Transactional(readOnly = true)
    public int getPackableBalance(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardLookupHelper.resolveOptionalId(jobCardIdOrOrderId);
        if (resolvedId == null) return 0;
        RoutingStepEntity qcStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.QC)
                .orElse(null);
        if (qcStep == null) return 0;

        int totalApproved = calculateTotalReleasedQty(qcStep.getId());

        RoutingStepEntity packingStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.PACKING)
                .orElse(null);
        if (packingStep != null) {
            int totalPacked = packingBatchRepository.sumPackedQtyByRoutingStepId(packingStep.getId());
            totalApproved -= totalPacked;
        }
        return Math.max(0, totalApproved);
    }

    /**
     * Sums directly QC-approved quantities plus rework items subsequently released for a QC step.
     */
    @Transactional(readOnly = true)
    public int calculateTotalReleasedQty(UUID qcRoutingStepId) {
        List<QcInspectionEntity> inspections = qcInspectionRepository
                .findByRoutingStepIdOrderByInspectedAtAsc(qcRoutingStepId);
        if (inspections.isEmpty()) {
            return 0;
        }
        int totalApproved = inspections.stream().mapToInt(QcInspectionEntity::getApprovedQty).sum();
        List<UUID> inspectionIds = inspections.stream().map(QcInspectionEntity::getId).toList();
        int reworkReleased = reworkItemRepository
                .findByQcInspectionIdInAndDecision(inspectionIds, ReworkDecision.RELEASED)
                .stream()
                .mapToInt(ReworkItemEntity::getQuantity)
                .sum();
        return totalApproved + reworkReleased;
    }

    @Transactional
    public ReworkItemResponse resolveRework(UUID reworkId, ReworkResolution req, UUID reinspectorId) {
        ReworkItemEntity rework = reworkItemRepository.findById(reworkId)
                .orElseThrow(() -> new BusinessRuleException("Rework item not found"));

        if (req.expectedVersion() != null && !Objects.equals(rework.getVersion(), req.expectedVersion())) {
            throw new ConflictException("Rework item was modified concurrently", Map.of(
                    "entity_type", "rework_item",
                    "entity_id", rework.getId().toString(),
                    "expected_version", req.expectedVersion(),
                    "current_version", rework.getVersion()
            ));
        }

        if (rework.getDisposition() != ReworkDisposition.REWORK_REQUIRED) {
            throw new BusinessRuleException("Rework item already resolved");
        }

        ReworkDecision decision = ReworkDecision.valueOf(req.decision());
        rework.setCorrectiveAction(req.correctiveAction());
        rework.setDecision(decision);
        rework.setComments(req.comments());
        rework.setReinspectedBy(reinspectorId);
        if (decision == ReworkDecision.RELEASED) {
            rework.setDisposition(ReworkDisposition.RELEASED);
            rework.setReleasedAt(Instant.now());
        } else {
            rework.setDisposition(ReworkDisposition.SCRAPPED);
            rework.setReleasedAt(null);
        }

        ReworkItemEntity saved = reworkItemRepository.saveAndFlush(rework);
        syncChangePublisher.publishUpsert("rework_item", saved.getId().toString(), saved.getVersion());

        notificationService.notifyRoles(
                List.of(UserRole.PACKING, UserRole.MANAGER),
                "Rework " + decision.name(),
                "Rework " + saved.getReferenceNo() + " resolved as " + decision.name(),
                "REWORK",
                "rework_item",
                saved.getId().toString(),
                "/workflows"
        );

        return toReworkResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<ReworkItemResponse> getAllReworkItems(String disposition) {
        List<ReworkItemEntity> items = reworkItemRepository.findAll();
        if (disposition != null && !disposition.isBlank()) {
            ReworkDisposition target = ReworkDisposition.valueOf(disposition.trim().toUpperCase());
            items = items.stream().filter(r -> r.getDisposition() == target).toList();
        }
        return items.stream().map(this::toReworkResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<QcInspectionResponse> listAllInspections() {
        return qcInspectionRepository.findAllByOrderByInspectedAtDesc().stream()
                .map(e -> toInspectionResponse(e, 0))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ReworkItemResponse> getReworkItems(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardLookupHelper.resolveOptionalId(jobCardIdOrOrderId);
        if (resolvedId == null) return List.of();
        RoutingStepEntity qcStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.QC)
                .orElse(null);
        if (qcStep == null) return List.of();
        List<UUID> inspectionIds = qcInspectionRepository.findByRoutingStepIdOrderByInspectedAtAsc(qcStep.getId())
                .stream()
                .map(QcInspectionEntity::getId)
                .toList();
        if (inspectionIds.isEmpty()) return List.of();
        return reworkItemRepository.findByQcInspectionIdIn(inspectionIds).stream()
                .map(this::toReworkResponse)
                .toList();
    }

    private QcInspectionResponse toInspectionResponse(QcInspectionEntity e, int balance) {
        return new QcInspectionResponse(
                e.getId(),
                e.getRoutingStepId(),
                e.getInspectorId(),
                e.getCheckedQty(),
                e.getApprovedQty(),
                e.getHoldQty(),
                e.getComments(),
                e.getInspectedAt(),
                balance
        );
    }

    private ReworkItemResponse toReworkResponse(ReworkItemEntity e) {
        return new ReworkItemResponse(
                e.getId(),
                e.getQcInspectionId(),
                e.getReferenceNo(),
                e.getQuantity(),
                e.getReason(),
                e.getDisposition().name(),
                e.getCorrectiveAction(),
                e.getReinspectedBy(),
                e.getDecision() != null ? e.getDecision().name() : null,
                e.getComments(),
                e.getReleasedAt(),
                e.getVersion()
        );
    }
}
