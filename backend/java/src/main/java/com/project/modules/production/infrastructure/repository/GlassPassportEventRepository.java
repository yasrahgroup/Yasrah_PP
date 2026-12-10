package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.GlassPassportEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassPassportEventRepository extends JpaRepository<GlassPassportEventEntity, UUID> {
    List<GlassPassportEventEntity> findByTenantIdAndPassportIdOrderByRecordedAtAsc(UUID tenantId, UUID passportId);
}
