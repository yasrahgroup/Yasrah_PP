package com.project.modules.inventory.application.service;

import com.project.modules.inventory.domain.model.PackingBatchEntity;
import com.project.modules.inventory.infrastructure.repository.PackingBatchRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.domain.model.RoutingStepStatus;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.production.api.JobCardLookupHelper;
import com.project.modules.qualitymanagement.application.service.QcService;

import com.project.modules.inventory.application.dto.PackingDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.reporting.api.SyncChangePublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class PackingService {

    private final JobCardRepository jobCardRepository;
    private final RoutingStepRepository routingStepRepository;
    private final WorkCenterRepository workCenterRepository;
    private final PackingBatchRepository packingBatchRepository;
    private final JobCardLookupHelper jobCardLookupHelper;
    private final QcService qcService;
    private final SyncChangePublisher syncChangePublisher;

    public PackingService(
            JobCardRepository jobCardRepository,
            RoutingStepRepository routingStepRepository,
            WorkCenterRepository workCenterRepository,
            PackingBatchRepository packingBatchRepository,
            JobCardLookupHelper jobCardLookupHelper,
            QcService qcService,
            SyncChangePublisher syncChangePublisher
    ) {
        this.jobCardRepository = jobCardRepository;
        this.routingStepRepository = routingStepRepository;
        this.workCenterRepository = workCenterRepository;
        this.packingBatchRepository = packingBatchRepository;
        this.jobCardLookupHelper = jobCardLookupHelper;
        this.qcService = qcService;
        this.syncChangePublisher = syncChangePublisher;
    }

    @Transactional
    public PackingBatchResponse createBatch(PackingBatchCreate req, UUID operatorId) {
        JobCardEntity jobCard = jobCardLookupHelper.resolveRequired(req.jobCardId());
        UUID resolvedJobCardId = jobCard.getId();

        RoutingStepEntity packingStep = routingStepRepository.findByJobCardIdAndStage(resolvedJobCardId, StageEnum.PACKING)
                .orElseThrow(() -> new BusinessRuleException("Packing routing step not found"));

        WorkCenterEntity wc = workCenterRepository.findByCode(req.stationCode()).orElse(null);
        if (wc == null || !wc.getId().equals(packingStep.getWorkCenterId())) {
            throw new BusinessRuleException("Invalid station for packing");
        }

        int balance = qcService.getPackableBalance(resolvedJobCardId);
        if (req.packedQty() > balance) {
            throw new BusinessRuleException("Cannot pack " + req.packedQty() + ". Available packable balance: " + balance);
        }

        PackingBatchEntity batch = new PackingBatchEntity();
        batch.setRoutingStepId(packingStep.getId());
        batch.setOperatorId(operatorId);
        batch.setRackNo(req.rackNo());
        batch.setPackedQty(req.packedQty());
        batch.setComments(req.comments());
        batch.setPackedAt(Instant.now());
        PackingBatchEntity saved = packingBatchRepository.saveAndFlush(batch);
        syncChangePublisher.publishUpsert("packing_batch", saved.getId().toString(), saved.getVersion());

        int totalPacked = packingBatchRepository.sumPackedQtyByRoutingStepId(packingStep.getId());
        if (BigDecimal.valueOf(totalPacked).compareTo(packingStep.getPlannedQty()) >= 0) {
            packingStep.setStatus(RoutingStepStatus.COMPLETED);
            RoutingStepEntity savedStep = routingStepRepository.saveAndFlush(packingStep);
            syncChangePublisher.publishUpsert("routing_step", savedStep.getId().toString(), savedStep.getVersion());

            List<RoutingStepEntity> allSteps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
            if (allSteps.stream().allMatch(s -> s.getStatus() == RoutingStepStatus.COMPLETED)) {
                jobCard.setStatus(JobCardStatus.COMPLETED);
                jobCard.setClosedAt(Instant.now());
                JobCardEntity savedCard = jobCardRepository.saveAndFlush(jobCard);
                syncChangePublisher.publishUpsert("job_card", savedCard.getId().toString(), savedCard.getVersion());
            }
        }

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<PackingBatchResponse> getBatches(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardLookupHelper.resolveOptionalId(jobCardIdOrOrderId);
        if (resolvedId == null) return List.of();
        RoutingStepEntity packingStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.PACKING)
                .orElse(null);
        if (packingStep == null) return List.of();
        return packingBatchRepository.findByRoutingStepIdOrderByPackedAtAsc(packingStep.getId()).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PackingBalanceResponse getPackingBalance(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardLookupHelper.resolveOptionalId(jobCardIdOrOrderId);
        if (resolvedId == null) return new PackingBalanceResponse(0, 0, 0);
        int balance = qcService.getPackableBalance(resolvedId);
        RoutingStepEntity packingStep = routingStepRepository.findByJobCardIdAndStage(resolvedId, StageEnum.PACKING)
                .orElse(null);
        int totalPacked = packingStep != null ? packingBatchRepository.sumPackedQtyByRoutingStepId(packingStep.getId()) : 0;
        int qcApproved = balance + totalPacked;
        return new PackingBalanceResponse(qcApproved, totalPacked, balance);
    }

    private PackingBatchResponse toResponse(PackingBatchEntity e) {
        return new PackingBatchResponse(
                e.getId(),
                e.getRoutingStepId(),
                e.getOperatorId(),
                e.getRackNo(),
                e.getPackedQty(),
                e.getComments(),
                e.getPackedAt()
        );
    }
}
