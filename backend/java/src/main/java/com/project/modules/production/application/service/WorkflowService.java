package com.project.modules.production.application.service;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.inventory.application.service.PackingService;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.domain.model.RoutingStepStatus;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.qualitymanagement.application.service.QcService;
import com.project.modules.reporting.infrastructure.repository.NotificationRepository;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.production.application.dto.JobCardDtos.JobCardCloseResponse;
import com.project.modules.sales.application.dto.OrderDtos.ProductionOrderResponse;
import com.project.modules.inventory.application.dto.PackingDtos.*;
import com.project.modules.qualitymanagement.application.dto.QcDtos.QcInspectionCreate;
import com.project.modules.qualitymanagement.application.dto.QcDtos.ReworkItemResponse;
import com.project.modules.qualitymanagement.application.dto.QcDtos.ReworkResolution;
import com.project.modules.production.application.dto.ScanDtos.ScanRequest;
import com.project.modules.production.application.dto.WorkflowDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.authorization.api.RoleGuard;
import com.project.modules.security.api.UserPrincipal;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class WorkflowService {

    private final ProductionOrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final JobCardRepository jobCardRepository;
    private final RoutingStepRepository routingStepRepository;
    private final NotificationRepository notificationRepository;
    private final OrderService orderService;
    private final JobCardService jobCardService;
    private final ScanService scanService;
    private final QcService qcService;
    private final PackingService packingService;

    public WorkflowService(
            ProductionOrderRepository orderRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            JobCardRepository jobCardRepository,
            RoutingStepRepository routingStepRepository,
            NotificationRepository notificationRepository,
            OrderService orderService,
            JobCardService jobCardService,
            ScanService scanService,
            QcService qcService,
            PackingService packingService
    ) {
        this.orderRepository = orderRepository;
        this.customerRepository = customerRepository;
        this.projectRepository = projectRepository;
        this.productRepository = productRepository;
        this.jobCardRepository = jobCardRepository;
        this.routingStepRepository = routingStepRepository;
        this.notificationRepository = notificationRepository;
        this.orderService = orderService;
        this.jobCardService = jobCardService;
        this.scanService = scanService;
        this.qcService = qcService;
        this.packingService = packingService;
    }

    @Transactional(readOnly = true)
    public ProductionSummaryResponse getProductionSummary(UUID customerId, String status, LocalDate dateFrom, LocalDate dateTo) {
        final OrderStatus statusEnum = (status != null && !status.isBlank())
                ? OrderStatus.valueOf(status.trim().toUpperCase())
                : null;
        Specification<ProductionOrderEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (customerId != null) predicates.add(cb.equal(root.get("customerId"), customerId));
            if (statusEnum != null) predicates.add(cb.equal(root.get("status"), statusEnum));
            if (dateFrom != null) predicates.add(cb.greaterThanOrEqualTo(root.get("deliveryDate"), dateFrom));
            if (dateTo != null) predicates.add(cb.lessThanOrEqualTo(root.get("deliveryDate"), dateTo));
            return cb.and(predicates.toArray(Predicate[]::new));
        };

        List<ProductionOrderEntity> orders = orderRepository.findAll(spec, Sort.by(Sort.Direction.ASC, "deliveryDate"));
        if (orders.isEmpty()) {
            return new ProductionSummaryResponse(0, 0, 0, 0, List.of());
        }

        Set<UUID> customerIds = orders.stream().map(ProductionOrderEntity::getCustomerId).collect(Collectors.toSet());
        Set<UUID> projectIds = orders.stream().map(ProductionOrderEntity::getProjectId).filter(Objects::nonNull).collect(Collectors.toSet());
        Set<UUID> productIds = orders.stream().map(ProductionOrderEntity::getProductId).collect(Collectors.toSet());
        List<UUID> orderIds = orders.stream().map(ProductionOrderEntity::getId).toList();

        Map<UUID, CustomerEntity> customers = customerRepository.findAllById(customerIds).stream()
                .collect(Collectors.toMap(CustomerEntity::getId, Function.identity()));
        Map<UUID, ProjectEntity> projects = projectIds.isEmpty() ? Map.of()
                : projectRepository.findAllById(projectIds).stream().collect(Collectors.toMap(ProjectEntity::getId, Function.identity()));
        Map<UUID, ProductEntity> products = productRepository.findAllById(productIds).stream()
                .collect(Collectors.toMap(ProductEntity::getId, Function.identity()));
        Map<UUID, JobCardEntity> jobCards = jobCardRepository.findByProductionOrderIdIn(orderIds).stream()
                .collect(Collectors.toMap(JobCardEntity::getProductionOrderId, Function.identity(), (a, b) -> a));

        List<UUID> jobCardIds = jobCards.values().stream().map(JobCardEntity::getId).toList();
        Map<UUID, List<RoutingStepEntity>> stepsByCardId = jobCardIds.isEmpty() ? Map.of()
                : routingStepRepository.findByJobCardIdInOrderBySequenceAsc(jobCardIds).stream()
                        .collect(Collectors.groupingBy(RoutingStepEntity::getJobCardId));

        List<ProductionOrderSummary> summaries = new ArrayList<>(orders.size());
        LocalDate today = LocalDate.now();
        int inProd = 0;
        int completed = 0;
        int overdue = 0;

        for (ProductionOrderEntity order : orders) {
            CustomerEntity customer = customers.get(order.getCustomerId());
            ProjectEntity project = order.getProjectId() != null ? projects.get(order.getProjectId()) : null;
            ProductEntity product = products.get(order.getProductId());
            JobCardEntity jc = jobCards.get(order.getId());

            double progress = jc != null ? calculateProgressPct(stepsByCardId.getOrDefault(jc.getId(), List.of())) : 0.0;

            if (order.getStatus() == OrderStatus.IN_PRODUCTION) inProd++;
            if (order.getStatus() == OrderStatus.COMPLETED) completed++;
            if (order.getDeliveryDate().isBefore(today) && order.getStatus() != OrderStatus.COMPLETED) overdue++;

            summaries.add(new ProductionOrderSummary(
                    order.getId(),
                    order.getOrderNo(),
                    customer != null ? customer.getName() : "",
                    project != null ? project.getName() : null,
                    product != null ? product.getName() : "",
                    order.getQuantity(),
                    order.getAreaM2().doubleValue(),
                    order.getDeliveryDate(),
                    order.getStatus().name(),
                    jc != null ? jc.getJobCardNo() : null,
                    jc != null ? jc.getId() : null,
                    progress
            ));
        }

        return new ProductionSummaryResponse(summaries.size(), inProd, completed, overdue, summaries);
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(UUID userId) {
        ProductionSummaryResponse summary = getProductionSummary(null, null, null, null);
        List<ProductionOrderResponse> recentRecords = orderService.listOrders(null, null, 1, 10).items();
        List<WorkflowSummaryItem> workflows = listWorkflows(null);
        long openCards = workflows.stream().filter(w -> !"LOCKED".equals(w.status()) && !"COMPLETED".equals(w.status())).count();
        long pendingApprovals = workflows.stream().mapToLong(WorkflowSummaryItem::pendingReworkCount).sum()
                + workflows.stream().filter(w -> "QC".equals(w.currentStage())).count();
        long unreadNotifs = notificationRepository.countByUserIdAndIsReadFalse(userId);

        return new DashboardResponse(
                summary.totalOrders(),
                summary.inProduction(),
                summary.completed(),
                summary.overdue(),
                openCards,
                pendingApprovals,
                unreadNotifs,
                recentRecords,
                workflows.stream().limit(10).toList()
        );
    }

    @Transactional(readOnly = true)
    public List<WorkflowSummaryItem> listWorkflows(String status) {
        List<JobCardEntity> cards = (status != null && !status.isBlank())
                ? jobCardRepository.findByDeletedAtIsNullAndStatusOrderByCreatedAtDesc(JobCardStatus.valueOf(status.trim().toUpperCase()))
                : jobCardRepository.findByDeletedAtIsNullOrderByCreatedAtDesc();
        if (cards.isEmpty()) {
            return List.of();
        }

        Set<UUID> orderIds = cards.stream().map(JobCardEntity::getProductionOrderId).collect(Collectors.toSet());
        Map<UUID, ProductionOrderEntity> orders = orderRepository.findAllById(orderIds).stream()
                .collect(Collectors.toMap(ProductionOrderEntity::getId, Function.identity()));

        Set<UUID> customerIds = orders.values().stream().map(ProductionOrderEntity::getCustomerId).collect(Collectors.toSet());
        Set<UUID> productIds = orders.values().stream().map(ProductionOrderEntity::getProductId).collect(Collectors.toSet());
        Map<UUID, CustomerEntity> customers = customerIds.isEmpty() ? Map.of()
                : customerRepository.findAllById(customerIds).stream().collect(Collectors.toMap(CustomerEntity::getId, Function.identity()));
        Map<UUID, ProductEntity> products = productIds.isEmpty() ? Map.of()
                : productRepository.findAllById(productIds).stream().collect(Collectors.toMap(ProductEntity::getId, Function.identity()));

        List<UUID> cardIds = cards.stream().map(JobCardEntity::getId).toList();
        Map<UUID, List<RoutingStepEntity>> stepsByCard = routingStepRepository.findByJobCardIdInOrderBySequenceAsc(cardIds).stream()
                .collect(Collectors.groupingBy(RoutingStepEntity::getJobCardId));

        List<WorkflowSummaryItem> result = new ArrayList<>(cards.size());
        for (JobCardEntity jc : cards) {
            ProductionOrderEntity order = orders.get(jc.getProductionOrderId());
            CustomerEntity customer = order != null ? customers.get(order.getCustomerId()) : null;
            ProductEntity product = order != null ? products.get(order.getProductId()) : null;
            List<RoutingStepEntity> steps = stepsByCard.getOrDefault(jc.getId(), List.of());

            String currentStage = steps.stream()
                    .filter(s -> s.getStatus() != RoutingStepStatus.COMPLETED)
                    .map(s -> s.getStage().name())
                    .findFirst()
                    .orElse("COMPLETED");
            double progress = calculateProgressPct(steps);
            List<ReworkItemResponse> reworks = qcService.getReworkItems(jc.getId());
            long pendingRework = reworks.stream().filter(r -> "REWORK_REQUIRED".equals(r.disposition())).count();
            int balance = qcService.getPackableBalance(jc.getId());

            result.add(new WorkflowSummaryItem(
                    jc.getId(),
                    jc.getId(),
                    jc.getJobCardNo(),
                    jc.getProductionOrderId(),
                    order != null ? order.getOrderNo() : null,
                    customer != null ? customer.getName() : null,
                    product != null ? product.getName() : null,
                    order != null ? order.getQuantity() : 0,
                    jc.getStatus().name(),
                    currentStage,
                    progress,
                    pendingRework,
                    balance,
                    jc.getCreatedAt(),
                    jc.getVersion()
            ));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public WorkflowDetailResponse getWorkflowDetail(UUID jobCardId) {
        var detail = jobCardService.getJobCardDetail(jobCardId);
        return new WorkflowDetailResponse(
                detail,
                qcService.getInspections(detail.id()),
                qcService.getReworkItems(detail.id()),
                packingService.getBatches(detail.id()),
                packingService.getPackingBalance(detail.id()),
                jobCardService.getAuditEvents(detail.id())
        );
    }

    @Transactional
    public Object executeWorkflowAction(UUID jobCardId, WorkflowActionRequest req, UserPrincipal actor) {
        var detail = jobCardService.getJobCardDetail(jobCardId);
        if (req.expectedVersion() != null && !Objects.equals(detail.version(), req.expectedVersion())) {
            throw new ConflictException("Workflow was updated concurrently", Map.of(
                    "entity_type", "job_card",
                    "entity_id", detail.id().toString(),
                    "expected_version", req.expectedVersion(),
                    "current_version", detail.version()
            ));
        }

        Map<String, Object> payload = req.payload() != null ? req.payload() : Map.of();
        String actionType = req.actionType().trim().toUpperCase();
        UserRole role = actor.getRole();

        return switch (actionType) {
            case "SCAN_START", "SCAN_CLOSE" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR);
                String stationCode = String.valueOf(payload.get("station_code"));
                String action = "SCAN_START".equals(actionType) ? "START" : "CLOSE";
                Integer completedQty = toIntOrNull(payload.get("completed_qty"));
                Integer rejectedQty = toIntOrDefault(payload.get("rejected_qty"), 0);
                Integer breakageQty = toIntOrDefault(payload.get("breakage_qty"), 0);
                String batchNo = payload.get("batch_no") != null ? String.valueOf(payload.get("batch_no")) : null;
                String comments = payload.get("comments") != null ? String.valueOf(payload.get("comments")) : req.comment();
                yield scanService.processScan(new ScanRequest(
                        detail.qrToken(), stationCode, action, completedQty, rejectedQty, breakageQty, batchNo, comments
                ), actor.getId());
            }
            case "QC_INSPECT" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.QC);
                int checked = toIntOrDefault(payload.get("checked_qty"), 0);
                int approved = toIntOrDefault(payload.get("approved_qty"), 0);
                int hold = toIntOrDefault(payload.get("hold_qty"), 0);
                String comments = payload.get("comments") != null ? String.valueOf(payload.get("comments")) : req.comment();
                yield qcService.createInspection(new QcInspectionCreate(
                        detail.id(), checked, approved, hold, comments, List.of()
                ), actor.getId());
            }
            case "REWORK_RESOLVE", "APPROVE_REWORK", "REJECT_REWORK" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.QC);
                UUID reworkId = UUID.fromString(String.valueOf(payload.get("rework_id")));
                String decision = "REJECT_REWORK".equals(actionType) ? "REJECTED"
                        : payload.get("decision") != null ? String.valueOf(payload.get("decision")) : "RELEASED";
                String corrective = payload.get("corrective_action") != null
                        ? String.valueOf(payload.get("corrective_action"))
                        : (req.comment() != null ? req.comment() : "Verified by QC");
                yield qcService.resolveRework(reworkId, new ReworkResolution(corrective, decision, req.comment(), null), actor.getId());
            }
            case "PACK_BATCH" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.PACKING);
                String stationCode = payload.get("station_code") != null ? String.valueOf(payload.get("station_code")) : "WC-PACK-01";
                String rackNo = String.valueOf(payload.get("rack_no"));
                int packedQty = toIntOrDefault(payload.get("packed_qty"), 0);
                String comments = payload.get("comments") != null ? String.valueOf(payload.get("comments")) : req.comment();
                yield packingService.createBatch(new PackingBatchCreate(detail.id(), stationCode, rackNo, packedQty, comments), actor.getId());
            }
            case "CLOSE_JOB_CARD" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER);
                JobCardCloseResponse res = jobCardService.attemptFinalClose(detail.id(), actor.getId());
                if (!res.success()) {
                    throw new BusinessRuleException(res.message());
                }
                yield res;
            }
            default -> throw new BusinessRuleException("Unsupported workflow action: " + actionType);
        };
    }

    private static double calculateProgressPct(List<RoutingStepEntity> steps) {
        if (steps.isEmpty()) {
            return 0.0;
        }
        long done = steps.stream().filter(s -> s.getStatus() == RoutingStepStatus.COMPLETED).count();
        return Math.round(((done * 100.0) / steps.size()) * 10.0) / 10.0;
    }

    private static Integer toIntOrNull(Object val) {
        return val instanceof Number n ? n.intValue() : null;
    }

    private static int toIntOrDefault(Object val, int fallback) {
        return val instanceof Number n ? n.intValue() : fallback;
    }
}
