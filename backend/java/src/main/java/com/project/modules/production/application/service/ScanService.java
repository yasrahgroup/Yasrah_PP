package com.project.modules.production.application.service;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.OperationRunEntity;
import com.project.modules.production.domain.model.OperationRunStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.domain.model.RoutingStepStatus;
import com.project.modules.production.domain.model.ScanAction;
import com.project.modules.production.domain.model.ScanEventEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.OperationRunRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.production.infrastructure.repository.ScanEventRepository;
import com.project.modules.production.internal.ScanAuditHelper;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.production.application.dto.ScanDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.reporting.api.SyncChangePublisher;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class ScanService {

    private final UserRepository userRepository;
    private final JobCardRepository jobCardRepository;
    private final WorkCenterRepository workCenterRepository;
    private final RoutingStepRepository routingStepRepository;
    private final OperationRunRepository operationRunRepository;
    private final ProductionOrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final ScanEventRepository scanEventRepository;
    private final ScanAuditHelper scanAuditHelper;
    private final JobCardService jobCardService;
    private final SyncChangePublisher syncChangePublisher;
    private final NotificationService notificationService;

    public ScanService(
            UserRepository userRepository,
            JobCardRepository jobCardRepository,
            WorkCenterRepository workCenterRepository,
            RoutingStepRepository routingStepRepository,
            OperationRunRepository operationRunRepository,
            ProductionOrderRepository orderRepository,
            CustomerRepository customerRepository,
            ProductRepository productRepository,
            ScanEventRepository scanEventRepository,
            ScanAuditHelper scanAuditHelper,
            JobCardService jobCardService,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService
    ) {
        this.userRepository = userRepository;
        this.jobCardRepository = jobCardRepository;
        this.workCenterRepository = workCenterRepository;
        this.routingStepRepository = routingStepRepository;
        this.operationRunRepository = operationRunRepository;
        this.orderRepository = orderRepository;
        this.customerRepository = customerRepository;
        this.productRepository = productRepository;
        this.scanEventRepository = scanEventRepository;
        this.scanAuditHelper = scanAuditHelper;
        this.jobCardService = jobCardService;
        this.syncChangePublisher = syncChangePublisher;
        this.notificationService = notificationService;
    }

    @Transactional
    public ScanResponse processScan(ScanRequest req, UUID operatorUserId) {
        ScanAction action = ScanAction.valueOf(req.action());
        UserEntity user = userRepository.findById(operatorUserId).orElse(null);
        if (user == null || !user.isActive()) {
            scanAuditHelper.recordRejected(null, null, null, operatorUserId, action, "Inactive operator", Map.of());
            throw new BusinessRuleException("User account is inactive");
        }

        JobCardEntity jobCard = jobCardRepository.findByQrTokenForUpdate(req.qrToken()).orElse(null);
        if (jobCard == null) {
            scanAuditHelper.recordRejected(null, null, null, user.getId(), action, "Invalid QR token",
                    Map.of("qr_token", req.qrToken().toString()));
            throw new BusinessRuleException("Invalid job card QR code");
        }
        if (jobCard.getQrExpiresAt() != null && !jobCard.getQrExpiresAt().isAfter(Instant.now())) {
            scanAuditHelper.recordRejected(jobCard.getId(), null, null, user.getId(), action, "Expired QR token", Map.of());
            throw new BusinessRuleException("This job card QR code has expired");
        }
        if (jobCard.getStatus() == JobCardStatus.COMPLETED || jobCard.getStatus() == JobCardStatus.LOCKED) {
            scanAuditHelper.recordRejected(jobCard.getId(), null, null, user.getId(), action, "Job card is closed", Map.of());
            throw new BusinessRuleException("This job card is already closed");
        }

        WorkCenterEntity workCenter = workCenterRepository.findByCodeAndActiveTrue(req.stationCode()).orElse(null);
        if (workCenter == null) {
            scanAuditHelper.recordRejected(jobCard.getId(), null, null, user.getId(), action,
                    "Unknown station: " + req.stationCode(), Map.of("station", req.stationCode()));
            throw new BusinessRuleException("Unknown work station: " + req.stationCode());
        }

        RoutingStepEntity routingStep = routingStepRepository
                .findByJobCardIdAndWorkCenterIdForUpdate(jobCard.getId(), workCenter.getId())
                .orElse(null);
        if (routingStep == null) {
            scanAuditHelper.recordRejected(jobCard.getId(), null, workCenter.getId(), user.getId(), action,
                    "Station not in job card route", Map.of("station", req.stationCode()));
            throw new BusinessRuleException("This station is not part of the job card's routing");
        }

        if (user.getRole() == UserRole.QC && routingStep.getStage() != StageEnum.QC) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(), action,
                    "QC role restricted to QC station", Map.of("station", req.stationCode()));
            throw new org.springframework.security.access.AccessDeniedException("QC role is only authorized for QC station");
        }
        if (user.getRole() == UserRole.PACKING && routingStep.getStage() != StageEnum.PACKING) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(), action,
                    "PACKING role restricted to PACKING station", Map.of("station", req.stationCode()));
            throw new org.springframework.security.access.AccessDeniedException("PACKING role is only authorized for PACKING station");
        }

        if (action == ScanAction.START) {
            return processStart(jobCard, routingStep, workCenter, user);
        }
        return processClose(jobCard, routingStep, workCenter, user, req);
    }

    private ScanResponse processStart(
            JobCardEntity jobCard,
            RoutingStepEntity routingStep,
            WorkCenterEntity workCenter,
            UserEntity user
    ) {
        if (routingStep.getStatus() != RoutingStepStatus.NOT_STARTED) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.START, "Step already " + routingStep.getStatus().name(), Map.of());
            throw new BusinessRuleException("Operation already " + routingStep.getStatus().name().toLowerCase());
        }

        RoutingStepEntity prevStep = routingStepRepository
                .findByJobCardIdAndSequence(jobCard.getId(), routingStep.getSequence() - 1)
                .orElse(null);
        if (prevStep != null && prevStep.getStatus() != RoutingStepStatus.COMPLETED) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.START, "Previous department not complete", Map.of());
            throw new BusinessRuleException("Previous department is not complete");
        }

        if (operationRunRepository.findFirstByRoutingStepIdAndStatus(routingStep.getId(), OperationRunStatus.IN_PROGRESS).isPresent()) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.START, "An active operation run is already in progress for this step", Map.of());
            throw new BusinessRuleException("An active operation run is already in progress for this step");
        }

        OperationRunEntity run = new OperationRunEntity();
        run.setRoutingStepId(routingStep.getId());
        run.setOperatorId(user.getId());
        run.setStartAt(Instant.now());
        run.setStatus(OperationRunStatus.IN_PROGRESS);
        OperationRunEntity savedRun;
        try {
            savedRun = operationRunRepository.saveAndFlush(run);
        } catch (org.springframework.dao.DataIntegrityViolationException ex) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.START, "Duplicate active operation run rejected by database constraint", Map.of());
            throw new BusinessRuleException("An active operation run is already in progress for this step");
        }

        routingStep.setStatus(RoutingStepStatus.IN_PROGRESS);
        RoutingStepEntity savedStep = routingStepRepository.saveAndFlush(routingStep);

        if (jobCard.getStatus() == JobCardStatus.OPEN) {
            jobCard.setStatus(JobCardStatus.IN_PRODUCTION);
            jobCard = jobCardRepository.saveAndFlush(jobCard);
        }

        ScanEventEntity event = scanAuditHelper.recordAccepted(
                jobCard.getId(),
                savedStep.getId(),
                workCenter.getId(),
                user.getId(),
                ScanAction.START,
                Map.of("station", workCenter.getCode(), "operator", user.getUsername())
        );

        syncChangePublisher.publishUpsert("routing_step", savedStep.getId().toString(), savedStep.getVersion());
        syncChangePublisher.publishUpsert("operation_run", savedRun.getId().toString(), savedRun.getVersion());
        syncChangePublisher.publishUpsert("job_card", jobCard.getId().toString(), jobCard.getVersion());

        return new ScanResponse(
                true,
                jobCard.getJobCardNo(),
                savedStep.getStage().name(),
                savedStep.getStatus().name(),
                event.getScannedAt().toString(),
                savedStep.getId()
        );
    }

    private ScanResponse processClose(
            JobCardEntity jobCard,
            RoutingStepEntity routingStep,
            WorkCenterEntity workCenter,
            UserEntity user,
            ScanRequest req
    ) {
        if (routingStep.getStatus() != RoutingStepStatus.IN_PROGRESS) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.CLOSE, "Step is " + routingStep.getStatus().name(), Map.of());
            throw new BusinessRuleException("No active START exists for this station");
        }

        if (req.completedQty() == null) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.CLOSE, "Completed quantity required", Map.of());
            throw new BusinessRuleException("Completed quantity is required for CLOSE");
        }

        int completedQty = req.completedQty();
        int rejectedQty = req.rejectedQty() != null ? req.rejectedQty() : 0;
        int breakageQty = req.breakageQty() != null ? req.breakageQty() : 0;
        int totalOutput = completedQty + rejectedQty + breakageQty;
        if (BigDecimal.valueOf(totalOutput).compareTo(routingStep.getPlannedQty()) > 0) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.CLOSE, "Output exceeds planned quantity", Map.of());
            throw new BusinessRuleException("Total output (" + totalOutput + ") exceeds planned quantity (" + routingStep.getPlannedQty() + ")");
        }

        OperationRunEntity run = operationRunRepository
                .findFirstByRoutingStepIdAndStatus(routingStep.getId(), OperationRunStatus.IN_PROGRESS)
                .orElse(null);
        if (run == null) {
            scanAuditHelper.recordRejected(jobCard.getId(), routingStep.getId(), workCenter.getId(), user.getId(),
                    ScanAction.CLOSE, "No active operation run found", Map.of());
            throw new BusinessRuleException("No active operation run found");
        }

        run.setEndAt(Instant.now());
        run.setCompletedQty(completedQty);
        run.setRejectedQty(rejectedQty);
        run.setBreakageQty(breakageQty);
        run.setBatchNo(req.batchNo());
        run.setComments(req.comments());
        run.setStatus(OperationRunStatus.COMPLETED);
        OperationRunEntity savedRun = operationRunRepository.saveAndFlush(run);

        routingStep.setStatus(RoutingStepStatus.COMPLETED);
        RoutingStepEntity savedStep = routingStepRepository.saveAndFlush(routingStep);

        List<RoutingStepEntity> allSteps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
        if (allSteps.stream().allMatch(s -> s.getStatus() == RoutingStepStatus.COMPLETED)) {
            jobCard.setStatus(JobCardStatus.COMPLETED);
            jobCard.setClosedAt(Instant.now());
            jobCard = jobCardRepository.saveAndFlush(jobCard);
        }

        ScanEventEntity event = scanAuditHelper.recordAccepted(
                jobCard.getId(),
                savedStep.getId(),
                workCenter.getId(),
                user.getId(),
                ScanAction.CLOSE,
                Map.of("station", workCenter.getCode(), "operator", user.getUsername(), "completed_qty", completedQty)
        );

        syncChangePublisher.publishUpsert("routing_step", savedStep.getId().toString(), savedStep.getVersion());
        syncChangePublisher.publishUpsert("operation_run", savedRun.getId().toString(), savedRun.getVersion());
        syncChangePublisher.publishUpsert("job_card", jobCard.getId().toString(), jobCard.getVersion());

        if (savedStep.getStage() == StageEnum.ASSEMBLY) {
            notificationService.notifyRoles(
                    List.of(UserRole.QC, UserRole.MANAGER),
                    "Ready for QC Inspection",
                    jobCard.getJobCardNo() + " assembly completed (" + completedQty + " units)",
                    "QC",
                    "job_card",
                    jobCard.getId().toString(),
                    "/workflows/" + jobCard.getId()
            );
        }

        return new ScanResponse(
                true,
                jobCard.getJobCardNo(),
                savedStep.getStage().name(),
                savedStep.getStatus().name(),
                event.getScannedAt().toString(),
                savedStep.getId()
        );
    }

    @Transactional(readOnly = true)
    public ScanLookupResponse lookupQr(String qrTokenOrNo, String stationCode) {
        JobCardEntity jobCard = null;
        try {
            UUID tokenUuid = UUID.fromString(qrTokenOrNo);
            jobCard = jobCardRepository.findByQrToken(tokenUuid).orElse(null);
        } catch (IllegalArgumentException ignored) {
            // Fall back to job_card_no lookup
        }
        if (jobCard == null) {
            jobCard = jobCardRepository.findByJobCardNo(qrTokenOrNo)
                    .orElseThrow(() -> new ResourceNotFoundException("Job card not found for scanned QR code"));
        }

        ProductionOrderEntity order = orderRepository.findById(jobCard.getProductionOrderId()).orElse(null);
        CustomerEntity customer = order != null ? customerRepository.findById(order.getCustomerId()).orElse(null) : null;
        ProductEntity product = order != null ? productRepository.findById(order.getProductId()).orElse(null) : null;

        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
        RoutingStepEntity currentStep = null;
        if (stationCode != null && !stationCode.isBlank()) {
            WorkCenterEntity wc = workCenterRepository.findByCode(stationCode).orElse(null);
            if (wc != null) {
                currentStep = steps.stream()
                        .filter(s -> s.getWorkCenterId().equals(wc.getId()))
                        .findFirst()
                        .orElse(null);
            }
        }
        if (currentStep == null) {
            currentStep = steps.stream()
                    .filter(s -> s.getStatus() != RoutingStepStatus.COMPLETED)
                    .findFirst()
                    .orElse(steps.isEmpty() ? null : steps.get(0));
        }

        LookupStepInfo stepInfo = null;
        if (currentStep != null) {
            OperationRunEntity activeRun = operationRunRepository
                    .findFirstByRoutingStepIdAndStatus(currentStep.getId(), OperationRunStatus.IN_PROGRESS)
                    .orElse(null);
            WorkCenterEntity wc = workCenterRepository.findById(currentStep.getWorkCenterId()).orElse(null);
            stepInfo = new LookupStepInfo(
                    currentStep.getId(),
                    currentStep.getSequence(),
                    currentStep.getStage().name(),
                    wc != null ? wc.getCode() : null,
                    wc != null ? wc.getName() : null,
                    currentStep.getPlannedQty(),
                    currentStep.getQtyUnit(),
                    currentStep.getStatus().name(),
                    activeRun != null,
                    activeRun != null && activeRun.getStartAt() != null ? activeRun.getStartAt().toString() : null
            );
        }

        String dimensions = order != null
                ? String.format("%.0f \u00d7 %.0f mm", order.getWidthMm(), order.getHeightMm())
                : null;

        String suggestedAction = null;
        if (currentStep != null) {
            switch (currentStep.getStatus()) {
                case NOT_STARTED -> suggestedAction = ScanAction.START.name();
                case IN_PROGRESS -> suggestedAction = ScanAction.CLOSE.name();
                default -> suggestedAction = null;
            }
        }

        return new ScanLookupResponse(
                jobCard.getId(),
                jobCard.getJobCardNo(),
                jobCard.getQrToken(),
                jobCard.getStatus().name(),
                suggestedAction,
                order != null ? order.getOrderNo() : null,
                customer != null ? customer.getName() : null,
                product != null ? product.getName() : null,
                dimensions,
                order != null ? order.getQuantity() : 0,
                order != null ? order.getAreaM2().doubleValue() : 0.0,
                stepInfo
        );
    }

    @Transactional(readOnly = true)
    public List<ScanEventResponse> getAuditEvents(String jobCardNo, String stationCode, String action, Boolean accepted, int limit) {
        UUID jcId = null;
        if (jobCardNo != null && !jobCardNo.isBlank()) {
            jcId = jobCardRepository.findByJobCardNo(jobCardNo).map(JobCardEntity::getId).orElse(null);
        }
        UUID wcId = null;
        if (stationCode != null && !stationCode.isBlank()) {
            wcId = workCenterRepository.findByCode(stationCode).map(WorkCenterEntity::getId).orElse(null);
        }
        ScanAction scanAction = null;
        if (action != null && !action.isBlank()) {
            scanAction = ScanAction.valueOf(action.trim().toUpperCase());
        }
        int safeLimit = Math.min(Math.max(1, limit), 500);
        final UUID finalJcId = jcId;
        final UUID finalWcId = wcId;
        final ScanAction finalAction = scanAction;
        Specification<ScanEventEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (finalJcId != null) {
                predicates.add(cb.equal(root.get("jobCardId"), finalJcId));
            }
            if (finalWcId != null) {
                predicates.add(cb.equal(root.get("workCenterId"), finalWcId));
            }
            if (finalAction != null) {
                predicates.add(cb.equal(root.get("action"), finalAction));
            }
            if (accepted != null) {
                predicates.add(cb.equal(root.get("accepted"), accepted));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        List<ScanEventEntity> events = scanEventRepository
                .findAll(spec, PageRequest.of(0, safeLimit, Sort.by(Sort.Direction.DESC, "scannedAt")))
                .getContent();
        return jobCardService.toScanEventResponses(events);
    }
}
