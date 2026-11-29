package com.project.modules.finance.application.service;

import com.project.modules.finance.application.service.FinanceService.CreateJournalEntryRequest;
import com.project.modules.finance.application.service.FinanceService.JournalLineRequest;
import com.project.modules.finance.domain.model.ChartOfAccountEntity;
import com.project.modules.finance.infrastructure.repository.ChartOfAccountRepository;
import com.project.modules.procurement.domain.event.SupplierInvoiceApprovedEvent;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Component
public class FinanceProcurementEventListener {

    private static final Logger log = LoggerFactory.getLogger(FinanceProcurementEventListener.class);
    private final FinanceService financeService;
    private final ChartOfAccountRepository coaRepository;

    public FinanceProcurementEventListener(FinanceService financeService, ChartOfAccountRepository coaRepository) {
        this.financeService = financeService;
        this.coaRepository = coaRepository;
    }

    @EventListener
    public void onSupplierInvoiceApproved(SupplierInvoiceApprovedEvent event) {
        if (event.totalAmount() == null || event.totalAmount().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        try {
            UUID tenantId = event.tenantId() != null ? event.tenantId() : TenantContext.currentOrDefault();
            financeService.ensureDefaultCoa(tenantId);
            UUID invAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "INVENTORY")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            UUID inputVatAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "INPUT_VAT")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            UUID apAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "ACCOUNTS_PAYABLE")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            if (invAcc == null || apAcc == null) return;

            BigDecimal tax = event.taxAmount() != null ? event.taxAmount() : BigDecimal.ZERO;
            BigDecimal net = event.totalAmount().subtract(tax).max(BigDecimal.ZERO);

            List<JournalLineRequest> lines = new ArrayList<>();
            if (net.compareTo(BigDecimal.ZERO) > 0) {
                lines.add(new JournalLineRequest(invAcc, "Supplier Invoice " + event.invoiceNumber(), net, BigDecimal.ZERO));
            }
            if (inputVatAcc != null && tax.compareTo(BigDecimal.ZERO) > 0) {
                lines.add(new JournalLineRequest(inputVatAcc, "Input VAT " + event.invoiceNumber(), tax, BigDecimal.ZERO));
            }
            lines.add(new JournalLineRequest(apAcc, "AP " + event.invoiceNumber(), BigDecimal.ZERO, event.totalAmount()));

            financeService.createJournalEntry(new CreateJournalEntryRequest(
                    event.invoiceDate(), "SUPPLIER_INVOICE", event.invoiceId(),
                    "Supplier Invoice " + event.invoiceNumber(), lines
            ), event.actorId());
        } catch (Exception ex) {
            log.warn("Failed to auto-post GL for supplier invoice {}: {}", event.invoiceNumber(), ex.getMessage());
        }
    }
}
