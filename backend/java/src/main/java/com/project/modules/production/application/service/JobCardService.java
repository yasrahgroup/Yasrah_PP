package com.project.modules.production.application.service;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.inventory.infrastructure.repository.PackingBatchRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.OperationRunEntity;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.domain.model.RoutingStepStatus;
import com.project.modules.production.domain.model.ScanEventEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.OperationRunRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.production.infrastructure.repository.ScanEventRepository;
import com.project.modules.qualitymanagement.application.service.QcService;
import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import com.project.modules.qualitymanagement.domain.model.ReworkDisposition;
import com.project.modules.qualitymanagement.domain.model.ReworkItemEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.ReworkItemRepository;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.production.application.dto.JobCardDtos.*;
import com.project.modules.sales.application.dto.OrderDtos.ProductionOrderResponse;
import com.project.modules.production.application.dto.ScanDtos.ScanEventResponse;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.application.service.WebhookService;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.reporting.api.SyncChangePublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class JobCardService {

    private final JobCardRepository jobCardRepository;
    private final ProductionOrderRepository orderRepository;
    private final RoutingStepRepository routingStepRepository;
    private final OperationRunRepository operationRunRepository;
    private final WorkCenterRepository workCenterRepository;
    private final UserRepository userRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final ReworkItemRepository reworkItemRepository;
    private final PackingBatchRepository packingBatchRepository;
    private final ScanEventRepository scanEventRepository;
    private final OrderService orderService;
    private final QcService qcService;
    private final SyncChangePublisher syncChangePublisher;
    private final NotificationService notificationService;
    private final AppProperties properties;
    private final WebhookService webhookService;

    public JobCardService(
            JobCardRepository jobCardRepository,
            ProductionOrderRepository orderRepository,
            RoutingStepRepository routingStepRepository,
            OperationRunRepository operationRunRepository,
            WorkCenterRepository workCenterRepository,
            UserRepository userRepository,
            QcInspectionRepository qcInspectionRepository,
            ReworkItemRepository reworkItemRepository,
            PackingBatchRepository packingBatchRepository,
            ScanEventRepository scanEventRepository,
            OrderService orderService,
            QcService qcService,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService,
            AppProperties properties,
            WebhookService webhookService
    ) {
        this.jobCardRepository = jobCardRepository;
        this.orderRepository = orderRepository;
        this.routingStepRepository = routingStepRepository;
        this.operationRunRepository = operationRunRepository;
        this.workCenterRepository = workCenterRepository;
        this.userRepository = userRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.reworkItemRepository = reworkItemRepository;
        this.packingBatchRepository = packingBatchRepository;
        this.scanEventRepository = scanEventRepository;
        this.orderService = orderService;
        this.qcService = qcService;
        this.syncChangePublisher = syncChangePublisher;
        this.notificationService = notificationService;
        this.properties = properties;
        this.webhookService = webhookService;
    }

    @Transactional(readOnly = true)
    public List<JobCardResponse> listJobCards(String status) {
        List<JobCardEntity> cards;
        if (status != null && !status.isBlank()) {
            try {
                JobCardStatus jcStatus = JobCardStatus.valueOf(status.trim().toUpperCase());
                cards = jobCardRepository.findByDeletedAtIsNullAndStatusOrderByCreatedAtDesc(jcStatus);
            } catch (IllegalArgumentException e) {
                throw new BusinessRuleException("Invalid job card status: " + status);
            }
        } else {
            cards = jobCardRepository.findByDeletedAtIsNullOrderByCreatedAtDesc();
        }
        return cards.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public JobCardDetailResponse getJobCardDetail(UUID jobCardIdOrOrderId) {
        JobCardEntity jobCard = jobCardRepository.findById(jobCardIdOrOrderId)
                .or(() -> jobCardRepository.findByProductionOrderId(jobCardIdOrOrderId))
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found"));

        ProductionOrderEntity orderEntity = orderRepository.findById(jobCard.getProductionOrderId())
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found"));
        ProductionOrderResponse orderDto = orderService.enrichOrder(orderEntity);

        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
        Set<UUID> workCenterIds = steps.stream().map(RoutingStepEntity::getWorkCenterId).collect(Collectors.toSet());
        Map<UUID, WorkCenterEntity> workCentersById = workCenterIds.isEmpty() ? Map.of()
                : workCenterRepository.findAllById(workCenterIds).stream()
                        .collect(Collectors.toMap(WorkCenterEntity::getId, Function.identity()));

        List<OperationRunEntity> latestRuns = new ArrayList<>(steps.size());
        Set<UUID> operatorIds = new HashSet<>();
        for (RoutingStepEntity step : steps) {
            OperationRunEntity latestRun = operationRunRepository.findFirstByRoutingStepIdOrderByIdDesc(step.getId()).orElse(null);
            latestRuns.add(latestRun);
            if (latestRun != null) {
                operatorIds.add(latestRun.getOperatorId());
            }
        }
        Map<UUID, UserEntity> operatorsById = operatorIds.isEmpty() ? Map.of()
                : userRepository.findAllById(operatorIds).stream()
                        .collect(Collectors.toMap(UserEntity::getId, Function.identity()));

        List<RoutingStepSummary> stepDtos = new ArrayList<>(steps.size());
        for (int i = 0; i < steps.size(); i++) {
            RoutingStepEntity step = steps.get(i);
            OperationRunEntity latestRun = latestRuns.get(i);
            WorkCenterEntity wc = workCentersById.get(step.getWorkCenterId());
            UserEntity operator = latestRun != null ? operatorsById.get(latestRun.getOperatorId()) : null;

            stepDtos.add(new RoutingStepSummary(
                    step.getId(),
                    step.getSequence(),
                    step.getStage().name(),
                    step.getWorkCenterId(),
                    wc != null ? wc.getCode() : null,
                    wc != null ? wc.getName() : null,
                    step.getPlannedQty(),
                    step.getQtyUnit(),
                    step.getStatus().name(),
                    latestRun != null ? latestRun.getCompletedQty() : 0,
                    latestRun != null ? latestRun.getStartAt() : null,
                    latestRun != null ? latestRun.getEndAt() : null,
                    operator != null ? operator.getFullName() : null,
                    step.getVersion()
            ));
        }

        return new JobCardDetailResponse(
                jobCard.getId(),
                jobCard.getJobCardNo(),
                jobCard.getProductionOrderId(),
                jobCard.getQrToken(),
                jobCard.getStatus().name(),
                jobCard.getCreatedAt(),
                jobCard.getClosedAt(),
                jobCard.getQrExpiresAt(),
                jobCard.getVersion(),
                orderDto,
                orderDto.customerName(),
                orderDto.projectName(),
                orderDto.productName(),
                orderDto.productCode(),
                orderDto.litesPerUnit(),
                stepDtos
        );
    }

    @Transactional(readOnly = true)
    public QrResponse getQrForJobCard(UUID jobCardId) {
        JobCardEntity jc = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found"));
        return new QrResponse(buildQrUrl(jc), jc.getQrToken(), jc.getJobCardNo(), jc.getQrExpiresAt());
    }

    @Transactional(readOnly = true)
    public QrResponse getQrForOrder(UUID orderId) {
        JobCardEntity jc = jobCardRepository.findByProductionOrderId(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found for this order"));
        return new QrResponse(buildQrUrl(jc), jc.getQrToken(), jc.getJobCardNo(), jc.getQrExpiresAt());
    }

    @Transactional
    public QrResponse rotateQrToken(UUID jobCardId) {
        JobCardEntity jc = jobCardRepository.findById(jobCardId)
                .orElseThrow(() -> new ResourceNotFoundException("Job card not found"));
        Instant now = Instant.now();
        jc.setQrToken(UUID.randomUUID());
        jc.setQrExpiresAt(now.plus(properties.getQrTokenTtlHours(), ChronoUnit.HOURS));
        jc.setQrRotatedAt(now);
        JobCardEntity saved = jobCardRepository.saveAndFlush(jc);
        syncChangePublisher.publishUpsert("job_card", saved.getId().toString(), saved.getVersion());
        return new QrResponse(buildQrUrl(saved), saved.getQrToken(), saved.getJobCardNo(), saved.getQrExpiresAt());
    }

    @Transactional
    public JobCardCloseResponse attemptFinalClose(UUID jobCardIdOrOrderId, UUID actorUserId) {
        JobCardEntity jobCard = jobCardRepository.findById(jobCardIdOrOrderId)
                .or(() -> jobCardRepository.findByProductionOrderId(jobCardIdOrOrderId))
                .orElseThrow(() -> new BusinessRuleException("Job card not found"));
        UUID jobCardId = jobCard.getId();

        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCardId);
        List<String> incomplete = steps.stream()
                .filter(s -> s.getStatus() != RoutingStepStatus.COMPLETED)
                .map(s -> s.getStage().name())
                .toList();
        if (!incomplete.isEmpty()) {
            return new JobCardCloseResponse(false, "Not all routing steps are completed", jobCard.getJobCardNo(), incomplete);
        }

        ProductionOrderEntity order = orderRepository.findById(jobCard.getProductionOrderId())
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found"));

        RoutingStepEntity assemblyStep = findStepByStage(steps, StageEnum.ASSEMBLY);
        if (assemblyStep != null) {
            OperationRunEntity run = operationRunRepository.findFirstByRoutingStepIdOrderByIdDesc(assemblyStep.getId()).orElse(null);
            if (run != null && run.getCompletedQty() < order.getQuantity()) {
                return new JobCardCloseResponse(false,
                        "Assembly completed (" + run.getCompletedQty() + ") less than order quantity (" + order.getQuantity() + ")",
                        jobCard.getJobCardNo(), null);
            }
        }

        RoutingStepEntity qcStep = findStepByStage(steps, StageEnum.QC);
        if (qcStep != null) {
            int totalApproved = qcService.calculateTotalReleasedQty(qcStep.getId());
            if (totalApproved < order.getQuantity()) {
                return new JobCardCloseResponse(false,
                        "QC released (" + totalApproved + ") less than order quantity (" + order.getQuantity() + ")",
                        jobCard.getJobCardNo(), null);
            }
        }

        RoutingStepEntity packingStep = findStepByStage(steps, StageEnum.PACKING);
        if (packingStep != null) {
            int totalPacked = packingBatchRepository.sumPackedQtyByRoutingStepId(packingStep.getId());
            if (totalPacked < order.getQuantity()) {
                return new JobCardCloseResponse(false,
                        "Packed (" + totalPacked + ") less than order quantity (" + order.getQuantity() + ")",
                        jobCard.getJobCardNo(), null);
            }
        }

        for (RoutingStepEntity qs : steps.stream().filter(s -> s.getStage() == StageEnum.QC).toList()) {
            List<QcInspectionEntity> inspections = qcInspectionRepository.findByRoutingStepIdOrderByInspectedAtAsc(qs.getId());
            for (QcInspectionEntity insp : inspections) {
                List<ReworkItemEntity> openReworks = reworkItemRepository.findByQcInspectionIdAndDispositionIn(
                        insp.getId(), List.of(ReworkDisposition.REWORK_REQUIRED));
                if (!openReworks.isEmpty()) {
                    List<String> refs = openReworks.stream().map(ReworkItemEntity::getReferenceNo).toList();
                    return new JobCardCloseResponse(false,
                            "Unresolved rework items exist: " + refs,
                            jobCard.getJobCardNo(), null);
                }
            }
        }

        jobCard.setStatus(JobCardStatus.LOCKED);
        jobCard.setClosedAt(Instant.now());
        JobCardEntity savedCard = jobCardRepository.saveAndFlush(jobCard);

        order.setStatus(OrderStatus.COMPLETED);
        ProductionOrderEntity savedOrder = orderRepository.saveAndFlush(order);

        syncChangePublisher.publishUpsert("job_card", savedCard.getId().toString(), savedCard.getVersion());
        syncChangePublisher.publishUpsert("production_order", savedOrder.getId().toString(), savedOrder.getVersion());
        webhookService.publishSystemEvent(
                "production-order-completed-" + savedOrder.getId(),
                "production_order.completed",
                Map.of(
                        "order_id", savedOrder.getId(),
                        "order_no", savedOrder.getOrderNo(),
                        "job_card_id", savedCard.getId(),
                        "job_card_no", savedCard.getJobCardNo(),
                        "completed_at", savedOrder.getUpdatedAt().toString()
                )
        );

        notificationService.notifyRoles(
                List.of(UserRole.MANAGER, UserRole.ADMIN, UserRole.AUDITOR),
                "Job Card Closed & Locked",
                "Job Card " + savedCard.getJobCardNo() + " passed all reconciliation gates and is locked.",
                "WORKFLOW",
                "job_card",
                savedCard.getId().toString(),
                "/workflows/" + savedCard.getId()
        );

        return new JobCardCloseResponse(true, "Job card closed successfully", savedCard.getJobCardNo(), null);
    }

    @Transactional(readOnly = true)
    public List<ScanEventResponse> getAuditEvents(UUID jobCardIdOrOrderId) {
        UUID resolvedId = jobCardRepository.findById(jobCardIdOrOrderId)
                .or(() -> jobCardRepository.findByProductionOrderId(jobCardIdOrOrderId))
                .map(JobCardEntity::getId)
                .orElse(jobCardIdOrOrderId);
        List<ScanEventEntity> events = scanEventRepository.findByJobCardIdOrderByScannedAtAsc(resolvedId);
        return toScanEventResponses(events);
    }

    /**
     * Batch-converts scan events to DTOs without N+1 queries per event.
     */
    public List<ScanEventResponse> toScanEventResponses(List<ScanEventEntity> events) {
        if (events.isEmpty()) {
            return List.of();
        }
        Set<UUID> operatorIds = new HashSet<>();
        Set<UUID> wcIds = new HashSet<>();
        Set<UUID> stepIds = new HashSet<>();
        Set<UUID> jcIds = new HashSet<>();
        for (ScanEventEntity event : events) {
            if (event.getOperatorId() != null) operatorIds.add(event.getOperatorId());
            if (event.getWorkCenterId() != null) wcIds.add(event.getWorkCenterId());
            if (event.getRoutingStepId() != null) stepIds.add(event.getRoutingStepId());
            if (event.getJobCardId() != null) jcIds.add(event.getJobCardId());
        }

        Map<UUID, UserEntity> operators = operatorIds.isEmpty() ? Map.of()
                : userRepository.findAllById(operatorIds).stream().collect(Collectors.toMap(UserEntity::getId, Function.identity()));
        Map<UUID, WorkCenterEntity> wcs = wcIds.isEmpty() ? Map.of()
                : workCenterRepository.findAllById(wcIds).stream().collect(Collectors.toMap(WorkCenterEntity::getId, Function.identity()));
        Map<UUID, RoutingStepEntity> steps = stepIds.isEmpty() ? Map.of()
                : routingStepRepository.findAllById(stepIds).stream().collect(Collectors.toMap(RoutingStepEntity::getId, Function.identity()));
        Map<UUID, JobCardEntity> cards = jcIds.isEmpty() ? Map.of()
                : jobCardRepository.findAllById(jcIds).stream().collect(Collectors.toMap(JobCardEntity::getId, Function.identity()));

        return events.stream()
                .map(event -> buildScanEventResponse(
                        event,
                        event.getOperatorId() != null ? operators.get(event.getOperatorId()) : null,
                        event.getWorkCenterId() != null ? wcs.get(event.getWorkCenterId()) : null,
                        event.getRoutingStepId() != null ? steps.get(event.getRoutingStepId()) : null,
                        event.getJobCardId() != null ? cards.get(event.getJobCardId()) : null
                ))
                .toList();
    }

    public ScanEventResponse toScanEventResponse(ScanEventEntity event) {
        UserEntity operator = event.getOperatorId() != null ? userRepository.findById(event.getOperatorId()).orElse(null) : null;
        WorkCenterEntity wc = event.getWorkCenterId() != null ? workCenterRepository.findById(event.getWorkCenterId()).orElse(null) : null;
        RoutingStepEntity step = event.getRoutingStepId() != null ? routingStepRepository.findById(event.getRoutingStepId()).orElse(null) : null;
        JobCardEntity jc = event.getJobCardId() != null ? jobCardRepository.findById(event.getJobCardId()).orElse(null) : null;
        return buildScanEventResponse(event, operator, wc, step, jc);
    }

    private ScanEventResponse buildScanEventResponse(
            ScanEventEntity event,
            UserEntity operator,
            WorkCenterEntity wc,
            RoutingStepEntity step,
            JobCardEntity jc
    ) {
        return new ScanEventResponse(
                event.getId(),
                event.getEventUuid(),
                event.getJobCardId(),
                event.getRoutingStepId(),
                event.getWorkCenterId(),
                event.getOperatorId(),
                event.getAction().name(),
                event.getScannedAt(),
                event.isAccepted(),
                event.getReason(),
                operator != null ? operator.getFullName() : null,
                wc != null ? wc.getCode() : null,
                step != null ? step.getStage().name() : null,
                jc != null ? jc.getJobCardNo() : null
        );
    }

    public JobCardResponse toResponse(JobCardEntity jc) {
        return new JobCardResponse(
                jc.getId(),
                jc.getJobCardNo(),
                jc.getProductionOrderId(),
                jc.getQrToken(),
                jc.getStatus().name(),
                jc.getCreatedAt(),
                jc.getClosedAt(),
                jc.getQrExpiresAt(),
                jc.getVersion()
        );
    }

    private static RoutingStepEntity findStepByStage(List<RoutingStepEntity> steps, StageEnum stage) {
        return steps.stream().filter(s -> s.getStage() == stage).findFirst().orElse(null);
    }

    private String buildQrUrl(JobCardEntity jc) {
        return properties.getQrBaseUrl() + "/" + jc.getQrToken();
    }
}
