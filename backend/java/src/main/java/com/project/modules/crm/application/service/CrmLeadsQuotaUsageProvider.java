package com.project.modules.crm.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class CrmLeadsQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.crm.infrastructure.repository.CrmLeadRepository repository;

    public CrmLeadsQuotaUsageProvider(com.project.modules.crm.infrastructure.repository.CrmLeadRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "CRM_LEADS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantId(tenantId);
    }
}
