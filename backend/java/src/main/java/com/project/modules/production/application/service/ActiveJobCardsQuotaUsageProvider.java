package com.project.modules.production.application.service;

import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.subscriptionmanagement.api.QuotaUsageProvider;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/** Counts job cards that are still open or in production (excludes completed/locked/deleted). */
@Component
public class ActiveJobCardsQuotaUsageProvider implements QuotaUsageProvider {

    private static final List<JobCardStatus> ACTIVE_STATUSES = List.of(JobCardStatus.OPEN, JobCardStatus.IN_PRODUCTION);

    private final JobCardRepository jobCardRepository;

    public ActiveJobCardsQuotaUsageProvider(JobCardRepository jobCardRepository) {
        this.jobCardRepository = jobCardRepository;
    }

    @Override
    public String quotaCode() {
        return "PRODUCTION_ACTIVE_JOBS";
    }

    @Override
    public long countUsage(UUID tenantId) {
        return jobCardRepository.countByTenantIdAndStatusInAndDeletedAtIsNull(tenantId, ACTIVE_STATUSES);
    }
}
