package com.project.modules.finance.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class FinanceInvoicesQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.finance.infrastructure.repository.InvoiceRepository repository;

    public FinanceInvoicesQuotaUsageProvider(com.project.modules.finance.infrastructure.repository.InvoiceRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "FINANCE_INVOICES";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantId(tenantId);
    }
}
