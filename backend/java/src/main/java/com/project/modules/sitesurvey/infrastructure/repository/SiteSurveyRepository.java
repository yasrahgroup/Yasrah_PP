package com.project.modules.sitesurvey.infrastructure.repository;

import com.project.modules.sitesurvey.domain.model.SiteSurveyEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SiteSurveyRepository extends JpaRepository<SiteSurveyEntity, UUID> {
    List<SiteSurveyEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<SiteSurveyEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
