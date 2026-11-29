package com.project.modules.sitesurvey.infrastructure.repository;

import com.project.modules.sitesurvey.domain.model.SiteSurveyAttachmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SiteSurveyAttachmentRepository extends JpaRepository<SiteSurveyAttachmentEntity, UUID> {
    List<SiteSurveyAttachmentEntity> findBySurveyIdOrderByUploadedAtDesc(UUID surveyId);
}
