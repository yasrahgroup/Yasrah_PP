package com.project.modules.subscriptionmanagement.web.controller;

import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionAuditService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionInvoiceService;
import com.project.modules.subscriptionmanagement.application.service.TaxAndCouponService;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','PLATFORM_ADMIN','PLATFORM_FINANCE_ADMIN')")
public class InvoiceAndBillingController {

    private final SubscriptionInvoiceService invoiceService;
    private final TaxAndCouponService taxAndCouponService;
    private final SubscriptionCreditNoteRepository creditNoteRepository;
    private final SubscriptionBillingProfileRepository billingProfileRepository;
    private final SubscriptionTaxConfigRepository taxConfigRepository;
    private final SubscriptionBillingSettingsRepository settingsRepository;
    private final SubscriptionAuditService auditService;

    public InvoiceAndBillingController(
            SubscriptionInvoiceService invoiceService,
            TaxAndCouponService taxAndCouponService,
            SubscriptionCreditNoteRepository creditNoteRepository,
            SubscriptionBillingProfileRepository billingProfileRepository,
            SubscriptionTaxConfigRepository taxConfigRepository,
            SubscriptionBillingSettingsRepository settingsRepository,
            SubscriptionAuditService auditService
    ) {
        this.invoiceService = invoiceService;
        this.taxAndCouponService = taxAndCouponService;
        this.creditNoteRepository = creditNoteRepository;
        this.billingProfileRepository = billingProfileRepository;
        this.taxConfigRepository = taxConfigRepository;
        this.settingsRepository = settingsRepository;
        this.auditService = auditService;
    }

    @GetMapping("/invoices")
    public List<SubscriptionInvoiceEntity> listInvoices(@RequestParam(required = false) UUID tenantId) {
        return invoiceService.listInvoices(tenantId);
    }

    @GetMapping("/invoices/{invoiceId}")
    public SubscriptionInvoiceService.InvoiceDetailView getInvoice(@PathVariable UUID invoiceId) {
        return invoiceService.getInvoiceDetail(invoiceId, null);
    }

    @PostMapping("/invoices")
    public SubscriptionInvoiceService.InvoiceDetailView generateInvoice(
            @RequestBody SubscriptionInvoiceService.CreateInvoiceRequest req,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return invoiceService.generateInvoice(req, actorId(principal), actorName(principal));
    }

    @PostMapping("/invoices/{invoiceId}/finalize")
    public SubscriptionInvoiceEntity finalizeInvoice(
            @PathVariable UUID invoiceId,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return invoiceService.finalizeInvoice(invoiceId, actorId(principal), actorName(principal));
    }

    @PostMapping("/invoices/{invoiceId}/void")
    public SubscriptionInvoiceEntity voidInvoice(
            @PathVariable UUID invoiceId,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return invoiceService.voidInvoice(invoiceId, body != null ? body.get("reason") : null,
                actorId(principal), actorName(principal));
    }

    @PostMapping("/invoices/{invoiceId}/credit-notes")
    public SubscriptionCreditNoteEntity issueCreditNote(
            @PathVariable UUID invoiceId,
            @RequestBody Map<String, Object> body,
            @AuthenticationPrincipal UserDetails principal
    ) {
        BigDecimal amt = new BigDecimal(String.valueOf(body.get("amount")));
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")) : "Credit note adjustment";
        return invoiceService.issueCreditNote(invoiceId, amt, reason, actorId(principal), actorName(principal));
    }

