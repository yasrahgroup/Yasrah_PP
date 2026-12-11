package com.project.modules.reporting.application.service;

import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.inventory.application.service.PackingService;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.production.application.service.ScanService;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.qualitymanagement.application.service.QcService;
import com.project.modules.reporting.domain.model.SyncChangeEntity;
import com.project.modules.reporting.domain.model.SyncOperationEntity;
import com.project.modules.reporting.infrastructure.repository.NotificationRepository;
import com.project.modules.reporting.infrastructure.repository.SyncChangeRepository;
import com.project.modules.reporting.infrastructure.repository.SyncOperationRepository;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.sales.application.dto.OrderDtos.*;
import com.project.modules.inventory.application.dto.PackingDtos.PackingBatchCreate;
import com.project.modules.qualitymanagement.application.dto.QcDtos.HoldItemCreate;
import com.project.modules.qualitymanagement.application.dto.QcDtos.QcInspectionCreate;
import com.project.modules.qualitymanagement.application.dto.QcDtos.ReworkResolution;
import com.project.modules.production.application.dto.ScanDtos.ScanRequest;
import com.project.modules.reporting.application.dto.SyncDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.authorization.api.RoleGuard;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
public class SyncService {

    private final SyncOperationRepository syncOperationRepository;
    private final SyncChangeRepository syncChangeRepository;
    private final NotificationRepository notificationRepository;
    private final ProductionOrderRepository orderRepository;
    private final JobCardRepository jobCardRepository;
    private final RoutingStepRepository routingStepRepository;
    private final CustomerRepository customerRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final WorkCenterRepository workCenterRepository;
    private final OrderService orderService;
    private final JobCardService jobCardService;
    private final ScanService scanService;
    private final QcService qcService;
    private final PackingService packingService;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate requiresNewTx;
    private final FeatureAccessService featureAccessService;

