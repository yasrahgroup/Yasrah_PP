package com.project.modules.sitesurvey.infrastructure.repository;

import com.project.modules.sitesurvey.domain.model.SiteSurveyOpeningEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SiteSurveyOpeningRepository extends JpaRepository<SiteSurveyOpeningEntity, UUID> {
    List<SiteSurveyOpeningEntity> findBySurveyIdAndRevisionOrderByOpeningCodeAsc(UUID surveyId, Integer revision);
}
