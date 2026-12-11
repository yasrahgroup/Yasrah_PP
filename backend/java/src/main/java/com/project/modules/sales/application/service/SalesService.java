package com.project.modules.sales.application.service;

import com.project.modules.authorization.application.service.AuthorizationEvaluator;
import com.project.modules.crm.api.OpportunitySalesOrderPort;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.sales.application.dto.SalesDtos.*;
import com.project.modules.sales.domain.model.*;
import com.project.modules.sales.infrastructure.repository.*;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class SalesService implements OpportunitySalesOrderPort {

    private final SalesEnquiryRepository enquiryRepo;
    private final QuotationRepository quotationRepo;
    private final QuotationItemRepository quotationItemRepo;
    private final SalesOrderRepository salesOrderRepo;
    private final SalesOrderAmendmentRepository amendmentRepo;
    private final EntitlementPort entitlementPort;
    private final ProductionOrderRepository productionOrderRepo;
    private final ProductRepository productRepo;
    private final AuthorizationEvaluator authorizationEvaluator;

    public SalesService(
            SalesEnquiryRepository enquiryRepo,
            QuotationRepository quotationRepo,
            QuotationItemRepository quotationItemRepo,
            SalesOrderRepository salesOrderRepo,
            SalesOrderAmendmentRepository amendmentRepo,
            org.springframework.beans.factory.ObjectProvider<EntitlementPort> entitlementPortProvider,
            ProductionOrderRepository productionOrderRepo,
            ProductRepository productRepo,
            AuthorizationEvaluator authorizationEvaluator
    ) {
        this.enquiryRepo = enquiryRepo;
        this.quotationRepo = quotationRepo;
        this.quotationItemRepo = quotationItemRepo;
        this.salesOrderRepo = salesOrderRepo;
        this.amendmentRepo = amendmentRepo;
        this.entitlementPort = entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null;
        this.productionOrderRepo = productionOrderRepo;
        this.productRepo = productRepo;
        this.authorizationEvaluator = authorizationEvaluator;
    }

    private void consumeQuota(UUID tenantId, String quotaCode, String idempotencyKey, String resourceType) {
        if (entitlementPort != null) {
            entitlementPort.consumeQuota(tenantId, quotaCode, idempotencyKey, resourceType);
        }
    }

    private String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private String nextNo(String prefix) {
        return prefix + "-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase();
    }

    public List<SalesEnquiryResponse> listEnquiries() {
        return enquiryRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault())
                .stream().map(this::toEnquiryResponse).toList();
    }

    @Transactional
    public SalesEnquiryResponse createEnquiry(SalesEnquiryCreateRequest req) {
        SalesEnquiryEntity e = new SalesEnquiryEntity();
        e.setTenantId(TenantContext.currentOrDefault());
        e.setEnquiryNo(nextNo("SE"));
        e.setCustomerId(req.customerId());
        e.setProjectId(req.projectId());
        e.setCrmEnquiryId(req.crmEnquiryId());
        e.setRequiredByDate(req.requiredByDate());
        e.setProductRequirements(req.productRequirements());
        e.setNotes(req.notes());
        return toEnquiryResponse(enquiryRepo.save(e));
    }

    @Transactional
    public SalesEnquiryResponse updateEnquiryStatus(UUID id, String status) {
        SalesEnquiryEntity e = enquiryRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Sales enquiry not found"));
        e.setStatus(status);
        return toEnquiryResponse(enquiryRepo.save(e));
    }

    public List<QuotationResponse> listQuotations() {
        return quotationRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault())
                .stream().map(this::toQuotationResponse).toList();
    }

    public QuotationDetailResponse getQuotation(UUID id) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        List<QuotationItemEntity> items = quotationItemRepo.findByQuotationIdAndRevisionNoOrderByLineNoAsc(q.getId(), q.getRevisionNo());
        return new QuotationDetailResponse(toQuotationResponse(q), items.stream().map(this::toQuotationItemResponse).toList());
    }

    @Transactional
    public QuotationDetailResponse createQuotation(QuotationCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        QuotationEntity q = new QuotationEntity();
        q.setTenantId(tenantId);
        q.setQuotationNo(nextNo("QT"));
        consumeQuota(tenantId, "SALES_QUOTATIONS", "sales-quotation:" + q.getQuotationNo(), "SALES_QUOTATION");
        q.setCustomerId(req.customerId());
        q.setProjectId(req.projectId());
        q.setSalesEnquiryId(req.salesEnquiryId());
        q.setEstimationId(req.estimationId());
        q.setCurrencyCode(req.currencyCode() != null ? req.currencyCode() : "AED");
        q.setDiscountAmount(req.discountAmount() != null ? req.discountAmount() : BigDecimal.ZERO);
        q.setTaxPercent(req.taxPercent() != null ? req.taxPercent() : BigDecimal.valueOf(5.00));
        q.setValidUntil(req.validUntil());
        q.setNotes(req.notes());
        q.setCreatedBy(actor());
        QuotationEntity saved = quotationRepo.saveAndFlush(q);

        List<QuotationItemEntity> savedItems = saveItemsAndRecalc(saved, req.items());
        return new QuotationDetailResponse(toQuotationResponse(saved), savedItems.stream().map(this::toQuotationItemResponse).toList());
    }

    @Transactional
    public QuotationDetailResponse reviseQuotation(UUID id, QuotationCreateRequest req) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        q.setRevisionNo(q.getRevisionNo() + 1);
        q.setStatus("DRAFT");
        if (req.discountAmount() != null) q.setDiscountAmount(req.discountAmount());
        if (req.taxPercent() != null) q.setTaxPercent(req.taxPercent());
        if (req.validUntil() != null) q.setValidUntil(req.validUntil());
        if (req.notes() != null) q.setNotes(req.notes());
        QuotationEntity saved = quotationRepo.saveAndFlush(q);
        List<QuotationItemEntity> savedItems = saveItemsAndRecalc(saved, req.items());
        return new QuotationDetailResponse(toQuotationResponse(saved), savedItems.stream().map(this::toQuotationItemResponse).toList());
    }

    private List<QuotationItemEntity> saveItemsAndRecalc(QuotationEntity q, List<QuotationItemInput> inputs) {
        List<QuotationItemEntity> items = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        if (inputs != null) {
            int line = 1;
            for (QuotationItemInput in : inputs) {
                QuotationItemEntity item = new QuotationItemEntity();
                item.setTenantId(q.getTenantId());
                item.setQuotationId(q.getId());
                item.setRevisionNo(q.getRevisionNo());
                item.setLineNo(line++);
                item.setDescription(in.description());
                item.setGlassType(in.glassType());
                item.setThicknessMm(in.thicknessMm());
                item.setWidthMm(in.widthMm());
                item.setHeightMm(in.heightMm());
                int qty = Math.max(1, in.quantity());
                item.setQuantity(qty);
                BigDecimal areaM2 = BigDecimal.ZERO;
                if (in.widthMm() != null && in.heightMm() != null) {
                    areaM2 = in.widthMm().multiply(in.heightMm())
                            .divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP)
                            .multiply(BigDecimal.valueOf(qty));
                }
                item.setAreaM2(areaM2);
                item.setUnitPrice(in.unitPrice());
                BigDecimal lineTotal = in.unitPrice().multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
                item.setLineTotal(lineTotal);
                item.setGlass3dConfigurationId(in.glass3dConfigurationId());
                item.setGlass3dModelId(in.glass3dModelId());
                subtotal = subtotal.add(lineTotal);
                items.add(quotationItemRepo.save(item));
            }
        }
        q.setSubtotal(subtotal);
        BigDecimal net = subtotal.subtract(q.getDiscountAmount()).max(BigDecimal.ZERO);
        BigDecimal tax = net.multiply(q.getTaxPercent()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        q.setTaxAmount(tax);
        q.setTotalAmount(net.add(tax));
        quotationRepo.save(q);
        return items;
    }

    @Transactional
    public QuotationResponse submitForApproval(UUID id) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        if (!"DRAFT".equals(q.getStatus())) {
            throw new ConflictException("Only DRAFT quotations can be submitted for approval (current: " + q.getStatus() + ")");
        }
        q.setStatus("PENDING_APPROVAL");
        return toQuotationResponse(quotationRepo.save(q));
    }

    @Transactional
    public QuotationResponse approveQuotation(UUID id) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        if (!"PENDING_APPROVAL".equals(q.getStatus())) {
            throw new ConflictException("Quotation must be in PENDING_APPROVAL state before approval (current: " + q.getStatus() + ")");
        }
        if (q.getCreatedBy() != null && q.getCreatedBy().equalsIgnoreCase(actor())) {
            throw new ConflictException("Self-approval is not permitted: the quotation creator must be different from the approver");
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!authorizationEvaluator.canApproveMakerChecker(auth, q.getCreatedBy())) {
            throw new AccessDeniedException("Segregation of Duties violation: quotation creator cannot approve their own quotation");
        }
        q.setStatus("APPROVED");
        q.setApprovedBy(actor());
        q.setApprovedAt(Instant.now());
        return toQuotationResponse(quotationRepo.save(q));
    }

    @Transactional
    public QuotationResponse sendQuotation(UUID id) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        if (!"APPROVED".equals(q.getStatus())) {
            throw new ConflictException("Quotation must be APPROVED before sending to customer (current: " + q.getStatus() + ")");
        }
        q.setStatus("SENT");
        return toQuotationResponse(quotationRepo.save(q));
    }

    @Transactional
    public QuotationResponse acceptQuotation(UUID id, AcceptQuotationRequest req) {
        QuotationEntity q = quotationRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        if (!"SENT".equals(q.getStatus()) && !"APPROVED".equals(q.getStatus())) {
            throw new ConflictException("Quotation must be SENT before customer acceptance (current: " + q.getStatus() + ")");
        }
        q.setStatus("ACCEPTED");
        if (req != null) {
            q.setCustomerPoNumber(req.customerPoNumber());
            q.setCustomerPoDate(req.customerPoDate());
        }
        return toQuotationResponse(quotationRepo.save(q));
    }

    @Transactional
    public SalesOrderResponse convertToSalesOrder(UUID quotationId) {
        UUID tenantId = TenantContext.currentOrDefault();
        QuotationEntity q = quotationRepo.findByIdAndTenantId(quotationId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Quotation not found"));
        if ("CONVERTED".equals(q.getStatus())) {
            throw new ConflictException("Quotation already converted to sales order");
        }
        if (!"ACCEPTED".equals(q.getStatus())) {
            throw new ConflictException("Quotation must be ACCEPTED with customer confirmation before converting to Sales Order");
        }
        SalesOrderEntity so = new SalesOrderEntity();
        so.setTenantId(tenantId);
        so.setSalesOrderNo(nextNo("SO"));
        consumeQuota(tenantId, "SALES_ORDERS", "sales-order:" + so.getSalesOrderNo(), "SALES_ORDER");
        so.setCustomerId(q.getCustomerId());
        so.setProjectId(q.getProjectId());
        so.setQuotationId(q.getId());
        so.setCustomerPoNumber(q.getCustomerPoNumber());
        so.setCurrencyCode(q.getCurrencyCode());
        so.setSubtotal(q.getSubtotal());
        so.setDiscountAmount(q.getDiscountAmount());
        so.setTaxPercent(q.getTaxPercent());
        so.setTaxAmount(q.getTaxAmount());
        so.setTotalAmount(q.getTotalAmount());
        SalesOrderEntity saved = salesOrderRepo.save(so);

        q.setStatus("CONVERTED");
        quotationRepo.save(q);
        return toSalesOrderResponse(saved);
    }

    @Override
    @Transactional
    public CreatedSalesOrder createFromOpportunity(
            UUID customerId,
            UUID projectId,
            BigDecimal expectedValue,
            String currencyCode,
            BigDecimal taxPercent,
            LocalDate deliveryDate,
            String notes
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        BigDecimal subtotal = expectedValue != null ? expectedValue.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal effectiveTaxPct = taxPercent != null ? taxPercent : BigDecimal.valueOf(5.00);
        BigDecimal taxAmt = subtotal.multiply(effectiveTaxPct).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal totalAmt = subtotal.add(taxAmt);

        SalesOrderEntity so = new SalesOrderEntity();
        so.setTenantId(tenantId);
        so.setSalesOrderNo(nextNo("SO"));
        consumeQuota(tenantId, "SALES_ORDERS", "sales-order:" + so.getSalesOrderNo(), "SALES_ORDER");
        so.setCustomerId(customerId);
        so.setProjectId(projectId);
        so.setStatus("CONFIRMED");
        so.setCurrencyCode(currencyCode != null && !currencyCode.isBlank() ? currencyCode.trim().toUpperCase() : "AED");
        so.setSubtotal(subtotal);
        so.setDiscountAmount(BigDecimal.ZERO);
        so.setTaxPercent(effectiveTaxPct);
        so.setTaxAmount(taxAmt);
        so.setTotalAmount(totalAmt);
        so.setDeliveryDate(deliveryDate);
        so.setNotes(notes);
        SalesOrderEntity saved = salesOrderRepo.saveAndFlush(so);

        return new CreatedSalesOrder(
                saved.getId(),
                saved.getTenantId(),
                saved.getSalesOrderNo(),
                saved.getCustomerId(),
                saved.getProjectId(),
                saved.getQuotationId(),
                saved.getCustomerPoNumber(),
                saved.getStatus(),
                saved.getCurrencyCode(),
                saved.getSubtotal(),
                saved.getDiscountAmount(),
                saved.getTaxPercent(),
                saved.getTaxAmount(),
                saved.getTotalAmount(),
                saved.getDeliveryDate(),
                saved.getAmendmentCount(),
                saved.getProductionOrderId(),
                saved.getNotes(),
                saved.getCreatedAt(),
                saved.getUpdatedAt()
        );
    }

    @Transactional
    public Map<String, Object> releaseToProduction(UUID salesOrderId) {
        UUID tenantId = TenantContext.currentOrDefault();
        SalesOrderEntity so = salesOrderRepo.findByIdAndTenantId(salesOrderId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
        if (so.getProductionOrderId() != null) {
            throw new ConflictException("Sales order has already been released to production order " + so.getProductionOrderId());
        }

        List<QuotationItemEntity> items = so.getQuotationId() != null
                ? quotationItemRepo.findByQuotationIdAndRevisionNoOrderByLineNoAsc(so.getQuotationId(), 1)
                : List.of();
        QuotationItemEntity primary = items.isEmpty() ? null : items.get(0);

        UUID productId = productRepo.findAll().stream()
                .findFirst()
                .map(p -> p.getId())
                .orElseThrow(() -> new BusinessRuleException("At least one active product specification is required to release production order"));

        ProductionOrderEntity po = new ProductionOrderEntity();
        po.setOrderNo(nextNo("PO-MFG"));
        po.setCustomerId(so.getCustomerId());
        po.setProjectId(so.getProjectId());
        po.setProductId(productId);
        po.setGlassSpec(primary != null && primary.getGlassType() != null
                ? (primary.getThicknessMm() != null ? primary.getThicknessMm().stripTrailingZeros().toPlainString() + "mm " : "") + primary.getGlassType()
                : "10mm Tempered Clear Glass");
        po.setWidthMm(primary != null && primary.getWidthMm() != null ? primary.getWidthMm() : BigDecimal.valueOf(1200));
        po.setHeightMm(primary != null && primary.getHeightMm() != null ? primary.getHeightMm() : BigDecimal.valueOf(2400));
        int totalQty = items.isEmpty() ? 1 : items.stream().mapToInt(QuotationItemEntity::getQuantity).sum();
        po.setQuantity(Math.max(1, totalQty));
        BigDecimal totalArea = items.isEmpty()
                ? po.getWidthMm().multiply(po.getHeightMm()).divide(BigDecimal.valueOf(1_000_000L), 3, RoundingMode.HALF_UP)
                : items.stream().map(QuotationItemEntity::getAreaM2).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(3, RoundingMode.HALF_UP);
        po.setAreaM2(totalArea.compareTo(BigDecimal.ZERO) > 0 ? totalArea : BigDecimal.ONE);
        po.setDeliveryDate(so.getDeliveryDate() != null ? so.getDeliveryDate() : LocalDate.now().plusDays(14));
        po.setInstructions("Released from Sales Order " + so.getSalesOrderNo() + (so.getCustomerPoNumber() != null ? " (PO: " + so.getCustomerPoNumber() + ")" : ""));
        po.setStatus(OrderStatus.CONFIRMED);
        ProductionOrderEntity savedPo = productionOrderRepo.saveAndFlush(po);

        so.setProductionOrderId(savedPo.getId());
        so.setStatus("IN_PRODUCTION");
        SalesOrderEntity savedSo = salesOrderRepo.saveAndFlush(so);

        return Map.of("salesOrder", savedSo, "productionOrder", savedPo);
    }

    public List<SalesOrderResponse> listSalesOrders() {
        return salesOrderRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault())
                .stream().map(this::toSalesOrderResponse).toList();
    }

    public SalesOrderDetailResponse getSalesOrder(UUID id) {
        SalesOrderEntity so = salesOrderRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
        return new SalesOrderDetailResponse(
                toSalesOrderResponse(so),
                amendmentRepo.findBySalesOrderIdOrderByAmendmentNoDesc(id).stream().map(this::toAmendmentResponse).toList()
        );
    }

    @Transactional
    public SalesOrderResponse amendSalesOrder(UUID id, SalesOrderAmendRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        SalesOrderEntity so = salesOrderRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));
        int nextAmend = so.getAmendmentCount() + 1;
        SalesOrderAmendmentEntity amend = new SalesOrderAmendmentEntity();
        amend.setTenantId(tenantId);
        amend.setSalesOrderId(so.getId());
        amend.setAmendmentNo(nextAmend);
        amend.setReason(req.reason());
        amend.setPreviousTotal(so.getTotalAmount());
        amend.setNewTotal(req.newTotal());
        amend.setAmendedBy(actor());
        amendmentRepo.save(amend);

        so.setAmendmentCount(nextAmend);
        so.setTotalAmount(req.newTotal());
        so.setStatus("AMENDED");
        if (req.deliveryDate() != null) so.setDeliveryDate(req.deliveryDate());
        return toSalesOrderResponse(salesOrderRepo.save(so));
    }

    @Transactional
    public SalesOrderImpactResponse recalculateImpact(UUID id, SalesOrderImpactRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        SalesOrderEntity so = salesOrderRepo.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Sales order not found"));

        BigDecimal previousTotal = so.getTotalAmount() != null ? so.getTotalAmount() : BigDecimal.ZERO;
        BigDecimal totalAreaM2 = BigDecimal.ZERO;
        BigDecimal quotationSubtotal = null;

        if (so.getQuotationId() != null) {
            QuotationEntity q = quotationRepo.findByIdAndTenantId(so.getQuotationId(), tenantId).orElse(null);
            if (q != null) {
                List<QuotationItemEntity> items = quotationItemRepo
                        .findByQuotationIdAndRevisionNoOrderByLineNoAsc(q.getId(), q.getRevisionNo());
                if (!items.isEmpty()) {
                    totalAreaM2 = items.stream()
                            .map(i -> i.getAreaM2() != null ? i.getAreaM2() : BigDecimal.ZERO)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    quotationSubtotal = items.stream()
                            .map(i -> i.getLineTotal() != null ? i.getLineTotal() : BigDecimal.ZERO)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                }
            }
        }

        BigDecimal subtotal = (req != null && req.newSubtotal() != null)
                ? req.newSubtotal().setScale(2, RoundingMode.HALF_UP)
                : (quotationSubtotal != null && quotationSubtotal.compareTo(BigDecimal.ZERO) > 0
                        ? quotationSubtotal.setScale(2, RoundingMode.HALF_UP)
                        : so.getSubtotal());
        BigDecimal discount = (req != null && req.discountAmount() != null)
                ? req.discountAmount().setScale(2, RoundingMode.HALF_UP)
                : so.getDiscountAmount();
        BigDecimal taxPct = (req != null && req.taxPercent() != null)
                ? req.taxPercent()
                : so.getTaxPercent();

        BigDecimal net = subtotal.subtract(discount).max(BigDecimal.ZERO);
        BigDecimal taxAmt = net.multiply(taxPct).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal newTotal = net.add(taxAmt);
        BigDecimal delta = newTotal.subtract(previousTotal);

        so.setSubtotal(subtotal);
        so.setDiscountAmount(discount);
        so.setTaxPercent(taxPct);
        so.setTaxAmount(taxAmt);
        so.setTotalAmount(newTotal);

        if (delta.compareTo(BigDecimal.ZERO) != 0 && req != null && req.reason() != null && !req.reason().isBlank()) {
            int nextAmend = so.getAmendmentCount() + 1;
            SalesOrderAmendmentEntity amend = new SalesOrderAmendmentEntity();
            amend.setTenantId(tenantId);
            amend.setSalesOrderId(so.getId());
            amend.setAmendmentNo(nextAmend);
            amend.setReason(req.reason());
            amend.setPreviousTotal(previousTotal);
            amend.setNewTotal(newTotal);
            amend.setAmendedBy(actor());
            amendmentRepo.save(amend);
            so.setAmendmentCount(nextAmend);
            so.setStatus("AMENDED");
        }

        SalesOrderEntity saved = salesOrderRepo.saveAndFlush(so);

        BigDecimal estimatedCost = (req != null && req.estimatedCost() != null)
                ? req.estimatedCost().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal marginAmount = net.subtract(estimatedCost).setScale(2, RoundingMode.HALF_UP);
        BigDecimal marginPct = net.compareTo(BigDecimal.ZERO) > 0
                ? marginAmount.multiply(BigDecimal.valueOf(100)).divide(net, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        return new SalesOrderImpactResponse(
                saved.getId(),
                saved.getSalesOrderNo(),
                previousTotal,
                saved.getSubtotal(),
                saved.getDiscountAmount(),
                saved.getTaxAmount(),
                saved.getTotalAmount(),
                delta,
                totalAreaM2,
                estimatedCost,
                marginAmount,
                marginPct,
                saved.getAmendmentCount(),
                Instant.now()
        );
    }

    public PipelineSummaryResponse getPipelineSummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<SalesEnquiryEntity> enqs = enquiryRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
        List<QuotationEntity> quotes = quotationRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);
        List<SalesOrderEntity> orders = salesOrderRepo.findByTenantIdOrderByCreatedAtDesc(tenantId);

        BigDecimal pipelineVal = quotes.stream()
                .filter(q -> List.of("DRAFT", "PENDING_APPROVAL", "APPROVED", "SENT").contains(q.getStatus()))
                .map(QuotationEntity::getTotalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal wonVal = orders.stream()
                .map(SalesOrderEntity::getTotalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new PipelineSummaryResponse(
                enqs.size(),
                quotes.stream().filter(q -> "DRAFT".equals(q.getStatus())).count(),
                quotes.stream().filter(q -> "PENDING_APPROVAL".equals(q.getStatus())).count(),
                quotes.stream().filter(q -> "SENT".equals(q.getStatus())).count(),
                quotes.stream().filter(q -> "ACCEPTED".equals(q.getStatus()) || "CONVERTED".equals(q.getStatus())).count(),
                orders.size(),
                pipelineVal,
                wonVal
        );
    }

    private SalesEnquiryResponse toEnquiryResponse(SalesEnquiryEntity e) {
        return new SalesEnquiryResponse(e.getId(), e.getTenantId(), e.getEnquiryNo(), e.getCustomerId(),
                e.getProjectId(), e.getCrmEnquiryId(), e.getStatus(), e.getRequiredByDate(),
                e.getProductRequirements(), e.getNotes(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private QuotationResponse toQuotationResponse(QuotationEntity q) {
        return new QuotationResponse(q.getId(), q.getTenantId(), q.getQuotationNo(), q.getCustomerId(),
                q.getProjectId(), q.getSalesEnquiryId(), q.getEstimationId(), q.getRevisionNo(),
                q.getStatus(), q.getCurrencyCode(), q.getSubtotal(), q.getDiscountAmount(),
                q.getTaxPercent(), q.getTaxAmount(), q.getTotalAmount(), q.getValidUntil(),
                q.getCustomerPoNumber(), q.getCustomerPoDate(), q.getApprovedBy(), q.getApprovedAt(),
                q.getNotes(), q.getCreatedBy(), q.getCreatedAt(), q.getUpdatedAt());
    }

    private QuotationItemResponse toQuotationItemResponse(QuotationItemEntity i) {
        return new QuotationItemResponse(i.getId(), i.getTenantId(), i.getQuotationId(), i.getRevisionNo(),
                i.getLineNo(), i.getDescription(), i.getGlassType(), i.getThicknessMm(),
                i.getWidthMm(), i.getHeightMm(), i.getAreaM2(), i.getQuantity(),
                i.getUnitPrice(), i.getLineTotal(), i.getGlass3dConfigurationId(), i.getGlass3dModelId());
    }

    private SalesOrderResponse toSalesOrderResponse(SalesOrderEntity s) {
        return new SalesOrderResponse(s.getId(), s.getTenantId(), s.getSalesOrderNo(), s.getCustomerId(),
                s.getProjectId(), s.getQuotationId(), s.getCustomerPoNumber(), s.getStatus(),
                s.getCurrencyCode(), s.getSubtotal(), s.getDiscountAmount(), s.getTaxPercent(),
                s.getTaxAmount(), s.getTotalAmount(), s.getDeliveryDate(), s.getAmendmentCount(),
                s.getProductionOrderId(), s.getNotes(), s.getCreatedAt(), s.getUpdatedAt());
    }

    private SalesOrderAmendmentResponse toAmendmentResponse(SalesOrderAmendmentEntity a) {
        return new SalesOrderAmendmentResponse(a.getId(), a.getTenantId(), a.getSalesOrderId(),
                a.getAmendmentNo(), a.getReason(), a.getPreviousTotal(), a.getNewTotal(),
                a.getAmendedBy(), a.getAmendedAt());
    }
}