    public SyncService(
            SyncOperationRepository syncOperationRepository,
            SyncChangeRepository syncChangeRepository,
            NotificationRepository notificationRepository,
            ProductionOrderRepository orderRepository,
            JobCardRepository jobCardRepository,
            RoutingStepRepository routingStepRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            WorkCenterRepository workCenterRepository,
            OrderService orderService,
            JobCardService jobCardService,
            ScanService scanService,
            QcService qcService,
            PackingService packingService,
            ObjectMapper objectMapper,
            PlatformTransactionManager transactionManager,
            FeatureAccessService featureAccessService
    ) {
        this.syncOperationRepository = syncOperationRepository;
        this.syncChangeRepository = syncChangeRepository;
        this.notificationRepository = notificationRepository;
        this.orderRepository = orderRepository;
        this.jobCardRepository = jobCardRepository;
        this.routingStepRepository = routingStepRepository;
        this.customerRepository = customerRepository;
        this.projectRepository = projectRepository;
        this.productRepository = productRepository;
        this.workCenterRepository = workCenterRepository;
        this.orderService = orderService;
        this.jobCardService = jobCardService;
        this.scanService = scanService;
        this.qcService = qcService;
        this.packingService = packingService;
        this.objectMapper = objectMapper;
        this.featureAccessService = featureAccessService;
        this.requiresNewTx = new TransactionTemplate(transactionManager);
        this.requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public SyncPushResponse push(SyncPushRequest request, UserPrincipal user) {
        List<SyncOperationResult> results = new ArrayList<>();
        for (SyncPushOperation op : request.operations()) {
            results.add(processSingleOperation(op, user, false));
        }
        Long latestCursor = syncChangeRepository.findTopByOrderByIdDesc().map(SyncChangeEntity::getId).orElse(0L);
        return new SyncPushResponse(results, latestCursor, Instant.now());
    }

    public SyncOperationResult resolve(SyncResolveRequest req, UserPrincipal user) {
        SyncOperationEntity existing = syncOperationRepository
                .findByUserIdAndOperationId(user.getId(), req.operationId())
                .orElseThrow(() -> new ResourceNotFoundException("Sync operation not found: " + req.operationId()));

        if ("KEEP_SERVER".equals(req.resolution())) {
            requiresNewTx.executeWithoutResult(status -> {
                existing.setStatus("accepted");
                existing.setResult(Map.of("resolution", "KEEP_SERVER"));
                syncOperationRepository.save(existing);
            });
            Map<String, Object> current = fetchEntitySnapshot(existing.getEntityType(), existing.getEntityId());
            return new SyncOperationResult(
                    existing.getOperationId(), "accepted", existing.getEntityType(), existing.getEntityId(),
                    current != null && current.get("version") instanceof Number n ? n.intValue() : null,
                    "Resolved in favor of server state", null, current
            );
        }

        Map<String, Object> payload = req.mergedPayload() != null ? req.mergedPayload() : Map.of();
        SyncPushOperation retryOp = new SyncPushOperation(
                req.operationId(),
                existing.getOperationType(),
                existing.getEntityType(),
                existing.getEntityId(),
                null,
                payload
        );
        return processSingleOperation(retryOp, user, "FORCE_CLIENT".equals(req.resolution()));
    }

    @Transactional(readOnly = true)
    public SyncPullResponse pull(Long cursor, int limit) {
        long startCursor = cursor != null ? cursor : 0L;
        int safeLimit = Math.min(Math.max(1, limit), 200);
        List<SyncChangeEntity> rawChanges = syncChangeRepository.findByIdGreaterThanOrderByIdAsc(
                startCursor, PageRequest.of(0, safeLimit + 1));

        boolean hasMore = rawChanges.size() > safeLimit;
        List<SyncChangeEntity> pageChanges = hasMore ? rawChanges.subList(0, safeLimit) : rawChanges;

        List<SyncChangeItem> items = new ArrayList<>();
        long nextCursor = startCursor;
        for (SyncChangeEntity change : pageChanges) {
            nextCursor = change.getId();
            Map<String, Object> record = "DELETE".equals(change.getOperation())
                    ? null
                    : fetchEntitySnapshot(change.getEntityType(), change.getEntityId());
            items.add(new SyncChangeItem(
                    change.getId(),
                    change.getEntityType(),
                    change.getEntityId(),
                    change.getVersion(),
                    change.getOperation(),
                    change.getChangedAt(),
                    record
            ));
        }

        return new SyncPullResponse(startCursor, nextCursor, hasMore, items, Instant.now());
    }

    @Transactional(readOnly = true)
    public SyncStatusResponse status(UUID userId) {
        Long latestCursor = syncChangeRepository.findTopByOrderByIdDesc().map(SyncChangeEntity::getId).orElse(0L);
        long unread = notificationRepository.countByUserIdAndIsReadFalse(userId);
        List<SyncOperationSummary> recent = syncOperationRepository.findTop50ByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(op -> new SyncOperationSummary(
                        op.getOperationId(), op.getEntityType(), op.getEntityId(),
                        op.getOperationType(), op.getStatus(), op.getCreatedAt()))
                .toList();
        return new SyncStatusResponse(latestCursor, unread, recent, Instant.now());
    }

    private SyncOperationResult processSingleOperation(SyncPushOperation op, UserPrincipal user, boolean forceOverwrite) {
        Optional<SyncOperationEntity> prevOpt = syncOperationRepository.findByUserIdAndOperationId(user.getId(), op.operationId());
        if (prevOpt.isPresent() && !forceOverwrite) {
            SyncOperationEntity prev = prevOpt.get();
            if ("accepted".equals(prev.getStatus()) || "already_processed".equals(prev.getStatus())) {
                return new SyncOperationResult(
                        op.operationId(),
                        "already_processed",
                        prev.getEntityType(),
                        prev.getEntityId(),
                        null,
                        "Operation already processed idempotently",
                        null,
                        prev.getResult()
                );
            }
        }

        try {
            SyncOperationResult result = requiresNewTx.execute(status -> {
                SyncOperationResult res = executeSyncBusinessOperation(op, user, forceOverwrite);
                persistSyncOperation(user.getId(), op, res.entityId(), res.status(),
                        res.data() != null ? res.data() : Map.of("message", res.message()));
                return res;
            });
            return result;
        } catch (ConflictException ex) {
            Map<String, Object> serverRecord = fetchEntitySnapshot(op.entityType(), op.entityId());
            Integer currentVer = serverRecord != null && serverRecord.get("version") instanceof Number n ? n.intValue() : null;
            ConflictInfo conflict = new ConflictInfo(
                    op.entityType(), op.entityId(), op.expectedVersion(), currentVer, serverRecord, ex.getMessage());
            requiresNewTx.executeWithoutResult(status ->
                    persistSyncOperation(user.getId(), op, op.entityId(), "conflict", Map.of("message", ex.getMessage())));
            return new SyncOperationResult(
                    op.operationId(), "conflict", op.entityType(), op.entityId(),
                    currentVer, ex.getMessage(), conflict, serverRecord
            );
        } catch (BusinessRuleException | IllegalArgumentException ex) {
            requiresNewTx.executeWithoutResult(status ->
                    persistSyncOperation(user.getId(), op, op.entityId(), "rejected", Map.of("message", ex.getMessage())));
            return new SyncOperationResult(
                    op.operationId(), "rejected", op.entityType(), op.entityId(),
                    null, ex.getMessage(), null, null
            );
        } catch (org.springframework.security.access.AccessDeniedException ex) {
            requiresNewTx.executeWithoutResult(status ->
                    persistSyncOperation(user.getId(), op, op.entityId(), "rejected", Map.of("message", "Forbidden")));
            return new SyncOperationResult(
                    op.operationId(), "rejected", op.entityType(), op.entityId(),
                    null, "Insufficient permissions", null, null
            );
        }
    }

    private SyncOperationResult executeSyncBusinessOperation(SyncPushOperation op, UserPrincipal user, boolean forceOverwrite) {
        Map<String, Object> payload = op.payload() != null ? op.payload() : Map.of();
        String entityType = op.entityType().toLowerCase();
        String opType = op.operationType().toUpperCase();
        UserRole role = user.getRole();

        String requiredFeature = switch (entityType) {
            case "production_order" -> "PRODUCTION.WORK_ORDER";
            case "scan" -> "PRODUCTION.QR_SCANNING";
            case "qc_inspection", "qc" -> "QUALITY.INSPECTION";
            case "packing", "packing_batch" -> "PACKING.RACK_MANAGEMENT";
            case "customer" -> "CRM.CUSTOMER_MANAGEMENT";
            default -> null;
        };
        if (requiredFeature != null && !featureAccessService.isEnabled(requiredFeature)) {
            throw new BusinessRuleException("Feature '" + requiredFeature + "' is disabled for this company");
        }

        return switch (entityType) {
            case "production_order" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER);
                if ("CREATE".equals(opType)) {
                    ProductionOrderCreate req = new ProductionOrderCreate(
                            UUID.fromString(String.valueOf(payload.get("customer_id"))),
                            payload.get("project_id") != null ? UUID.fromString(String.valueOf(payload.get("project_id"))) : null,
                            UUID.fromString(String.valueOf(payload.get("product_id"))),
                            String.valueOf(payload.get("glass_spec")),
                            new BigDecimal(String.valueOf(payload.get("width_mm"))),
                            new BigDecimal(String.valueOf(payload.get("height_mm"))),
                            ((Number) payload.get("quantity")).intValue(),
                            LocalDate.parse(String.valueOf(payload.get("delivery_date"))),
                            payload.get("drawing_ref") != null ? String.valueOf(payload.get("drawing_ref")) : null,
                            payload.get("instructions") != null ? String.valueOf(payload.get("instructions")) : null,
                            payload.get("lites_per_unit") instanceof Number n ? n.intValue() : 2,
                            payload.get("design_revision_id") != null
                                    ? UUID.fromString(String.valueOf(payload.get("design_revision_id"))) : null
                    );
                    ProductionOrderResponse created = orderService.createOrder(req, user.getId());
                    yield new SyncOperationResult(op.operationId(), "accepted", "production_order",
                            created.id().toString(), created.version(), "Order created", null, toMap(created));
                } else if ("UPDATE".equals(opType)) {
                    UUID orderId = UUID.fromString(op.entityId());
                    Integer expected = forceOverwrite ? null : op.expectedVersion();
                    ProductionOrderUpdate req = new ProductionOrderUpdate(
                            payload.get("glass_spec") != null ? String.valueOf(payload.get("glass_spec")) : null,
                            payload.get("width_mm") != null ? new BigDecimal(String.valueOf(payload.get("width_mm"))) : null,
                            payload.get("height_mm") != null ? new BigDecimal(String.valueOf(payload.get("height_mm"))) : null,
                            payload.get("quantity") instanceof Number n ? n.intValue() : null,
                            payload.get("delivery_date") != null ? LocalDate.parse(String.valueOf(payload.get("delivery_date"))) : null,
                            payload.get("drawing_ref") != null ? String.valueOf(payload.get("drawing_ref")) : null,
                            payload.get("instructions") != null ? String.valueOf(payload.get("instructions")) : null,
                            payload.get("status") != null ? String.valueOf(payload.get("status")) : null,
                            expected,
                            payload.get("design_revision_id") != null
                                    ? UUID.fromString(String.valueOf(payload.get("design_revision_id"))) : null
                    );
                    ProductionOrderResponse updated = orderService.updateOrder(orderId, req);
                    yield new SyncOperationResult(op.operationId(), "accepted", "production_order",
                            updated.id().toString(), updated.version(), "Order updated", null, toMap(updated));
                } else if ("DELETE".equals(opType)) {
                    UUID orderId = UUID.fromString(op.entityId());
                    orderService.deleteOrder(orderId);
                    yield new SyncOperationResult(op.operationId(), "accepted", "production_order",
                            op.entityId(), null, "Order deleted", null, Map.of("deleted", true));
                }
                throw new BusinessRuleException("Unsupported operation_type for production_order: " + opType);
            }
            case "scan" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.QC, UserRole.PACKING);
                ScanRequest req = new ScanRequest(
                        UUID.fromString(String.valueOf(payload.get("qr_token"))),
                        String.valueOf(payload.get("station_code")),
                        String.valueOf(payload.get("action")),
                        payload.get("completed_qty") instanceof Number n ? n.intValue() : null,
                        payload.get("rejected_qty") instanceof Number n ? n.intValue() : 0,
                        payload.get("breakage_qty") instanceof Number n ? n.intValue() : 0,
                        payload.get("batch_no") != null ? String.valueOf(payload.get("batch_no")) : null,
                        payload.get("comments") != null ? String.valueOf(payload.get("comments")) : null
                );
                var scanResp = scanService.processScan(req, user.getId());
                yield new SyncOperationResult(op.operationId(), "accepted", "scan",
                        scanResp.routingStepId() != null ? scanResp.routingStepId().toString() : op.entityId(),
                        null, "Scan processed", null, toMap(scanResp));
            }
            case "qc_inspection" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.QC);
                List<HoldItemCreate> holds = new ArrayList<>();
                if (payload.get("holds") instanceof List<?> rawHolds) {
                    for (Object h : rawHolds) {
                        if (h instanceof Map<?, ?> m) {
                            holds.add(new HoldItemCreate(
                                    String.valueOf(m.get("reference_no")),
                                    ((Number) m.get("quantity")).intValue(),
                                    String.valueOf(m.get("reason"))
                            ));
                        }
                    }
                }
                var resp = qcService.createInspection(new QcInspectionCreate(
                        UUID.fromString(String.valueOf(payload.get("job_card_id"))),
                        ((Number) payload.get("checked_qty")).intValue(),
                        ((Number) payload.get("approved_qty")).intValue(),
                        ((Number) payload.get("hold_qty")).intValue(),
                        payload.get("comments") != null ? String.valueOf(payload.get("comments")) : null,
                        holds
                ), user.getId());
                yield new SyncOperationResult(op.operationId(), "accepted", "qc_inspection",
                        resp.id().toString(), 1, "QC inspection recorded", null, toMap(resp));
            }
            case "rework_item" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.QC);
                UUID reworkId = UUID.fromString(op.entityId());
                var resp = qcService.resolveRework(reworkId, new ReworkResolution(
                        String.valueOf(payload.get("corrective_action")),
                        String.valueOf(payload.get("decision")),
                        payload.get("comments") != null ? String.valueOf(payload.get("comments")) : null,
                        op.expectedVersion()
                ), user.getId());
                yield new SyncOperationResult(op.operationId(), "accepted", "rework_item",
                        resp.id().toString(), resp.version(), "Rework resolved", null, toMap(resp));
            }
            case "packing_batch" -> {
                RoleGuard.requireAnyRole(role, UserRole.ADMIN, UserRole.MANAGER, UserRole.PACKING);
                var resp = packingService.createBatch(new PackingBatchCreate(
                        UUID.fromString(String.valueOf(payload.get("job_card_id"))),
                        payload.get("station_code") != null ? String.valueOf(payload.get("station_code")) : "WC-PACK-01",
                        String.valueOf(payload.get("rack_no")),
                        ((Number) payload.get("packed_qty")).intValue(),
                        payload.get("comments") != null ? String.valueOf(payload.get("comments")) : null
                ), user.getId());
                yield new SyncOperationResult(op.operationId(), "accepted", "packing_batch",
                        resp.id().toString(), 1, "Packing batch created", null, toMap(resp));
            }
            default -> throw new BusinessRuleException("Unsupported sync entity_type: " + entityType);
        };
    }

    private void persistSyncOperation(UUID userId, SyncPushOperation op, String entityId, String status, Map<String, Object> result) {
        SyncOperationEntity entity = syncOperationRepository.findByUserIdAndOperationId(userId, op.operationId())
                .orElseGet(SyncOperationEntity::new);
        entity.setUserId(userId);
        entity.setOperationId(op.operationId());
        entity.setEntityType(op.entityType());
        entity.setEntityId(entityId);
        entity.setOperationType(op.operationType());
        entity.setStatus(status);
        entity.setResult(result != null ? result : Map.of());
        syncOperationRepository.save(entity);
    }

    @Transactional(readOnly = true)
    protected Map<String, Object> fetchEntitySnapshot(String entityType, String entityId) {
        if (entityId == null || entityType == null) return null;
        try {
            UUID uuid = UUID.fromString(entityId);
            UUID tenantId = TenantContext.currentOrDefault();
            return switch (entityType.toLowerCase()) {
                case "production_order" -> orderRepository.findByIdAndTenantId(uuid, tenantId)
                        .map(o -> toMap(orderService.enrichOrder(o))).orElse(null);
                case "job_card" -> jobCardRepository.findById(uuid)
                        .map(jc -> toMap(jobCardService.getJobCardDetail(jc.getId()))).orElse(null);
                case "routing_step" -> routingStepRepository.findById(uuid).map(this::toMap).orElse(null);
                case "customer" -> customerRepository.findByIdAndTenantId(uuid, tenantId).map(this::toMap).orElse(null);
                case "project" -> projectRepository.findByIdAndTenantId(uuid, tenantId).map(this::toMap).orElse(null);
                case "product" -> productRepository.findByIdAndTenantId(uuid, tenantId).map(this::toMap).orElse(null);
                case "work_center" -> workCenterRepository.findById(uuid).map(this::toMap).orElse(null);
                default -> null;
            };
        } catch (Exception e) {
            return null;
        }
    }

    private Map<String, Object> toMap(Object obj) {
        return objectMapper.convertValue(obj, new TypeReference<>() {});
    }
}
