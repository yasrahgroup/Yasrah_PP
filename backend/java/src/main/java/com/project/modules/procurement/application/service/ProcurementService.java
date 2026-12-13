package com.project.modules.procurement.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.authorization.api.Permission;
import com.project.modules.authorization.application.service.PermissionService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.procurement.api.ProcurementFacade;
import com.project.modules.procurement.application.dto.ProcurementDtos.*;
import com.project.modules.procurement.domain.event.ProcurementGoodsAcceptedEvent;
import com.project.modules.procurement.domain.event.PurchaseOrderApprovedEvent;
import com.project.modules.procurement.domain.event.PurchaseOrderReceivedEvent;
import com.project.modules.procurement.domain.event.SupplierInvoiceApprovedEvent;
import com.project.modules.procurement.domain.model.*;
import com.project.modules.procurement.domain.service.PurchaseOrderDomainService;
import com.project.modules.procurement.domain.service.PurchaseRequisitionDomainService;
import com.project.modules.procurement.infrastructure.repository.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ProcurementService implements ProcurementFacade {

    public static final String FEATURE_KEY = "PROCUREMENT";

    private final SupplierRepository supplierRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final PurchaseRequisitionRepository requisitionRepository;
    private final SupplierQuotationRepository quotationRepository;
    private final GoodsReceiptNoteRepository grnRepository;
    private final IncomingInspectionRepository inspectionRepository;
    private final SupplierInvoiceRepository invoiceRepository;
    private final PurchaseReturnRepository returnRepository;
    private final WarehouseRepository warehouseRepository;
    private final PurchaseOrderDomainService poDomainService;
    private final PurchaseRequisitionDomainService prDomainService;
    private final ProcurementNumberGenerator numberGenerator;
    private final FeatureAccessService featureAccessService;
    private final PermissionService permissionService;
    private final SecurityAuditService auditService;
    private final ApplicationEventPublisher eventPublisher;
    private final com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort;

    public ProcurementService(
            SupplierRepository supplierRepository,
            PurchaseOrderRepository purchaseOrderRepository,
            PurchaseRequisitionRepository requisitionRepository,
            SupplierQuotationRepository quotationRepository,
            GoodsReceiptNoteRepository grnRepository,
            IncomingInspectionRepository inspectionRepository,
            SupplierInvoiceRepository invoiceRepository,
            PurchaseReturnRepository returnRepository,
            WarehouseRepository warehouseRepository,
            PurchaseOrderDomainService poDomainService,
            PurchaseRequisitionDomainService prDomainService,
            ProcurementNumberGenerator numberGenerator,
            FeatureAccessService featureAccessService,
            PermissionService permissionService,
            SecurityAuditService auditService,
            ApplicationEventPublisher eventPublisher,
            org.springframework.beans.factory.ObjectProvider<com.project.modules.subscriptionmanagement.api.EntitlementPort> entitlementPortProvider
    ) {
        this.supplierRepository = supplierRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.requisitionRepository = requisitionRepository;
        this.quotationRepository = quotationRepository;
        this.grnRepository = grnRepository;
        this.inspectionRepository = inspectionRepository;
        this.invoiceRepository = invoiceRepository;
        this.returnRepository = returnRepository;
        this.warehouseRepository = warehouseRepository;
        this.poDomainService = poDomainService;
        this.prDomainService = prDomainService;
        this.numberGenerator = numberGenerator;
        this.featureAccessService = featureAccessService;
        this.permissionService = permissionService;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
        this.entitlementPort = entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null;
    }

    // ============ SUMMARY ============

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getProcurementSummary() {
        ensureFeatureEnabled();
        UUID tenantId = TenantContext.currentOrDefault();
        long activeSuppliers = supplierRepository.countByTenantIdAndActiveTrueAndDeletedAtIsNull(tenantId);
        long openPurchaseOrders = purchaseOrderRepository.countByTenantIdAndStatusIn(
                tenantId,
                List.of(PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.SUBMITTED, PurchaseOrderStatus.APPROVED)
        );
        long pendingRequisitions = requisitionRepository.countByTenantIdAndStatusIn(
                tenantId,
                List.of(PurchaseRequisitionStatus.DRAFT, PurchaseRequisitionStatus.SUBMITTED)
        );
        long pendingGrns = grnRepository.findByTenantIdAndStatusIn(tenantId,
                List.of(GRNStatus.RECEIVED, GRNStatus.INSPECTION_PENDING)).size();
        long pendingInvoices = invoiceRepository.countByTenantIdAndMatchStatus(tenantId, InvoiceMatchStatus.UNMATCHED);
        return Map.of(
                "tenant_id", tenantId,
                "active_suppliers", activeSuppliers,
                "open_purchase_orders", openPurchaseOrders,
                "pending_requisitions", pendingRequisitions,
                "pending_goods_receipts", pendingGrns,
                "unmatched_invoices", pendingInvoices
        );
    }

    // ============ SUPPLIER ============

    @Transactional(readOnly = true)
    public List<SupplierResponse> listSuppliers(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return supplierRepository.findAllByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId)
                .stream()
                .map(this::toSupplierResponse)
                .toList();
    }

    @Transactional
    public SupplierResponse createSupplier(SupplierCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        String normalizedCode = req.code().trim().toUpperCase();

        if (supplierRepository.existsByTenantIdAndCodeAndDeletedAtIsNull(tenantId, normalizedCode)) {
            throw new ConflictException("Supplier code already exists for tenant: " + normalizedCode);
        }

        SupplierEntity entity = new SupplierEntity();
        entity.setTenantId(tenantId);
        entity.setCode(normalizedCode);
        entity.setName(req.name().trim());
        entity.setContactEmail(req.contactEmail() != null ? req.contactEmail().trim() : null);
        entity.setPhone(req.phone() != null ? req.phone().trim() : null);
        if (req.paymentTerms() != null && !req.paymentTerms().isBlank()) {
            entity.setPaymentTerms(req.paymentTerms().trim());
        }

        SupplierEntity saved = supplierRepository.save(entity);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_SUPPLIER_CREATED",
                null,
                Map.of("supplier_id", saved.getId().toString(), "tenant_id", tenantId.toString())
        );
        return toSupplierResponse(saved);
    }

    // ============ PURCHASE REQUISITION ============

    @Transactional(readOnly = true)
    public List<PurchaseRequisitionResponse> listPurchaseRequisitions(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return requisitionRepository.findAllByTenantIdAndDeletedAtIsNullOrderByCreatedAtDesc(tenantId)
                .stream()
                .map(this::toPurchaseRequisitionResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<PurchaseRequisitionResponse> getPurchaseRequisition(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return requisitionRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
                .map(this::toPurchaseRequisitionResponse);
    }

    @Transactional
    public PurchaseRequisitionResponse createPurchaseRequisition(PurchaseRequisitionCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        PurchaseRequisitionEntity pr = new PurchaseRequisitionEntity();
        pr.setTenantId(tenantId);
        pr.setPrNumber(numberGenerator.nextPrNumber());
        pr.setRequestedBy(req.requestedBy());
        if (req.department() != null && !req.department().isBlank()) {
            pr.setDepartment(req.department().trim());
        }
        pr.setPriority(req.priority());
        pr.setRequiredDate(req.requiredDate());
        pr.setNotes(req.notes());

        for (int i = 0; i < req.items().size(); i++) {
            PurchaseRequisitionItemRequest itemReq = req.items().get(i);
            PurchaseRequisitionItemEntity item = new PurchaseRequisitionItemEntity();
            item.setMaterialCode(itemReq.materialCode().trim().toUpperCase());
            item.setDescription(itemReq.description().trim());
            item.setUnitOfMeasure(itemReq.unitOfMeasure().trim().toUpperCase());
            item.setRequestedQty(itemReq.requestedQty());
            if (itemReq.estimatedUnitPrice() != null) {
                item.setEstimatedUnitPrice(itemReq.estimatedUnitPrice());
            }
            item.setNotes(itemReq.notes());
            item.setLineNumber(i + 1);
            pr.addItem(item);
        }

        PurchaseRequisitionEntity saved = requisitionRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_REQUISITION_CREATED",
                null,
                Map.of("requisition_id", saved.getId().toString(), "pr_number", saved.getPrNumber(), "tenant_id", tenantId.toString())
        );
        return toPurchaseRequisitionResponse(saved);
    }

    @Transactional
    public PurchaseRequisitionResponse submitPurchaseRequisition(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseRequisitionEntity pr = getTenantRequisition(id);
        prDomainService.submit(pr);
        PurchaseRequisitionEntity saved = requisitionRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_REQUISITION_SUBMITTED",
                null,
                Map.of("requisition_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseRequisitionResponse(saved);
    }

    @Transactional
    public PurchaseRequisitionResponse approvePurchaseRequisition(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseRequisitionEntity pr = getTenantRequisition(id);
        if (pr.getRequestedBy() != null && pr.getRequestedBy().equals(principal.getId())) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Segregation of Duties violation: requisitioner cannot approve their own purchase requisition");
        }
        prDomainService.approve(pr, principal.getId());
        PurchaseRequisitionEntity saved = requisitionRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_REQUISITION_APPROVED",
                null,
                Map.of("requisition_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseRequisitionResponse(saved);
    }

    @Transactional
    public PurchaseRequisitionResponse rejectPurchaseRequisition(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseRequisitionEntity pr = getTenantRequisition(id);
        prDomainService.reject(pr);
        PurchaseRequisitionEntity saved = requisitionRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_REQUISITION_REJECTED",
                null,
                Map.of("requisition_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseRequisitionResponse(saved);
    }

    @Transactional
    public PurchaseRequisitionResponse cancelPurchaseRequisition(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseRequisitionEntity pr = getTenantRequisition(id);
        prDomainService.cancel(pr);
        PurchaseRequisitionEntity saved = requisitionRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_REQUISITION_CANCELLED",
                null,
                Map.of("requisition_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseRequisitionResponse(saved);
    }

    // ============ SUPPLIER QUOTATION ============

    @Transactional(readOnly = true)
    public List<SupplierQuotationResponse> listSupplierQuotations(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return quotationRepository.findAllByTenantIdAndDeletedAtIsNullOrderByReceivedAtDesc(tenantId)
                .stream()
                .map(this::toSupplierQuotationResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SupplierQuotationResponse> getQuotationsForRequisition(UUID requisitionId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return quotationRepository.findByRequisitionId(requisitionId)
                .stream()
                .filter(q -> q.getTenantId().equals(tenantId) && q.getDeletedAt() == null)
                .map(this::toSupplierQuotationResponse)
                .toList();
    }

    @Transactional
    public SupplierQuotationResponse createSupplierQuotation(SupplierQuotationCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        SupplierEntity supplier = supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.supplierId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found: " + req.supplierId()));
        if (!supplier.isActive()) {
            throw new BusinessRuleException("SUPPLIER_INACTIVE", "Cannot create quotation for inactive supplier");
        }

        if (req.requisitionId() != null) {
            requisitionRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.requisitionId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Requisition not found: " + req.requisitionId()));
        }

        SupplierQuotationEntity quotation = new SupplierQuotationEntity();
        quotation.setTenantId(tenantId);
        quotation.setQuotationNumber(numberGenerator.nextQuotationNumber());
        quotation.setSupplierId(supplier.getId());
        quotation.setRequisitionId(req.requisitionId());
        quotation.setCurrencyCode(req.currencyCode().trim().toUpperCase());
        quotation.setValidUntil(req.validUntil());
        quotation.setTermsConditions(req.termsConditions());

        BigDecimal total = BigDecimal.ZERO;
        for (int i = 0; i < req.items().size(); i++) {
            SupplierQuotationItemRequest itemReq = req.items().get(i);
            SupplierQuotationItemEntity item = new SupplierQuotationItemEntity();
            item.setMaterialCode(itemReq.materialCode().trim().toUpperCase());
            item.setDescription(itemReq.description().trim());
            item.setUnitOfMeasure(itemReq.unitOfMeasure().trim().toUpperCase());
            item.setQuotedQty(itemReq.quotedQty());
            item.setUnitPrice(itemReq.unitPrice());
            item.setLeadTimeDays(itemReq.leadTimeDays());
            item.setLineNumber(i + 1);
            quotation.addItem(item);
            total = total.add(itemReq.quotedQty().multiply(itemReq.unitPrice()));
        }
        quotation.setTotalAmount(total.setScale(2, RoundingMode.HALF_UP));

        SupplierQuotationEntity saved = quotationRepository.save(quotation);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_QUOTATION_CREATED",
                null,
                Map.of("quotation_id", saved.getId().toString(), "quotation_number", saved.getQuotationNumber(), "tenant_id", tenantId.toString())
        );
        return toSupplierQuotationResponse(saved);
    }

    @Transactional
    public SupplierQuotationResponse reviewSupplierQuotation(UUID id, SupplierQuotationStatus newStatus, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        SupplierQuotationEntity quotation = quotationRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found: " + id));

        quotation.setStatus(newStatus);
        quotation.setReviewedBy(principal.getId());
        quotation.setReviewedAt(Instant.now());

        SupplierQuotationEntity saved = quotationRepository.save(quotation);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_QUOTATION_STATUS_CHANGED",
                null,
                Map.of("quotation_id", saved.getId().toString(), "new_status", newStatus.name(), "tenant_id", tenantId.toString())
        );
        return toSupplierQuotationResponse(saved);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> compareQuotationsForRequisition(UUID requisitionId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        PurchaseRequisitionEntity pr = requisitionRepository.findByIdAndTenantIdAndDeletedAtIsNull(requisitionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Requisition not found: " + requisitionId));
        List<SupplierQuotationResponse> quotes = quotationRepository.findByRequisitionId(requisitionId).stream()
                .filter(q -> tenantId.equals(q.getTenantId()) && q.getDeletedAt() == null)
                .sorted(java.util.Comparator.comparing(
                        q -> q.getTotalAmount() != null ? q.getTotalAmount() : BigDecimal.ZERO))
                .map(this::toSupplierQuotationResponse)
                .toList();
        UUID lowestQuoteId = quotes.isEmpty() ? null : quotes.get(0).id();
        Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("requisition_id", pr.getId());
        result.put("pr_number", pr.getPrNumber());
        result.put("quotation_count", quotes.size());
        result.put("recommended_quotation_id", lowestQuoteId);
        result.put("quotations", quotes);
        return result;
    }

    @Transactional
    public SupplierQuotationResponse awardSupplierQuotation(UUID id, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        SupplierQuotationEntity winner = quotationRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found: " + id));
        if (winner.getStatus() == SupplierQuotationStatus.REJECTED || winner.getStatus() == SupplierQuotationStatus.EXPIRED) {
            throw new BusinessRuleException("QUOTATION_NOT_AWARDABLE", "Cannot award a rejected or expired quotation");
        }
        Instant now = Instant.now();
        winner.setStatus(SupplierQuotationStatus.ACCEPTED);
        winner.setReviewedBy(principal.getId());
        winner.setReviewedAt(now);
        SupplierQuotationEntity saved = quotationRepository.save(winner);

        if (winner.getRequisitionId() != null) {
            for (SupplierQuotationEntity other : quotationRepository.findByRequisitionId(winner.getRequisitionId())) {
                if (tenantId.equals(other.getTenantId())
                        && other.getDeletedAt() == null
                        && !other.getId().equals(winner.getId())
                        && (other.getStatus() == SupplierQuotationStatus.RECEIVED || other.getStatus() == SupplierQuotationStatus.UNDER_REVIEW)) {
                    other.setStatus(SupplierQuotationStatus.REJECTED);
                    other.setReviewedBy(principal.getId());
                    other.setReviewedAt(now);
                    quotationRepository.save(other);
                }
            }
        }
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_QUOTATION_AWARDED",
                null,
                Map.of("quotation_id", saved.getId().toString(), "tenant_id", tenantId.toString())
        );
        return toSupplierQuotationResponse(saved);
    }

    // ============ PURCHASE ORDER (existing) ============

    @Transactional(readOnly = true)
    public List<PurchaseOrderResponse> listPurchaseOrders(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return purchaseOrderRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId)
                .stream()
                .map(this::toPurchaseOrderResponse)
                .toList();
    }

    @Transactional
    public PurchaseOrderResponse createPurchaseOrder(PurchaseOrderCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        SupplierEntity supplier = supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.supplierId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found: " + req.supplierId()));
        if (!supplier.isActive()) {
            throw new BusinessRuleException("SUPPLIER_INACTIVE", "Cannot create purchase order for inactive supplier");
        }

        PurchaseOrderEntity po = new PurchaseOrderEntity();
        po.setTenantId(tenantId);
        po.setPoNumber(numberGenerator.nextPoNumber());
        po.setSupplierId(supplier.getId());
        if (req.branchCode() != null && !req.branchCode().isBlank()) {
            po.setBranchCode(req.branchCode().trim().toUpperCase());
        }
        if (req.currencyCode() != null && !req.currencyCode().isBlank()) {
            po.setCurrencyCode(req.currencyCode().trim().toUpperCase());
        }
        po.setExpectedDeliveryDate(req.expectedDeliveryDate());
        po.setNotes(req.notes());
        po.setCreatedBy(principal.getId());

        for (PurchaseOrderItemRequest itemReq : req.items()) {
            PurchaseOrderItemEntity item = new PurchaseOrderItemEntity();
            item.setMaterialCode(itemReq.materialCode().trim().toUpperCase());
            item.setDescription(itemReq.description().trim());
            item.setUnitOfMeasure(itemReq.unitOfMeasure().trim().toUpperCase());
            item.setOrderedQty(itemReq.orderedQty());
            item.setUnitPrice(itemReq.unitPrice());
            po.addItem(item);
        }
        po.setTotalAmount(poDomainService.calculateTotalAmount(po.getItems()));

        PurchaseOrderEntity saved = purchaseOrderRepository.save(po);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_PURCHASE_ORDER_CREATED",
                null,
                Map.of("po_id", saved.getId().toString(), "po_number", saved.getPoNumber(), "tenant_id", tenantId.toString())
        );
        return toPurchaseOrderResponse(saved);
    }

    @Transactional
    public PurchaseOrderResponse submitPurchaseOrder(UUID purchaseOrderId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseOrderEntity po = getTenantPo(purchaseOrderId);
        poDomainService.submit(po);
        PurchaseOrderEntity saved = purchaseOrderRepository.save(po);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_PURCHASE_ORDER_SUBMITTED",
                null,
                Map.of("po_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseOrderResponse(saved);
    }

    @Transactional
    public PurchaseOrderResponse approvePurchaseOrder(UUID purchaseOrderId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseOrderEntity po = getTenantPo(purchaseOrderId);
        if (po.getCreatedBy() != null && po.getCreatedBy().equals(principal.getId())) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Segregation of Duties violation: purchase order creator cannot approve their own purchase order");
        }
        poDomainService.approve(po, principal.getId());
        PurchaseOrderEntity saved = purchaseOrderRepository.save(po);

        eventPublisher.publishEvent(new PurchaseOrderApprovedEvent(
                saved.getId(),
                saved.getTenantId(),
                saved.getPoNumber(),
                saved.getSupplierId(),
                saved.getBranchCode(),
                saved.getTotalAmount(),
                principal.getId(),
                Instant.now()
        ));
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_PURCHASE_ORDER_APPROVED",
                null,
                Map.of("po_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseOrderResponse(saved);
    }

    @Transactional
    public PurchaseOrderResponse receivePurchaseOrder(UUID purchaseOrderId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseOrderEntity po = getTenantPo(purchaseOrderId);
        poDomainService.markReceived(po);
        PurchaseOrderEntity saved = purchaseOrderRepository.save(po);

        eventPublisher.publishEvent(new PurchaseOrderReceivedEvent(
                saved.getId(),
                saved.getTenantId(),
                saved.getPoNumber(),
                saved.getSupplierId(),
                saved.getBranchCode(),
                Instant.now()
        ));
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_PURCHASE_ORDER_RECEIVED",
                null,
                Map.of("po_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseOrderResponse(saved);
    }

    @Transactional
    public PurchaseOrderResponse cancelPurchaseOrder(UUID purchaseOrderId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        PurchaseOrderEntity po = getTenantPo(purchaseOrderId);
        poDomainService.cancel(po);
        PurchaseOrderEntity saved = purchaseOrderRepository.save(po);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_PURCHASE_ORDER_CANCELLED",
                null,
                Map.of("po_id", saved.getId().toString(), "tenant_id", TenantContext.currentOrDefault().toString())
        );
        return toPurchaseOrderResponse(saved);
    }

    // ============ GOODS RECEIPT NOTE ============

    @Transactional(readOnly = true)
    public List<GRNResponse> listGoodsReceiptNotes(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return grnRepository.findAllByTenantIdOrderByReceivedAtDesc(tenantId)
                .stream()
                .map(this::toGRNResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GRNResponse> getGrnsForPurchaseOrder(UUID purchaseOrderId, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return grnRepository.findByPurchaseOrderId(purchaseOrderId)
                .stream()
                .filter(g -> g.getTenantId().equals(tenantId))
                .map(this::toGRNResponse)
                .toList();
    }

    @Transactional
    public GRNResponse createGoodsReceiptNote(GRNCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        PurchaseOrderEntity po = purchaseOrderRepository.findByIdAndTenantId(req.purchaseOrderId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found: " + req.purchaseOrderId()));
        if (po.getStatus() != PurchaseOrderStatus.APPROVED) {
            throw new BusinessRuleException("PO_NOT_APPROVED", "Cannot create GRN for purchase order not in APPROVED status");
        }

        SupplierEntity supplier = supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.supplierId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found: " + req.supplierId()));

        UUID warehouseId = req.warehouseId();
        if (warehouseId == null) {
            Optional<WarehouseEntity> defaultWh = warehouseRepository.findByTenantIdAndIsDefaultTrueAndActiveTrueAndDeletedAtIsNull(tenantId);
            warehouseId = defaultWh.map(WarehouseEntity::getId).orElse(null);
        } else {
            final UUID requestedWarehouseId = warehouseId;
            warehouseRepository.findByIdAndTenantIdAndDeletedAtIsNull(requestedWarehouseId, tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Warehouse not found: " + requestedWarehouseId));
        }

        GoodsReceiptNoteEntity grn = new GoodsReceiptNoteEntity();
        grn.setTenantId(tenantId);
        grn.setGrnNumber(numberGenerator.nextGrnNumber());
        grn.setPurchaseOrderId(po.getId());
        grn.setSupplierId(supplier.getId());
        grn.setWarehouseId(warehouseId);
        grn.setReceivedBy(req.receivedBy());
        grn.setCarrier(req.carrier());
        grn.setDeliveryNoteRef(req.deliveryNoteRef());
        grn.setNotes(req.notes());
        grn.setStatus(GRNStatus.INSPECTION_PENDING);

        for (GRNItemRequest itemReq : req.items()) {
            GRNItemEntity item = new GRNItemEntity();
            item.setPurchaseOrderItemId(itemReq.purchaseOrderItemId());
            item.setMaterialCode(itemReq.materialCode().trim().toUpperCase());
            item.setReceivedQty(itemReq.receivedQty());
            item.setAcceptedQty(itemReq.acceptedQty() != null ? itemReq.acceptedQty() : BigDecimal.ZERO);
            item.setRejectedQty(itemReq.rejectedQty() != null ? itemReq.rejectedQty() : BigDecimal.ZERO);
            item.setUnitOfMeasure(itemReq.unitOfMeasure().trim().toUpperCase());
            item.setBatchNo(itemReq.batchNo());
            item.setNotes(itemReq.notes());
            grn.addItem(item);
        }

        GoodsReceiptNoteEntity saved = grnRepository.save(grn);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_GRN_CREATED",
                null,
                Map.of("grn_id", saved.getId().toString(), "grn_number", saved.getGrnNumber(), "tenant_id", tenantId.toString())
        );
        return toGRNResponse(saved);
    }

    @Transactional
    public GRNResponse updateGrnStatus(UUID id, GRNStatus newStatus, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        GoodsReceiptNoteEntity grn = grnRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("GRN not found: " + id));

        grn.setStatus(newStatus);
        GoodsReceiptNoteEntity saved = grnRepository.save(grn);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_GRN_STATUS_CHANGED",
                null,
                Map.of("grn_id", saved.getId().toString(), "new_status", newStatus.name(), "tenant_id", tenantId.toString())
        );
        return toGRNResponse(saved);
    }

    // ============ INCOMING INSPECTION ============

    @Transactional(readOnly = true)
    public List<IncomingInspectionResponse> listIncomingInspections(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return inspectionRepository.findAllByTenantIdOrderByInspectedAtDesc(tenantId)
                .stream()
                .map(this::toIncomingInspectionResponse)
                .toList();
    }

    @Transactional
    public IncomingInspectionResponse createIncomingInspection(IncomingInspectionCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        GoodsReceiptNoteEntity grn = grnRepository.findByIdAndTenantId(req.grnId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("GRN not found: " + req.grnId()));

        IncomingInspectionEntity inspection = new IncomingInspectionEntity();
        inspection.setTenantId(tenantId);
        inspection.setInspectionNumber(numberGenerator.nextInspectionNumber());
        inspection.setGrnId(req.grnId());
        inspection.setGrnItemId(req.grnItemId());
        inspection.setInspectedBy(req.inspectedBy());
        inspection.setSampledQty(req.sampledQty());
        inspection.setPassedQty(req.passedQty() != null ? req.passedQty() : BigDecimal.ZERO);
        inspection.setFailedQty(req.failedQty() != null ? req.failedQty() : BigDecimal.ZERO);
        inspection.setDefectCodes(req.defectCodes());
        inspection.setRemarks(req.remarks());
        inspection.setRequiresRework(req.requiresRework() != null ? req.requiresRework() : false);
        inspection.setStatus(InspectionStatus.IN_PROGRESS);

        IncomingInspectionEntity saved = inspectionRepository.save(inspection);

        // Update GRN status
        grn.setStatus(GRNStatus.INSPECTION_COMPLETE);
        grnRepository.save(grn);

        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_INSPECTION_CREATED",
                null,
                Map.of("inspection_id", saved.getId().toString(), "inspection_number", saved.getInspectionNumber(), "tenant_id", tenantId.toString())
        );
        return toIncomingInspectionResponse(saved);
    }

    @Transactional
    public IncomingInspectionResponse completeIncomingInspection(UUID id, InspectionStatus finalStatus, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        IncomingInspectionEntity inspection = inspectionRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Inspection not found: " + id));

        inspection.setStatus(finalStatus);
        IncomingInspectionEntity saved = inspectionRepository.save(inspection);

        if (finalStatus == InspectionStatus.PASSED || finalStatus == InspectionStatus.CONDITIONAL) {
            grnRepository.findByIdAndTenantId(saved.getGrnId(), tenantId).ifPresent(grn ->
                    grn.getItems().stream()
                            .filter(item -> item.getId().equals(saved.getGrnItemId()))
                            .findFirst()
                            .ifPresent(item -> {
                                BigDecimal qty = saved.getPassedQty() != null && saved.getPassedQty().compareTo(BigDecimal.ZERO) > 0
                                        ? saved.getPassedQty()
                                        : item.getReceivedQty();
                                eventPublisher.publishEvent(new ProcurementGoodsAcceptedEvent(
                                        tenantId,
                                        grn.getId(),
                                        grn.getGrnNumber(),
                                        item.getMaterialCode(),
                                        qty,
                                        item.getBatchNo(),
                                        principal.getId()
                                ));
                            })
            );
        }

        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_INSPECTION_COMPLETED",
                null,
                Map.of("inspection_id", saved.getId().toString(), "final_status", finalStatus.name(), "tenant_id", tenantId.toString())
        );
        return toIncomingInspectionResponse(saved);
    }

    // ============ SUPPLIER INVOICE ============

    @Transactional(readOnly = true)
    public List<SupplierInvoiceResponse> listSupplierInvoices(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return invoiceRepository.findAllByTenantIdOrderByInvoiceDateDesc(tenantId)
                .stream()
                .map(this::toSupplierInvoiceResponse)
                .toList();
    }

    @Transactional
    public SupplierInvoiceResponse createSupplierInvoice(SupplierInvoiceCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        SupplierEntity supplier = supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.supplierId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found: " + req.supplierId()));

        if (req.purchaseOrderId() != null) {
            purchaseOrderRepository.findByIdAndTenantId(req.purchaseOrderId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found: " + req.purchaseOrderId()));
        }
        if (req.grnId() != null) {
            grnRepository.findByIdAndTenantId(req.grnId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("GRN not found: " + req.grnId()));
        }

        SupplierInvoiceEntity invoice = new SupplierInvoiceEntity();
        invoice.setTenantId(tenantId);
        invoice.setInvoiceNumber(req.invoiceNumber().trim().toUpperCase());
        invoice.setSupplierId(supplier.getId());
        invoice.setPurchaseOrderId(req.purchaseOrderId());
        invoice.setGrnId(req.grnId());
        invoice.setInvoiceDate(req.invoiceDate());
        invoice.setDueDate(req.dueDate());
        invoice.setCurrencyCode(req.currencyCode().trim().toUpperCase());
        invoice.setTotalAmount(req.totalAmount());
        invoice.setTaxAmount(req.taxAmount() != null ? req.taxAmount() : BigDecimal.ZERO);
        invoice.setNotes(req.notes());

        // Determine initial match status
        if (req.purchaseOrderId() != null && req.grnId() != null) {
            invoice.setMatchStatus(InvoiceMatchStatus.THREE_WAY_MATCH);
        } else if (req.purchaseOrderId() != null) {
            invoice.setMatchStatus(InvoiceMatchStatus.TWO_WAY_MATCH);
        } else {
            invoice.setMatchStatus(InvoiceMatchStatus.UNMATCHED);
        }

        SupplierInvoiceEntity saved = invoiceRepository.save(invoice);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_INVOICE_CREATED",
                null,
                Map.of("invoice_id", saved.getId().toString(), "invoice_number", saved.getInvoiceNumber(), "tenant_id", tenantId.toString())
        );
        return toSupplierInvoiceResponse(saved);
    }

    @Transactional
    public SupplierInvoiceResponse updateInvoiceStatus(UUID id, SupplierInvoiceStatus newStatus, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        SupplierInvoiceEntity invoice = invoiceRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found: " + id));

        invoice.setStatus(newStatus);
        SupplierInvoiceEntity saved = invoiceRepository.save(invoice);
        if (newStatus == SupplierInvoiceStatus.APPROVED) {
            eventPublisher.publishEvent(new SupplierInvoiceApprovedEvent(
                    tenantId,
                    saved.getId(),
                    saved.getInvoiceNumber(),
                    saved.getSupplierId(),
                    saved.getTotalAmount(),
                    saved.getTaxAmount(),
                    saved.getInvoiceDate(),
                    principal.getId()
            ));
        }
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_INVOICE_STATUS_CHANGED",
                null,
                Map.of("invoice_id", saved.getId().toString(), "new_status", newStatus.name(), "tenant_id", tenantId.toString())
        );
        return toSupplierInvoiceResponse(saved);
    }

    // ============ PURCHASE RETURN ============

    @Transactional(readOnly = true)
    public List<PurchaseReturnResponse> listPurchaseReturns(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return returnRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId)
                .stream()
                .map(this::toPurchaseReturnResponse)
                .toList();
    }

    @Transactional
    public PurchaseReturnResponse createPurchaseReturn(PurchaseReturnCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();

        SupplierEntity supplier = supplierRepository.findByIdAndTenantIdAndDeletedAtIsNull(req.supplierId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Supplier not found: " + req.supplierId()));

        if (req.grnId() != null) {
            grnRepository.findByIdAndTenantId(req.grnId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("GRN not found: " + req.grnId()));
        }
        if (req.purchaseOrderId() != null) {
            purchaseOrderRepository.findByIdAndTenantId(req.purchaseOrderId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found: " + req.purchaseOrderId()));
        }

        PurchaseReturnEntity pr = new PurchaseReturnEntity();
        pr.setTenantId(tenantId);
        pr.setReturnNumber(numberGenerator.nextReturnNumber());
        pr.setSupplierId(supplier.getId());
        pr.setGrnId(req.grnId());
        pr.setPurchaseOrderId(req.purchaseOrderId());
        pr.setReturnType(req.returnType());
        pr.setReturnDate(req.returnDate());
        pr.setExpectedCreditAmount(req.expectedCreditAmount() != null ? req.expectedCreditAmount() : BigDecimal.ZERO);
        pr.setCarrier(req.carrier());
        pr.setTrackingNumber(req.trackingNumber());
        pr.setNotes(req.notes());
        pr.setCreatedBy(req.createdBy());

        BigDecimal expectedCredit = BigDecimal.ZERO;
        for (int i = 0; i < req.items().size(); i++) {
            PurchaseReturnItemRequest itemReq = req.items().get(i);
            PurchaseReturnItemEntity item = new PurchaseReturnItemEntity();
            item.setGrnItemId(itemReq.grnItemId());
            item.setPoItemId(itemReq.poItemId());
            item.setMaterialCode(itemReq.materialCode().trim().toUpperCase());
            item.setDescription(itemReq.description().trim());
            item.setUnitOfMeasure(itemReq.unitOfMeasure().trim().toUpperCase());
            item.setReturnQty(itemReq.returnQty());
            item.setUnitPrice(itemReq.unitPrice());
            item.setReasonCode(itemReq.reasonCode());
            item.setReasonDescription(itemReq.reasonDescription());
            item.setLineNumber(i + 1);
            pr.addItem(item);
            expectedCredit = expectedCredit.add(itemReq.returnQty().multiply(itemReq.unitPrice()));
        }
        pr.setExpectedCreditAmount(expectedCredit.setScale(2, RoundingMode.HALF_UP));

        PurchaseReturnEntity saved = returnRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_RETURN_CREATED",
                null,
                Map.of("return_id", saved.getId().toString(), "return_number", saved.getReturnNumber(), "tenant_id", tenantId.toString())
        );
        return toPurchaseReturnResponse(saved);
    }

    @Transactional
    public PurchaseReturnResponse updateReturnStatus(UUID id, ReturnStatus newStatus, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        PurchaseReturnEntity pr = returnRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase return not found: " + id));

        if (newStatus == ReturnStatus.APPROVED && pr.getStatus() != ReturnStatus.APPROVED) {
            pr.setApprovedBy(principal.getId());
        }

        pr.setStatus(newStatus);
        PurchaseReturnEntity saved = returnRepository.save(pr);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_RETURN_STATUS_CHANGED",
                null,
                Map.of("return_id", saved.getId().toString(), "new_status", newStatus.name(), "tenant_id", tenantId.toString())
        );
        return toPurchaseReturnResponse(saved);
    }

    // ============ WAREHOUSE ============

    @Transactional(readOnly = true)
    public List<WarehouseResponse> listWarehouses(UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_READ);
        UUID tenantId = TenantContext.currentOrDefault();
        return warehouseRepository.findAllByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByIsDefaultDescNameAsc(tenantId)
                .stream()
                .map(this::toWarehouseResponse)
                .toList();
    }

    @Transactional
    public WarehouseResponse createWarehouse(WarehouseCreateRequest req, UserPrincipal principal) {
        ensureFeatureEnabled();
        requirePermission(principal, Permission.PROCUREMENT_WRITE);
        UUID tenantId = TenantContext.currentOrDefault();
        String normalizedCode = req.code().trim().toUpperCase();

        if (warehouseRepository.existsByTenantIdAndCodeAndDeletedAtIsNull(tenantId, normalizedCode)) {
            throw new ConflictException("Warehouse code already exists for tenant: " + normalizedCode);
        }

        if (entitlementPort != null) {
            entitlementPort.consumeQuota(tenantId, "INVENTORY_WAREHOUSES",
                    "inventory-warehouse:" + normalizedCode, "INVENTORY_WAREHOUSE");
        }
        WarehouseEntity warehouse = new WarehouseEntity();
        warehouse.setTenantId(tenantId);
        warehouse.setCode(normalizedCode);
        warehouse.setName(req.name().trim());
        if (req.address() != null && !req.address().isBlank()) {
            warehouse.setAddress(req.address().trim());
        }
        if (req.contactPerson() != null && !req.contactPerson().isBlank()) {
            warehouse.setContactPerson(req.contactPerson().trim());
        }
        if (req.contactPhone() != null && !req.contactPhone().isBlank()) {
            warehouse.setContactPhone(req.contactPhone().trim());
        }
        warehouse.setIsDefault(req.isDefault() != null ? req.isDefault() : false);

        // If this is set as default, unset other defaults
        if (warehouse.getIsDefault()) {
            List<WarehouseEntity> others = warehouseRepository.findAllByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByIsDefaultDescNameAsc(tenantId);
            for (WarehouseEntity other : others) {
                if (other.getIsDefault()) {
                    other.setIsDefault(false);
                    warehouseRepository.save(other);
                }
            }
        }

        WarehouseEntity saved = warehouseRepository.save(warehouse);
        auditService.recordEvent(
                principal.getId(),
                principal.getUsername(),
                "PROCUREMENT_WAREHOUSE_CREATED",
                null,
                Map.of("warehouse_id", saved.getId().toString(), "warehouse_code", saved.getCode(), "tenant_id", tenantId.toString())
        );
        return toWarehouseResponse(saved);
    }

    // ============ HELPER METHODS ============

    private PurchaseRequisitionEntity getTenantRequisition(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        return requisitionRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase requisition not found: " + id));
    }

    private PurchaseOrderEntity getTenantPo(UUID purchaseOrderId) {
        UUID tenantId = TenantContext.currentOrDefault();
        return purchaseOrderRepository.findByIdAndTenantId(purchaseOrderId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order not found: " + purchaseOrderId));
    }

    private void ensureFeatureEnabled() {
        if (!featureAccessService.isEnabled(FEATURE_KEY)) {
            throw new BusinessRuleException("FEATURE_DISABLED", "Procurement module is disabled for this tenant");
        }
    }

    private void requirePermission(UserPrincipal principal, Permission permission) {
        if (principal == null || !permissionService.hasPermission(principal.getRole(), permission)) {
            throw new AccessDeniedException("Missing required permission: " + permission.name());
        }
    }

    // ============ MAPPERS ============

    private SupplierResponse toSupplierResponse(SupplierEntity e) {
        return new SupplierResponse(
                e.getId(),
                e.getTenantId(),
                e.getCode(),
                e.getName(),
                e.getContactEmail(),
                e.getPhone(),
                e.getPaymentTerms(),
                e.isActive(),
                e.getVersion(),
                e.getCreatedAt()
        );
    }

    private PurchaseRequisitionResponse toPurchaseRequisitionResponse(PurchaseRequisitionEntity e) {
        List<PurchaseRequisitionItemResponse> itemDtos = e.getItems().stream()
                .map(i -> new PurchaseRequisitionItemResponse(
                        i.getId(),
                        i.getMaterialCode(),
                        i.getDescription(),
                        i.getUnitOfMeasure(),
                        i.getRequestedQty(),
                        i.getEstimatedUnitPrice(),
                        i.getNotes(),
                        i.getLineNumber()
                ))
                .toList();

        return new PurchaseRequisitionResponse(
                e.getId(),
                e.getTenantId(),
                e.getPrNumber(),
                e.getRequestedBy(),
                e.getDepartment(),
                e.getStatus(),
                e.getPriority(),
                e.getRequiredDate(),
                e.getNotes(),
                e.getApprovedBy(),
                e.getVersion(),
                e.getCreatedAt(),
                itemDtos
        );
    }

    private SupplierQuotationResponse toSupplierQuotationResponse(SupplierQuotationEntity e) {
        List<SupplierQuotationItemResponse> itemDtos = e.getItems().stream()
                .map(i -> new SupplierQuotationItemResponse(
                        i.getId(),
                        i.getMaterialCode(),
                        i.getDescription(),
                        i.getUnitOfMeasure(),
                        i.getQuotedQty(),
                        i.getUnitPrice(),
                        i.getLeadTimeDays(),
                        i.getLineNumber()
                ))
                .toList();

        return new SupplierQuotationResponse(
                e.getId(),
                e.getTenantId(),
                e.getQuotationNumber(),
                e.getSupplierId(),
                e.getRequisitionId(),
                e.getStatus(),
                e.getCurrencyCode(),
                e.getTotalAmount(),
                e.getValidUntil(),
                e.getTermsConditions(),
                e.getReceivedAt(),
                e.getReviewedBy(),
                e.getReviewedAt(),
                e.getVersion(),
                e.getCreatedAt(),
                itemDtos
        );
    }

    private PurchaseOrderResponse toPurchaseOrderResponse(PurchaseOrderEntity e) {
        List<PurchaseOrderItemResponse> itemDtos = e.getItems().stream()
                .map(i -> new PurchaseOrderItemResponse(
                        i.getId(),
                        i.getMaterialCode(),
                        i.getDescription(),
                        i.getUnitOfMeasure(),
                        i.getOrderedQty(),
                        i.getReceivedQty(),
                        i.getUnitPrice()
                ))
                .toList();

        return new PurchaseOrderResponse(
                e.getId(),
                e.getTenantId(),
                e.getPoNumber(),
                e.getSupplierId(),
                e.getBranchCode(),
                e.getStatus(),
                e.getCurrencyCode(),
                e.getTotalAmount(),
                e.getExpectedDeliveryDate(),
                e.getNotes(),
                e.getCreatedBy(),
                e.getApprovedBy(),
                e.getVersion(),
                e.getCreatedAt(),
                itemDtos
        );
    }

    private GRNResponse toGRNResponse(GoodsReceiptNoteEntity e) {
        List<GRNItemResponse> itemDtos = e.getItems().stream()
                .map(i -> new GRNItemResponse(
                        i.getId(),
                        i.getPurchaseOrderItemId(),
                        i.getMaterialCode(),
                        i.getReceivedQty(),
                        i.getAcceptedQty(),
                        i.getRejectedQty(),
                        i.getUnitOfMeasure(),
                        i.getBatchNo(),
                        i.getNotes()
                ))
                .toList();

        return new GRNResponse(
                e.getId(),
                e.getTenantId(),
                e.getGrnNumber(),
                e.getPurchaseOrderId(),
                e.getSupplierId(),
                e.getWarehouseId(),
                e.getReceivedBy(),
                e.getReceivedAt(),
                e.getStatus(),
                e.getCarrier(),
                e.getDeliveryNoteRef(),
                e.getNotes(),
                e.getVersion(),
                e.getCreatedAt(),
                itemDtos
        );
    }

    private IncomingInspectionResponse toIncomingInspectionResponse(IncomingInspectionEntity e) {
        return new IncomingInspectionResponse(
                e.getId(),
                e.getTenantId(),
                e.getInspectionNumber(),
                e.getGrnId(),
                e.getGrnItemId(),
                e.getInspectedBy(),
                e.getInspectedAt(),
                e.getStatus(),
                e.getSampledQty(),
                e.getPassedQty(),
                e.getFailedQty(),
                e.getDefectCodes(),
                e.getRemarks(),
                e.getRequiresRework(),
                e.getVersion(),
                e.getCreatedAt()
        );
    }

    private SupplierInvoiceResponse toSupplierInvoiceResponse(SupplierInvoiceEntity e) {
        return new SupplierInvoiceResponse(
                e.getId(),
                e.getTenantId(),
                e.getInvoiceNumber(),
                e.getSupplierId(),
                e.getPurchaseOrderId(),
                e.getGrnId(),
                e.getInvoiceDate(),
                e.getDueDate(),
                e.getCurrencyCode(),
                e.getTotalAmount(),
                e.getTaxAmount(),
                e.getStatus(),
                e.getMatchStatus(),
                e.getNotes(),
                e.getVersion(),
                e.getCreatedAt()
        );
    }

    private PurchaseReturnResponse toPurchaseReturnResponse(PurchaseReturnEntity e) {
        List<PurchaseReturnItemResponse> itemDtos = e.getItems().stream()
                .map(i -> new PurchaseReturnItemResponse(
                        i.getId(),
                        i.getGrnItemId(),
                        i.getPoItemId(),
                        i.getMaterialCode(),
                        i.getDescription(),
                        i.getUnitOfMeasure(),
                        i.getReturnQty(),
                        i.getUnitPrice(),
                        i.getReasonCode(),
                        i.getReasonDescription(),
                        i.getLineNumber()
                ))
                .toList();

        return new PurchaseReturnResponse(
                e.getId(),
                e.getTenantId(),
                e.getReturnNumber(),
                e.getSupplierId(),
                e.getGrnId(),
                e.getPurchaseOrderId(),
                e.getReturnType(),
                e.getStatus(),
                e.getReturnDate(),
                e.getExpectedCreditAmount(),
                e.getActualCreditAmount(),
                e.getCarrier(),
                e.getTrackingNumber(),
                e.getNotes(),
                e.getCreatedBy(),
                e.getApprovedBy(),
                e.getVersion(),
                e.getCreatedAt(),
                itemDtos
        );
    }

    private WarehouseResponse toWarehouseResponse(WarehouseEntity e) {
        return new WarehouseResponse(
                e.getId(),
                e.getTenantId(),
                e.getCode(),
                e.getName(),
                e.getAddress(),
                e.getContactPerson(),
                e.getContactPhone(),
                e.getIsDefault(),
                e.getActive(),
                e.getVersion(),
                e.getCreatedAt()
        );
    }
}