    @GetMapping("/invoices/{invoiceId}/pdf")
    public ResponseEntity<byte[]> downloadPdf(@PathVariable UUID invoiceId) {
        byte[] pdf = invoiceService.renderInvoicePdf(invoiceId, null);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"invoice-" + invoiceId + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping("/credit-notes")
    public List<SubscriptionCreditNoteEntity> listCreditNotes(@RequestParam(required = false) UUID tenantId) {
        return tenantId != null
                ? creditNoteRepository.findByTenantIdOrderByIssuedAtDesc(tenantId)
                : creditNoteRepository.findAllByOrderByIssuedAtDesc();
    }

    @GetMapping("/billing-profiles")
    public List<SubscriptionBillingProfileEntity> listBillingProfiles() {
        return billingProfileRepository.findAll();
    }

    @PutMapping("/billing-profiles/{tenantId}")
    public SubscriptionBillingProfileEntity upsertBillingProfile(
            @PathVariable UUID tenantId,
            @RequestBody SubscriptionBillingProfileEntity payload,
            @AuthenticationPrincipal UserDetails principal
    ) {
        SubscriptionBillingProfileEntity entity = billingProfileRepository.findByTenantId(tenantId)
                .orElseGet(SubscriptionBillingProfileEntity::new);
        entity.setTenantId(tenantId);
        entity.setLegalName(payload.getLegalName());
        entity.setBillingEmail(payload.getBillingEmail());
        entity.setBillingContactName(payload.getBillingContactName());
        entity.setBillingPhone(payload.getBillingPhone());
        entity.setAddressLine1(payload.getAddressLine1());
        entity.setAddressLine2(payload.getAddressLine2());
        entity.setCity(payload.getCity());
        entity.setStateRegion(payload.getStateRegion());
        entity.setPostalCode(payload.getPostalCode());
        entity.setCountryCode(payload.getCountryCode() != null ? payload.getCountryCode() : "AE");
        entity.setTaxId(payload.getTaxId());
        entity.setTaxExempt(payload.isTaxExempt());
        entity.setTaxExemptionReason(payload.getTaxExemptionReason());
        entity.setPreferredCurrency(payload.getPreferredCurrency() != null ? payload.getPreferredCurrency() : "AED");
        entity.setInvoiceDeliveryPref(payload.getInvoiceDeliveryPref() != null ? payload.getInvoiceDeliveryPref() : "EMAIL_PDF");
        entity.setPaymentTermsDays(Math.max(1, payload.getPaymentTermsDays()));
        SubscriptionBillingProfileEntity saved = billingProfileRepository.save(entity);
        auditService.record(tenantId, actorId(principal), actorName(principal), "PLATFORM_ADMIN",
                "BILLING_PROFILE_UPDATED", "BILLING_PROFILE", tenantId.toString(),
                null, Map.of("legal_name", saved.getLegalName(), "tax_exempt", saved.isTaxExempt()), "Updated customer billing profile");
        return saved;
    }

    @GetMapping("/tax/configs")
    public List<SubscriptionTaxConfigEntity> listTaxConfigs() {
        return taxConfigRepository.findAll();
    }

    @PostMapping("/tax/configs")
    public SubscriptionTaxConfigEntity saveTaxConfig(
            @RequestBody SubscriptionTaxConfigEntity cfg,
            @AuthenticationPrincipal UserDetails principal
    ) {
        return taxAndCouponService.saveTaxConfig(cfg, actorId(principal), actorName(principal));
    }

    @PostMapping("/tax/calculate")
    public TaxAndCouponService.TaxCalculationResult calculateTax(@RequestBody Map<String, Object> body) {
        BigDecimal amt = new BigDecimal(String.valueOf(body.getOrDefault("amount", "0")));
        String taxCode = body.get("tax_code") != null ? String.valueOf(body.get("tax_code")) : null;
        UUID tenantId = body.get("tenant_id") != null && !String.valueOf(body.get("tenant_id")).isBlank()
                ? UUID.fromString(String.valueOf(body.get("tenant_id"))) : null;
        Boolean inclusive = body.get("inclusive") instanceof Boolean b ? b : null;
        return taxAndCouponService.calculateTax(amt, taxCode, tenantId, inclusive);
    }

    @GetMapping("/settings")
    public SubscriptionBillingSettingsEntity getSettings() {
        return settingsRepository.findById("DEFAULT").orElseGet(SubscriptionBillingSettingsEntity::new);
    }

    @PutMapping("/settings")
    public SubscriptionBillingSettingsEntity updateSettings(
            @RequestBody SubscriptionBillingSettingsEntity payload,
            @AuthenticationPrincipal UserDetails principal
    ) {
        payload.setId("DEFAULT");
        SubscriptionBillingSettingsEntity saved = settingsRepository.save(payload);
        auditService.record(null, actorId(principal), actorName(principal), "PLATFORM_ADMIN",
                "BILLING_SETTINGS_UPDATED", "BILLING_SETTINGS", "DEFAULT",
                null, Map.of("invoice_prefix", saved.getInvoicePrefix(), "trial_policy", saved.getTrialExpiryPolicy()),
                "Updated global billing settings");
        return saved;
    }

    private UUID actorId(UserDetails p) { return p instanceof UserPrincipal up ? up.getId() : null; }
    private String actorName(UserDetails p) { return p != null ? p.getUsername() : "platform-admin"; }
}
