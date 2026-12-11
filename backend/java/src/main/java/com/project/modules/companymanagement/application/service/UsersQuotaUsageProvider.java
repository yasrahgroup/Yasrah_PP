package com.project.modules.companymanagement.application.service;

import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class UsersQuotaUsageProvider implements QuotaUsageProvider {

    private final com.project.modules.identity.infrastructure.repository.UserRepository repository;

    public UsersQuotaUsageProvider(com.project.modules.identity.infrastructure.repository.UserRepository repository) {
        this.repository = repository;
    }

    @Override
    public String quotaCode() {
        return "USERS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return repository.countByTenantIdAndActiveTrue(tenantId);
    }
}
