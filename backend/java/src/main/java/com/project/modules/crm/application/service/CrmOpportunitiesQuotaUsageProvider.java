package com.project.modules.crm.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class CrmOpportunitiesQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.crm.infrastructure.repository.CrmOpportunityRepository repository;

    public CrmOpportunitiesQuotaUsageProvider(com.project.modules.crm.infrastructure.repository.CrmOpportunityRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "CRM_OPPORTUNITIES";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantId(tenantId);
    }
}
