package com.project.modules.sales.application.service;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.glassengineering.api.ApprovedDesignRevisionPort;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.domain.model.RoutingStepStatus;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.production.application.dto.JobCardDtos.JobCardResponse;
import com.project.modules.sales.application.dto.OrderDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.Year;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class OrderService {

    private static final BigDecimal ONE_MILLION = new BigDecimal("1000000");

    private final ProductionOrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final JobCardRepository jobCardRepository;
    private final WorkCenterRepository workCenterRepository;
    private final RoutingStepRepository routingStepRepository;
    private final SyncChangePublisher syncChangePublisher;
    private final NotificationService notificationService;
    private final AppProperties properties;
    private final ApprovedDesignRevisionPort designRevisionPort;
    private final com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort;

    public OrderService(
            ProductionOrderRepository orderRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            JobCardRepository jobCardRepository,
            WorkCenterRepository workCenterRepository,
            RoutingStepRepository routingStepRepository,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService,
            AppProperties properties,
            ApprovedDesignRevisionPort designRevisionPort
    ) {
        this(orderRepository, customerRepository, projectRepository, productRepository, jobCardRepository,
                workCenterRepository, routingStepRepository, syncChangePublisher, notificationService,
                properties, designRevisionPort, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public OrderService(
            ProductionOrderRepository orderRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            JobCardRepository jobCardRepository,
            WorkCenterRepository workCenterRepository,
            RoutingStepRepository routingStepRepository,
            SyncChangePublisher syncChangePublisher,
            NotificationService notificationService,
            AppProperties properties,
            ApprovedDesignRevisionPort designRevisionPort,
            org.springframework.beans.factory.ObjectProvider<com.project.modules.subscriptionmanagement.api.EntitlementPort> entitlementPortProvider
    ) {
        this.orderRepository = orderRepository;
        this.customerRepository = customerRepository;
        this.projectRepository = projectRepository;
        this.productRepository = productRepository;
        this.jobCardRepository = jobCardRepository;
        this.workCenterRepository = workCenterRepository;
        this.routingStepRepository = routingStepRepository;
        this.syncChangePublisher = syncChangePublisher;
        this.notificationService = notificationService;
        this.properties = properties;
        this.designRevisionPort = designRevisionPort;
        this.entitlementPort = entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null;
    }

    @Transactional
    public ProductionOrderResponse createOrder(ProductionOrderCreate req, UUID userId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity customer = customerRepository.findByIdAndTenantId(req.customerId(), tenantId)
                .orElseThrow(() -> new BusinessRuleException("Customer not found"));
        ProductEntity product = productRepository.findByIdAndTenantId(req.productId(), tenantId)
                .orElseThrow(() -> new BusinessRuleException("Product not found"));
        ProjectEntity project = null;
        if (req.projectId() != null) {
            project = projectRepository.findByIdAndTenantId(req.projectId(), tenantId)
                    .orElseThrow(() -> new BusinessRuleException("Project not found"));
        }
        if (req.designRevisionId() != null && !designRevisionPort.isApprovedCurrentRevision(req.designRevisionId())) {
            throw new BusinessRuleException("Production order requires a current approved design revision");
        }

        if (req.widthMm().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessRuleException("Width must be greater than zero");
        }
        if (req.heightMm().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessRuleException("Height must be greater than zero");
        }
        if (req.quantity() <= 0) {
            throw new BusinessRuleException("Quantity must be greater than zero");
        }

        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setTenantId(tenantId);
        order.setOrderNo(generateOrderNo());
        order.setCustomerId(customer.getId());
        order.setProjectId(project != null ? project.getId() : null);
        order.setDesignRevisionId(req.designRevisionId());
        order.setProductId(product.getId());
        order.setGlassSpec(req.glassSpec());
        order.setWidthMm(req.widthMm());
        order.setHeightMm(req.heightMm());
        order.setQuantity(req.quantity());
        order.setAreaM2(calculateAreaM2(req.widthMm(), req.heightMm(), req.quantity()));
        order.setDeliveryDate(req.deliveryDate());
        order.setDrawingRef(req.drawingRef());
        order.setInstructions(req.instructions());
        order.setStatus(OrderStatus.DRAFT);
        order.setCreatedBy(userId);

        ProductionOrderEntity saved = orderRepository.saveAndFlush(order);
        syncChangePublisher.publishUpsert("production_order", saved.getId().toString(), saved.getVersion());

        notificationService.notifyRoles(
                List.of(UserRole.MANAGER, UserRole.ADMIN),
                "New Production Order",
                "Order " + saved.getOrderNo() + " created for " + customer.getName(),
                "ORDER",
                "production_order",
                saved.getId().toString(),
                "/records/" + saved.getId()
        );

        return toResponse(saved, customer, project, product, null);
    }

    @Transactional(readOnly = true)
    public ProductionOrderListResponse listOrders(String status, String search, int page, int pageSize) {
        OrderStatus parsedStatus = null;
        if (status != null && !status.isBlank()) {
            try {
                parsedStatus = OrderStatus.valueOf(status.trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new BusinessRuleException("Invalid order status: " + status);
            }
        }
        int safePage = Math.max(1, page);
        int safeSize = Math.min(Math.max(1, pageSize), 100);
        final OrderStatus statusFilter = parsedStatus;
        final String cleanSearch = (search != null && !search.isBlank()) ? search.trim().toLowerCase() : null;

        Specification<ProductionOrderEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.isNull(root.get("deletedAt")));
            predicates.add(cb.equal(root.get("tenantId"), TenantContext.currentOrDefault()));
            if (statusFilter != null) {
                predicates.add(cb.equal(root.get("status"), statusFilter));
            }
            if (cleanSearch != null) {
                String pattern = "%" + cleanSearch + "%";
                Subquery<UUID> custSub = query.subquery(UUID.class);
                Root<CustomerEntity> custRoot = custSub.from(CustomerEntity.class);
                custSub.select(custRoot.get("id"))
                        .where(
                                cb.equal(custRoot.get("tenantId"), TenantContext.currentOrDefault()),
                                cb.like(cb.lower(custRoot.get("name")), pattern)
                        );
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("orderNo")), pattern),
                        root.get("customerId").in(custSub)
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };

        Page<ProductionOrderEntity> result = orderRepository.findAll(
                spec, PageRequest.of(safePage - 1, safeSize, Sort.by(Sort.Direction.DESC, "createdAt")));

        List<ProductionOrderResponse> items = enrichOrders(result.getContent());

        return new ProductionOrderListResponse(
                items,
                result.getTotalElements(),
                safePage,
                safeSize,
                result.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public ProductionOrderResponse getOrder(UUID orderId) {
        ProductionOrderEntity order = orderRepository.findByIdAndTenantId(orderId, TenantContext.currentOrDefault())
                .filter(o -> o.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        return enrichOrder(order);
    }

    @Transactional
    public ProductionOrderResponse updateOrder(UUID orderId, ProductionOrderUpdate req) {
        ProductionOrderEntity order = orderRepository.findByIdAndTenantId(orderId, TenantContext.currentOrDefault())
                .filter(o -> o.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        if (req.expectedVersion() != null && !Objects.equals(order.getVersion(), req.expectedVersion())) {
            throw new ConflictException("Order was modified concurrently", Map.of(
                    "entity_type", "production_order",
                    "entity_id", order.getId().toString(),
                    "expected_version", req.expectedVersion(),
                    "current_version", order.getVersion()
            ));
        }

        if (req.glassSpec() != null && !req.glassSpec().isBlank()) order.setGlassSpec(req.glassSpec());
        if (req.widthMm() != null) order.setWidthMm(req.widthMm());
        if (req.heightMm() != null) order.setHeightMm(req.heightMm());
        if (req.quantity() != null) order.setQuantity(req.quantity());
        if (req.deliveryDate() != null) order.setDeliveryDate(req.deliveryDate());
        if (req.drawingRef() != null) order.setDrawingRef(req.drawingRef());
        if (req.instructions() != null) order.setInstructions(req.instructions());
        if (req.designRevisionId() != null) {
            if (!designRevisionPort.isApprovedCurrentRevision(req.designRevisionId())) {
                throw new BusinessRuleException("Production order requires a current approved design revision");
            }
            if (jobCardRepository.findByProductionOrderId(orderId).isPresent()) {
                throw new BusinessRuleException("Design revision cannot change after a job card is created");
            }
            order.setDesignRevisionId(req.designRevisionId());
        }
        if (req.status() != null && !req.status().isBlank()) {
            OrderStatus requestedStatus;
            try {
                requestedStatus = OrderStatus.valueOf(req.status().trim().toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new BusinessRuleException("Invalid order status: " + req.status());
            }
            if ((requestedStatus == OrderStatus.READY_FOR_JOB_CARD || requestedStatus == OrderStatus.IN_PRODUCTION)
                    && (order.getDesignRevisionId() == null
                    || !designRevisionPort.isApprovedCurrentRevision(order.getDesignRevisionId()))) {
                throw new BusinessRuleException("A current approved engineering design revision is required before production release");
            }
            order.setStatus(requestedStatus);
        }

        order.setAreaM2(calculateAreaM2(order.getWidthMm(), order.getHeightMm(), order.getQuantity()));

        ProductionOrderEntity saved = orderRepository.saveAndFlush(order);
        syncChangePublisher.publishUpsert("production_order", saved.getId().toString(), saved.getVersion());
        return enrichOrder(saved);
    }

    @Transactional
    public void deleteOrder(UUID orderId) {
        ProductionOrderEntity order = orderRepository.findByIdAndTenantId(orderId, TenantContext.currentOrDefault())
                .filter(o -> o.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        if (jobCardRepository.findByProductionOrderId(order.getId()).isPresent()) {
            throw new BusinessRuleException("Cannot delete an order that already has a job card");
        }
        order.setStatus(OrderStatus.CANCELLED);
        order.setDeletedAt(Instant.now());
        ProductionOrderEntity saved = orderRepository.saveAndFlush(order);
        syncChangePublisher.publishDelete("production_order", saved.getId().toString(), saved.getVersion());
    }

    @Transactional
    public JobCardResponse generateJobCard(UUID orderId) {
        ProductionOrderEntity order = orderRepository.findByIdAndTenantId(orderId, TenantContext.currentOrDefault())
                .filter(o -> o.getDeletedAt() == null)
                .orElseThrow(() -> new BusinessRuleException("Order not found"));

        if (order.getStatus() != OrderStatus.READY_FOR_JOB_CARD && order.getStatus() != OrderStatus.DRAFT) {
            throw new BusinessRuleException("Order must be in DRAFT or READY_FOR_JOB_CARD status");
        }
        if (order.getDesignRevisionId() == null
                || !designRevisionPort.isApprovedCurrentRevision(order.getDesignRevisionId())) {
            throw new BusinessRuleException("A current approved engineering design revision is required before production release");
        }

        if (jobCardRepository.findByProductionOrderId(orderId).isPresent()) {
            throw new BusinessRuleException("Job card already exists for this order");
        }

        ProductEntity product = productRepository.findByIdAndTenantId(order.getProductId(), order.getTenantId()).orElse(null);
        int litesPerUnit = product != null && product.getLitesPerUnit() != null ? product.getLitesPerUnit() : 2;

        JobCardEntity jobCard = new JobCardEntity();
        jobCard.setJobCardNo(generateJobCardNo());
        if (entitlementPort != null) {
            // Active-job quota: only counts OPEN/IN_PRODUCTION cards, so
            // completing a job releases capacity automatically.
            entitlementPort.consumeQuota(order.getTenantId(), "PRODUCTION_ACTIVE_JOBS",
                    "job-card:" + jobCard.getJobCardNo(), "JOB_CARD");
        }
        jobCard.setProductionOrderId(order.getId());
        jobCard.setQrToken(UUID.randomUUID());
        int ttlHours = (properties != null && properties.getQrTokenTtlHours() > 0) ? properties.getQrTokenTtlHours() : 72;
        jobCard.setQrExpiresAt(Instant.now().plus(ttlHours, java.time.temporal.ChronoUnit.HOURS));
        jobCard.setStatus(JobCardStatus.OPEN);
        JobCardEntity savedJobCard = jobCardRepository.saveAndFlush(jobCard);

        List<Map<String, Object>> stages = new ArrayList<>(
                (product != null && product.getRoutingStages() != null && !product.getRoutingStages().isEmpty())
                        ? product.getRoutingStages()
                        : defaultRoutingStages(product != null ? product.getProductType() : null)
        );

        stages.sort(Comparator.comparingInt(s -> ((Number) s.get("sequence")).intValue()));

        for (Map<String, Object> routingStage : stages) {
            Object seqObj = routingStage.get("sequence");
            int seq = seqObj instanceof Number n ? n.intValue() : Integer.parseInt(String.valueOf(seqObj));
            StageEnum stage = StageEnum.valueOf(String.valueOf(routingStage.get("stage")).trim().toUpperCase());
            String wcCode = String.valueOf(routingStage.get("work_center_code"));
            String unit = routingStage.get("qty_type") != null ? String.valueOf(routingStage.get("qty_type")) : "UNIT";
            int plannedQty = "LITE".equalsIgnoreCase(unit) ? order.getQuantity() * litesPerUnit : order.getQuantity();

            WorkCenterEntity wc = workCenterRepository.findByCode(wcCode)
                    .orElseThrow(() -> new BusinessRuleException("Work center " + wcCode + " not found"));

            RoutingStepEntity step = new RoutingStepEntity();
            step.setJobCardId(savedJobCard.getId());
            step.setSequence(seq);
            step.setStage(stage);
            step.setWorkCenterId(wc.getId());
            step.setPlannedQty(BigDecimal.valueOf(plannedQty));
            step.setQtyUnit(unit);
            step.setStatus(RoutingStepStatus.NOT_STARTED);
            RoutingStepEntity savedStep = routingStepRepository.saveAndFlush(step);
            syncChangePublisher.publishUpsert("routing_step", savedStep.getId().toString(), savedStep.getVersion());
        }

        order.setStatus(OrderStatus.IN_PRODUCTION);
        ProductionOrderEntity updatedOrder = orderRepository.saveAndFlush(order);

        syncChangePublisher.publishUpsert("job_card", savedJobCard.getId().toString(), savedJobCard.getVersion());
        syncChangePublisher.publishUpsert("production_order", updatedOrder.getId().toString(), updatedOrder.getVersion());

        notificationService.notifyRoles(
                List.of(UserRole.OPERATOR, UserRole.MANAGER),
                "Job Card Released",
                "Job Card " + savedJobCard.getJobCardNo() + " is ready for cutting",
                "WORKFLOW",
                "job_card",
                savedJobCard.getId().toString(),
                "/workflows/" + savedJobCard.getId()
        );

        return new JobCardResponse(
                savedJobCard.getId(),
                savedJobCard.getJobCardNo(),
                savedJobCard.getProductionOrderId(),
                savedJobCard.getQrToken(),
                savedJobCard.getStatus().name(),
                savedJobCard.getCreatedAt(),
                savedJobCard.getClosedAt(),
                savedJobCard.getQrExpiresAt(),
                savedJobCard.getVersion()
        );
    }

    public ProductionOrderResponse enrichOrder(ProductionOrderEntity order) {
        UUID tenantId = order.getTenantId();
        CustomerEntity customer = customerRepository.findByIdAndTenantId(order.getCustomerId(), tenantId).orElse(null);
        ProjectEntity project = order.getProjectId() != null
                ? projectRepository.findByIdAndTenantId(order.getProjectId(), tenantId).orElse(null)
                : null;
        ProductEntity product = productRepository.findByIdAndTenantId(order.getProductId(), tenantId).orElse(null);
        JobCardEntity jc = jobCardRepository.findByProductionOrderId(order.getId()).orElse(null);
        return toResponse(order, customer, project, product, jc);
    }

    /**
     * Batch-enriches a page of orders to avoid N+1 lookup queries in list endpoints.
     */
    public List<ProductionOrderResponse> enrichOrders(List<ProductionOrderEntity> orders) {
        if (orders.isEmpty()) {
            return List.of();
        }
        Set<UUID> customerIds = new HashSet<>();
        Set<UUID> projectIds = new HashSet<>();
        Set<UUID> productIds = new HashSet<>();
        List<UUID> orderIds = new ArrayList<>(orders.size());

        for (ProductionOrderEntity order : orders) {
            customerIds.add(order.getCustomerId());
            if (order.getProjectId() != null) projectIds.add(order.getProjectId());
            productIds.add(order.getProductId());
            orderIds.add(order.getId());
        }

        UUID tenantId = TenantContext.currentOrDefault();
        Map<UUID, CustomerEntity> customers = customerRepository.findAllByTenantIdAndIdIn(tenantId, customerIds).stream()
                .collect(Collectors.toMap(CustomerEntity::getId, Function.identity()));
        Map<UUID, ProjectEntity> projects = projectIds.isEmpty() ? Map.of()
                : projectRepository.findAllByTenantIdAndIdIn(tenantId, projectIds).stream()
                        .collect(Collectors.toMap(ProjectEntity::getId, Function.identity()));
        Map<UUID, ProductEntity> products = productRepository.findAllByTenantIdAndIdIn(tenantId, productIds).stream()
                .collect(Collectors.toMap(ProductEntity::getId, Function.identity()));
        Map<UUID, JobCardEntity> jobCards = jobCardRepository.findByProductionOrderIdIn(orderIds).stream()
                .collect(Collectors.toMap(JobCardEntity::getProductionOrderId, Function.identity(), (a, b) -> a));

        return orders.stream()
                .map(o -> toResponse(
                        o,
                        customers.get(o.getCustomerId()),
                        o.getProjectId() != null ? projects.get(o.getProjectId()) : null,
                        products.get(o.getProductId()),
                        jobCards.get(o.getId())
                ))
                .toList();
    }

    private ProductionOrderResponse toResponse(
            ProductionOrderEntity order,
            CustomerEntity customer,
            ProjectEntity project,
            ProductEntity product,
            JobCardEntity jc
    ) {
        return new ProductionOrderResponse(
                order.getId(),
                order.getOrderNo(),
                order.getCustomerId(),
                order.getProjectId(),
                order.getProductId(),
                order.getGlassSpec(),
                order.getWidthMm(),
                order.getHeightMm(),
                order.getQuantity(),
                order.getAreaM2(),
                order.getDeliveryDate(),
                order.getDrawingRef(),
                order.getInstructions(),
                order.getStatus().name(),
                order.getCreatedBy(),
                order.getCreatedAt(),
                order.getVersion(),
                customer != null ? customer.getName() : null,
                project != null ? project.getName() : null,
                product != null ? product.getName() : null,
                product != null ? product.getCode() : null,
                product != null ? product.getLitesPerUnit() : 2,
                jc != null ? jc.getJobCardNo() : null,
                jc != null ? jc.getId() : null,
                order.getDesignRevisionId()
        );
    }

    private static BigDecimal calculateAreaM2(BigDecimal widthMm, BigDecimal heightMm, int quantity) {
        return widthMm
                .multiply(heightMm)
                .divide(ONE_MILLION, 6, RoundingMode.HALF_UP)
                .multiply(BigDecimal.valueOf(quantity))
                .setScale(3, RoundingMode.HALF_UP);
    }

    private String generateOrderNo() {
        String prefix = "MO-" + Year.now().getValue() + "-";
        List<ProductionOrderEntity> existing = orderRepository.findByOrderNoStartingWithOrderByOrderNoDesc(prefix);
        return formatNextSequenceCode(prefix, existing.stream().map(ProductionOrderEntity::getOrderNo).toList());
    }

    private String generateJobCardNo() {
        String prefix = "JC-" + Year.now().getValue() + "-";
        List<JobCardEntity> existing = jobCardRepository.findByJobCardNoStartingWithOrderByJobCardNoDesc(prefix);
        return formatNextSequenceCode(prefix, existing.stream().map(JobCardEntity::getJobCardNo).toList());
    }

    private static String formatNextSequenceCode(String prefix, List<String> existingCodes) {
        int maxNum = 0;
        for (String code : existingCodes) {
            if (code == null || code.isBlank()) continue;
            String[] parts = code.split("-");
            try {
                int num = Integer.parseInt(parts[parts.length - 1]);
                if (num > maxNum) maxNum = num;
            } catch (NumberFormatException ignored) {
                // Ignore legacy non-numeric suffixes
            }
        }
        return String.format("%s%04d", prefix, maxNum + 1);
    }

    public List<Map<String, Object>> defaultRoutingStages(String productType) {
        if (productType == null || productType.isBlank()) {
            return defaultRoutingStages();
        }
        String type = productType.trim().toUpperCase();
        if (type.contains("TEMPER") || type.contains("TOUGH")) {
            return List.of(
                    Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                    Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                    Map.of("sequence", 3, "stage", "TEMPERING", "work_center_code", "WC-TMP-01", "qty_type", "LITE"),
                    Map.of("sequence", 4, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                    Map.of("sequence", 5, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            );
        }
        if (type.contains("LAM")) {
            return List.of(
                    Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                    Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                    Map.of("sequence", 3, "stage", "ASSEMBLY", "work_center_code", "WC-IGU-01", "qty_type", "UNIT"),
                    Map.of("sequence", 4, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                    Map.of("sequence", 5, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            );
        }
        return defaultRoutingStages();
    }

    public List<Map<String, Object>> defaultRoutingStages() {
        return List.of(
                Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                Map.of("sequence", 3, "stage", "TEMPERING", "work_center_code", "WC-TMP-01", "qty_type", "LITE"),
                Map.of("sequence", 4, "stage", "ASSEMBLY", "work_center_code", "WC-IGU-01", "qty_type", "UNIT"),
                Map.of("sequence", 5, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                Map.of("sequence", 6, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
        );
    }
}
