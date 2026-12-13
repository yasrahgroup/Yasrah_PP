package com.project.modules.subscriptionmanagement.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Commercial Invoice & Credit Note Engine.
 * Enforces concurrency-safe numbering via PostgreSQL sequence, immutable finalized
 * invoices (adjustments only via credit notes), idempotent invoice generation,
 * tax + coupon calculation, and real PDFBox PDF document rendering.
 */
@Service
public class SubscriptionInvoiceService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZoneOffset.UTC);

    private final SubscriptionInvoiceRepository invoiceRepository;
    private final SubscriptionInvoiceLineRepository lineRepository;
    private final SubscriptionCreditNoteRepository creditNoteRepository;
    private final SubscriptionBillingProfileRepository billingProfileRepository;
    private final SubscriptionBillingSettingsRepository settingsRepository;
    private final TenantSubscriptionRepository subscriptionRepository;
    private final TaxAndCouponService taxAndCouponService;
    private final SubscriptionAuditService auditService;
    private final ObjectMapper objectMapper;

    public SubscriptionInvoiceService(
            SubscriptionInvoiceRepository invoiceRepository,
            SubscriptionInvoiceLineRepository lineRepository,
            SubscriptionCreditNoteRepository creditNoteRepository,
            SubscriptionBillingProfileRepository billingProfileRepository,
            SubscriptionBillingSettingsRepository settingsRepository,
            TenantSubscriptionRepository subscriptionRepository,
            TaxAndCouponService taxAndCouponService,
            SubscriptionAuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.invoiceRepository = invoiceRepository;
        this.lineRepository = lineRepository;
        this.creditNoteRepository = creditNoteRepository;
        this.billingProfileRepository = billingProfileRepository;
        this.settingsRepository = settingsRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.taxAndCouponService = taxAndCouponService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record InvoiceLineInput(
            String lineType,
            String description,
            BigDecimal quantity,
            BigDecimal unitPrice,
            Instant periodStart,
            Instant periodEnd
    ) {}

    public record CreateInvoiceRequest(
            UUID tenantId,
            String invoiceType,
            String planCode,
            Integer planVersionNumber,
            Instant billingPeriodStart,
            Instant billingPeriodEnd,
            String currency,
            String couponCode,
            String taxCode,
            String idempotencyKey,
            boolean autoFinalize,
            String notes,
            List<InvoiceLineInput> lines
    ) {}

    public record InvoiceDetailView(
            SubscriptionInvoiceEntity invoice,
            List<SubscriptionInvoiceLineEntity> lines,
            List<SubscriptionCreditNoteEntity> creditNotes
    ) {}

    @Transactional(readOnly = true)
    public List<SubscriptionInvoiceEntity> listInvoices(UUID tenantId) {
        return tenantId != null
                ? invoiceRepository.findByTenantIdOrderByIssueDateDesc(tenantId)
                : invoiceRepository.findAllByOrderByIssueDateDesc();
    }

    @Transactional(readOnly = true)
    public InvoiceDetailView getInvoiceDetail(UUID invoiceId, UUID scopedTenantId) {
        SubscriptionInvoiceEntity inv = scopedTenantId != null
                ? invoiceRepository.findByIdAndTenantId(invoiceId, scopedTenantId)
                        .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"))
                : invoiceRepository.findById(invoiceId)
                        .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"));
        return new InvoiceDetailView(
                inv,
                lineRepository.findByInvoiceIdOrderByCreatedAtAsc(inv.getId()),
                creditNoteRepository.findByInvoiceIdOrderByIssuedAtDesc(inv.getId())
        );
    }

    @Transactional
    public InvoiceDetailView generateInvoice(CreateInvoiceRequest req, UUID actorId, String actorUsername) {
        if (req.tenantId() == null) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Tenant ID is required");
        }
        if (req.idempotencyKey() != null && !req.idempotencyKey().isBlank()) {
            Optional<SubscriptionInvoiceEntity> existing = invoiceRepository
                    .findByTenantIdAndIdempotencyKey(req.tenantId(), req.idempotencyKey().trim());
            if (existing.isPresent()) {
                return getInvoiceDetail(existing.get().getId(), req.tenantId());
            }
        }

        SubscriptionBillingSettingsEntity settings = settingsRepository.findById("DEFAULT")
                .orElseGet(SubscriptionBillingSettingsEntity::new);
        TenantSubscriptionEntity sub = subscriptionRepository.findById(req.tenantId()).orElse(null);
        SubscriptionBillingProfileEntity profile = billingProfileRepository.findByTenantId(req.tenantId()).orElse(null);

        String currency = req.currency() != null && !req.currency().isBlank()
                ? req.currency().trim().toUpperCase(Locale.ROOT)
                : (sub != null && sub.getCurrency() != null ? sub.getCurrency() : settings.getDefaultCurrency());

        List<InvoiceLineInput> inputLines = req.lines();
        if (inputLines == null || inputLines.isEmpty()) {
            BigDecimal basePrice = sub != null && sub.getMonthlyPrice() != null ? sub.getMonthlyPrice() : BigDecimal.ZERO;
            String planLabel = req.planCode() != null ? req.planCode() : (sub != null ? sub.getPlanCode() : "SUBSCRIPTION");
            inputLines = List.of(new InvoiceLineInput(
                    "SUBSCRIPTION",
                    "Subscription Plan — " + planLabel,
                    BigDecimal.ONE,
                    basePrice,
                    req.billingPeriodStart() != null ? req.billingPeriodStart() : (sub != null ? sub.getBillingPeriodStart() : Instant.now()),
                    req.billingPeriodEnd() != null ? req.billingPeriodEnd() : (sub != null ? sub.getBillingPeriodEnd() : Instant.now().plus(30, ChronoUnit.DAYS))
            ));
        }

        BigDecimal subtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        for (InvoiceLineInput l : inputLines) {
            BigDecimal qty = l.quantity() != null ? l.quantity() : BigDecimal.ONE;
            BigDecimal unit = l.unitPrice() != null ? l.unitPrice() : BigDecimal.ZERO;
            subtotal = subtotal.add(qty.multiply(unit).setScale(2, RoundingMode.HALF_UP));
        }

        BigDecimal discountTotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        String appliedCoupon = null;
        if (req.couponCode() != null && !req.couponCode().isBlank()) {
            TaxAndCouponService.CouponValidationResult cv = taxAndCouponService.validateCoupon(
                    req.couponCode(), req.tenantId(), req.planCode(), currency, subtotal, false);
            if (!cv.valid()) {
                throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Coupon rejected: " + cv.reason());
            }
            discountTotal = cv.discountAmount();
            appliedCoupon = cv.couponCode();
        }

        BigDecimal netBeforeTax = subtotal.subtract(discountTotal).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        TaxAndCouponService.TaxCalculationResult tax = taxAndCouponService.calculateTax(netBeforeTax, req.taxCode(), req.tenantId(), null);

        long seqVal = invoiceRepository.nextInvoiceSequenceValue();
        String year = String.valueOf(Instant.now().atZone(ZoneOffset.UTC).getYear());
        String invoiceNumber = settings.getInvoicePrefix() + "-" + year + "-" + String.format("%06d", seqVal);

        Instant now = Instant.now();
        int paymentTerms = profile != null ? profile.getPaymentTermsDays() : settings.getDefaultPaymentTermsDays();

        SubscriptionInvoiceEntity inv = new SubscriptionInvoiceEntity();
        inv.setTenantId(req.tenantId());
        inv.setInvoiceNumber(invoiceNumber);
        inv.setInvoiceType(req.invoiceType() != null ? req.invoiceType().toUpperCase(Locale.ROOT) : "RECURRING");
        inv.setStatus(req.autoFinalize() || settings.isAutoFinalizeInvoices() ? "ISSUED" : "DRAFT");
        inv.setPlanCode(req.planCode() != null ? req.planCode() : (sub != null ? sub.getPlanCode() : null));
        inv.setPlanVersionNumber(req.planVersionNumber() != null ? req.planVersionNumber() : (sub != null ? sub.getPlanVersionNumber() : 1));
        inv.setBillingPeriodStart(req.billingPeriodStart() != null ? req.billingPeriodStart() : now);
        inv.setBillingPeriodEnd(req.billingPeriodEnd() != null ? req.billingPeriodEnd() : now.plus(30, ChronoUnit.DAYS));
        inv.setIssueDate(now);
        inv.setDueDate(now.plus(Math.max(1, paymentTerms), ChronoUnit.DAYS));
        if (!"DRAFT".equals(inv.getStatus())) {
            inv.setFinalizedAt(now);
        }
        inv.setCurrency(currency);
        inv.setSubtotal(subtotal);
        inv.setDiscountTotal(discountTotal);
        inv.setTaxTotal(tax.taxAmount());
        inv.setTotalAmount(tax.grossTotal());
        inv.setAmountPaid(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        inv.setAmountDue(tax.grossTotal());
        inv.setCouponCode(appliedCoupon);
        inv.setTaxCode(tax.taxCode());
        inv.setTaxBreakdownJson(writeJsonSafe(tax.breakdown()));
        inv.setBillingSnapshotJson(writeJsonSafe(Map.of(
                "seller_name", settings.getLegalEntityName(),
                "seller_address", settings.getLegalEntityAddress(),
                "seller_tax_id", settings.getLegalTaxId(),
                "buyer_name", profile != null ? profile.getLegalName() : "Tenant " + req.tenantId(),
                "buyer_email", profile != null ? profile.getBillingEmail() : "",
                "buyer_tax_id", profile != null && profile.getTaxId() != null ? profile.getTaxId() : ""
        )));
        inv.setIdempotencyKey(req.idempotencyKey());
        inv.setNotes(req.notes());
        SubscriptionInvoiceEntity savedInv = invoiceRepository.saveAndFlush(inv);

        List<SubscriptionInvoiceLineEntity> savedLines = new ArrayList<>();
        for (InvoiceLineInput l : inputLines) {
            SubscriptionInvoiceLineEntity line = new SubscriptionInvoiceLineEntity();
            line.setTenantId(req.tenantId());
            line.setInvoiceId(savedInv.getId());
            line.setLineType(l.lineType() != null ? l.lineType().toUpperCase(Locale.ROOT) : "SUBSCRIPTION");
            line.setDescription(l.description());
            BigDecimal qty = l.quantity() != null ? l.quantity() : BigDecimal.ONE;
            BigDecimal unit = l.unitPrice() != null ? l.unitPrice() : BigDecimal.ZERO;
            line.setQuantity(qty);
            line.setUnitPrice(unit);
            line.setLineTotal(qty.multiply(unit).setScale(2, RoundingMode.HALF_UP));
            line.setPeriodStart(l.periodStart());
            line.setPeriodEnd(l.periodEnd());
            savedLines.add(lineRepository.save(line));
        }

        if (appliedCoupon != null) {
            taxAndCouponService.recordRedemption(req.tenantId(), appliedCoupon, savedInv.getId(), discountTotal, currency, actorId);
        }

        auditService.record(req.tenantId(), actorId, actorUsername, "PLATFORM_ADMIN",
                "INVOICE_GENERATED", "SUBSCRIPTION_INVOICE", savedInv.getInvoiceNumber(),
                null, Map.of("invoice_number", savedInv.getInvoiceNumber(), "total", savedInv.getTotalAmount(), "status", savedInv.getStatus()),
                req.notes());
        return new InvoiceDetailView(savedInv, savedLines, List.of());
    }

    @Transactional
    public SubscriptionInvoiceEntity finalizeInvoice(UUID invoiceId, UUID actorId, String actorUsername) {
        SubscriptionInvoiceEntity inv = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"));
        if (!"DRAFT".equals(inv.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Only DRAFT invoices can be finalized");
        }
        inv.setStatus("ISSUED");
        inv.setFinalizedAt(Instant.now());
        SubscriptionInvoiceEntity saved = invoiceRepository.saveAndFlush(inv);
        auditService.record(inv.getTenantId(), actorId, actorUsername, "PLATFORM_ADMIN",
                "INVOICE_FINALIZED", "SUBSCRIPTION_INVOICE", inv.getInvoiceNumber(),
                Map.of("status", "DRAFT"), Map.of("status", "ISSUED"), "Finalized invoice");
        return saved;
    }

    @Transactional
    public SubscriptionInvoiceEntity voidInvoice(UUID invoiceId, String reason, UUID actorId, String actorUsername) {
        SubscriptionInvoiceEntity inv = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"));
        if ("PAID".equals(inv.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Paid invoices are immutable and cannot be voided — issue a credit note or refund instead");
        }
        String prev = inv.getStatus();
        inv.setStatus("VOID");
        inv.setVoidedAt(Instant.now());
        inv.setAmountDue(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        SubscriptionInvoiceEntity saved = invoiceRepository.saveAndFlush(inv);
        auditService.record(inv.getTenantId(), actorId, actorUsername, "PLATFORM_ADMIN",
                "INVOICE_VOIDED", "SUBSCRIPTION_INVOICE", inv.getInvoiceNumber(),
                Map.of("status", prev), Map.of("status", "VOID"), reason);
        return saved;
    }

    @Transactional
    public SubscriptionCreditNoteEntity issueCreditNote(
            UUID invoiceId, BigDecimal amount, String reason, UUID actorId, String actorUsername
    ) {
        SubscriptionInvoiceEntity inv = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"));
        if (amount == null || amount.signum() <= 0 || amount.compareTo(inv.getTotalAmount()) > 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Credit note amount must be > 0 and <= invoice total");
        }
        SubscriptionBillingSettingsEntity settings = settingsRepository.findById("DEFAULT")
                .orElseGet(SubscriptionBillingSettingsEntity::new);
        long seqVal = invoiceRepository.nextInvoiceSequenceValue();
        String cnNumber = settings.getCreditNotePrefix() + "-" + Instant.now().atZone(ZoneOffset.UTC).getYear()
                + "-" + String.format("%06d", seqVal);

        SubscriptionCreditNoteEntity cn = new SubscriptionCreditNoteEntity();
        cn.setTenantId(inv.getTenantId());
        cn.setInvoiceId(inv.getId());
        cn.setCreditNoteNumber(cnNumber);
        cn.setAmount(amount.setScale(2, RoundingMode.HALF_UP));
        cn.setCurrency(inv.getCurrency());
        cn.setReason(reason != null && !reason.isBlank() ? reason : "Invoice adjustment credit note");
        cn.setStatus("APPLIED");
        cn.setIssuedBy(actorId);
        cn.setIssuedByUsername(actorUsername != null ? actorUsername : "platform-admin");
        SubscriptionCreditNoteEntity saved = creditNoteRepository.saveAndFlush(cn);

        BigDecimal remainingDue = inv.getAmountDue().subtract(cn.getAmount()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        inv.setAmountDue(remainingDue);
        if (remainingDue.signum() == 0 && !"PAID".equals(inv.getStatus())) {
            inv.setStatus("PAID");
            inv.setPaidAt(Instant.now());
        }
        invoiceRepository.save(inv);

        auditService.record(inv.getTenantId(), actorId, actorUsername, "PLATFORM_ADMIN",
                "CREDIT_NOTE_ISSUED", "SUBSCRIPTION_CREDIT_NOTE", saved.getCreditNoteNumber(),
                null, Map.of("invoice_number", inv.getInvoiceNumber(), "credit_amount", saved.getAmount()), saved.getReason());
        return saved;
    }

    @Transactional
    public SubscriptionInvoiceEntity applyPaymentToInvoice(UUID invoiceId, BigDecimal paidAmount) {
        SubscriptionInvoiceEntity inv = invoiceRepository.findById(invoiceId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Invoice not found"));
        BigDecimal newPaid = inv.getAmountPaid().add(paidAmount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal newDue = inv.getTotalAmount().subtract(newPaid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        inv.setAmountPaid(newPaid);
        inv.setAmountDue(newDue);
        if (newDue.signum() == 0) {
            inv.setStatus("PAID");
            inv.setPaidAt(Instant.now());
        } else if (newPaid.signum() > 0) {
            inv.setStatus("PARTIALLY_PAID");
        }
        return invoiceRepository.saveAndFlush(inv);
    }

    /** Generates a real printable PDF invoice using Apache PDFBox. */
    @Transactional(readOnly = true)
    public byte[] renderInvoicePdf(UUID invoiceId, UUID scopedTenantId) {
        InvoiceDetailView detail = getInvoiceDetail(invoiceId, scopedTenantId);
        SubscriptionInvoiceEntity inv = detail.invoice();
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage(PDRectangle.A4);
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
                PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);

                float y = 780f;
                cs.beginText();
                cs.setFont(bold, 18);
                cs.newLineAtOffset(50, y);
                cs.showText("COMMERCIAL TAX INVOICE");
                cs.endText();

                y -= 28;
                writeLine(cs, regular, 10, 50, y, "Invoice Number: " + inv.getInvoiceNumber() + "   |   Status: " + inv.getStatus());
                y -= 16;
                writeLine(cs, regular, 10, 50, y, "Issue Date: " + DATE_FMT.format(inv.getIssueDate()) + "   |   Due Date: " + DATE_FMT.format(inv.getDueDate()));
                y -= 16;
                writeLine(cs, regular, 10, 50, y, "Plan: " + (inv.getPlanCode() != null ? inv.getPlanCode() : "N/A") + " (v" + inv.getPlanVersionNumber() + ")   |   Currency: " + inv.getCurrency());

                y -= 30;
                writeLine(cs, bold, 11, 50, y, "Line Items");
                y -= 18;
                for (SubscriptionInvoiceLineEntity line : detail.lines()) {
                    writeLine(cs, regular, 10, 50, y,
                            line.getDescription() + "  |  Qty: " + line.getQuantity()
                                    + "  |  Unit: " + inv.getCurrency() + " " + line.getUnitPrice()
                                    + "  |  Total: " + inv.getCurrency() + " " + line.getLineTotal());
                    y -= 16;
                    if (y < 140) break;
                }

                y -= 16;
                writeLine(cs, regular, 10, 50, y, "Subtotal: " + inv.getCurrency() + " " + inv.getSubtotal());
                y -= 15;
                writeLine(cs, regular, 10, 50, y, "Discount: -" + inv.getCurrency() + " " + inv.getDiscountTotal());
                y -= 15;
                writeLine(cs, regular, 10, 50, y, "Tax (" + (inv.getTaxCode() != null ? inv.getTaxCode() : "NONE") + "): " + inv.getCurrency() + " " + inv.getTaxTotal());
                y -= 18;
                writeLine(cs, bold, 12, 50, y, "Total: " + inv.getCurrency() + " " + inv.getTotalAmount()
                        + "   |   Paid: " + inv.getCurrency() + " " + inv.getAmountPaid()
                        + "   |   Amount Due: " + inv.getCurrency() + " " + inv.getAmountDue());
            }
            doc.save(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to generate invoice PDF", ex);
        }
    }

    private void writeLine(PDPageContentStream cs, PDType1Font font, float size, float x, float y, String text) throws IOException {
        cs.beginText();
        cs.setFont(font, size);
        cs.newLineAtOffset(x, y);
        cs.showText(text.replaceAll("[^\\x20-\\x7E]", " "));
        cs.endText();
    }

    private String writeJsonSafe(Object obj) {
        try { return objectMapper.writeValueAsString(obj); }
        catch (Exception ex) { return "{}"; }
    }
}
