package com.project.modules.production.api;

import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Resolves a job card by either its own UUID or its parent production order UUID.
 */
@Component
public class JobCardLookupHelper {

    private final JobCardRepository jobCardRepository;

    public JobCardLookupHelper(JobCardRepository jobCardRepository) {
        this.jobCardRepository = jobCardRepository;
    }

    public JobCardEntity resolveRequired(UUID jobCardIdOrOrderId) {
        return jobCardRepository.findById(jobCardIdOrOrderId)
                .or(() -> jobCardRepository.findByProductionOrderId(jobCardIdOrOrderId))
                .orElseThrow(() -> new BusinessRuleException("Job card not found"));
    }

    public UUID resolveOptionalId(UUID jobCardIdOrOrderId) {
        return jobCardRepository.findById(jobCardIdOrOrderId)
                .or(() -> jobCardRepository.findByProductionOrderId(jobCardIdOrOrderId))
                .map(JobCardEntity::getId)
                .orElse(null);
    }
}
