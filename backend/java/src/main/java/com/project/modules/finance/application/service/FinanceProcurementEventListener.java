package com.project.modules.finance.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.finance.application.service.FinanceService.CreateJournalEntryRequest;
import com.project.modules.finance.application.service.FinanceService.JournalLineRequest;
import com.project.modules.finance.domain.model.ChartOfAccountEntity;
import com.project.modules.finance.infrastructure.repository.ChartOfAccountRepository;
import com.project.modules.procurement.domain.event.SupplierInvoiceApprovedEvent;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.tenancy.api.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
public class FinanceProcurementEventListener {

    private static final Logger log = LoggerFactory.getLogger(FinanceProcurementEventListener.class);
    private final FinanceService financeService;
    private final ChartOfAccountRepository coaRepository;
    private final OutboxPublisher outboxPublisher;
    private final ObjectMapper objectMapper;

    public FinanceProcurementEventListener(FinanceService financeService, ChartOfAccountRepository coaRepository) {
        this(financeService, coaRepository, null, new ObjectMapper());
    }

    @Autowired
    public FinanceProcurementEventListener(
            FinanceService financeService,
            ChartOfAccountRepository coaRepository,
            ObjectProvider<OutboxPublisher> outboxPublisherProvider,
            ObjectProvider<ObjectMapper> objectMapperProvider
    ) {
        this(
                financeService,
                coaRepository,
                outboxPublisherProvider != null ? outboxPublisherProvider.getIfAvailable() : null,
                objectMapperProvider != null && objectMapperProvider.getIfAvailable() != null
                        ? objectMapperProvider.getIfAvailable()
                        : new ObjectMapper()
        );
    }

    public FinanceProcurementEventListener(
            FinanceService financeService,
            ChartOfAccountRepository coaRepository,
            OutboxPublisher outboxPublisher,
            ObjectMapper objectMapper
    ) {
        this.financeService = financeService;
        this.coaRepository = coaRepository;
        this.outboxPublisher = outboxPublisher;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onSupplierInvoiceApproved(SupplierInvoiceApprovedEvent event) {
        if (event.totalAmount() == null || event.totalAmount().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        UUID tenantId = event.tenantId() != null ? event.tenantId() : TenantContext.currentOrDefault();
        UUID previousTenant = TenantContext.getTenantId();
        TenantContext.setTenantId(tenantId);
        try {
            financeService.ensureDefaultCoa(tenantId);
            UUID invAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "INVENTORY")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            UUID inputVatAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "INPUT_VAT")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            UUID apAcc = coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, "ACCOUNTS_PAYABLE")
                    .map(ChartOfAccountEntity::getId).orElse(null);
            if (invAcc == null || apAcc == null) {
                enqueueOutboxFailure(tenantId, event, "Missing default INVENTORY or ACCOUNTS_PAYABLE COA account");
                return;
            }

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
            enqueueOutboxFailure(tenantId, event, ex.getMessage());
        } finally {
            TenantContext.setTenantId(previousTenant);
        }
    }

    private void enqueueOutboxFailure(UUID tenantId, SupplierInvoiceApprovedEvent event, String errorMessage) {
        if (outboxPublisher == null || event.invoiceId() == null) {
            return;
        }
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("tenant_id", tenantId.toString());
            payload.put("invoice_id", event.invoiceId().toString());
            payload.put("invoice_number", event.invoiceNumber());
            payload.put("total_amount", event.totalAmount());
            payload.put("error", errorMessage != null ? errorMessage : "GL auto-post failed");
            outboxPublisher.publish(
                    UUID.randomUUID(),
                    "finance.supplier_invoice.gl_posting_failed",
                    "SUPPLIER_INVOICE",
                    event.invoiceId(),
                    MDC.get("correlationId"),
                    objectMapper.writeValueAsString(payload)
            );
        } catch (Exception outboxEx) {
            log.error("Failed to enqueue GL posting failure to outbox for invoice {}: {}",
                    event.invoiceNumber(), outboxEx.getMessage());
        }
    }
}
