package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.GlassRemnantEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassRemnantEventRepository extends JpaRepository<GlassRemnantEventEntity, UUID> {
    List<GlassRemnantEventEntity> findByTenantIdAndRemnantIdOrderByCreatedAtDesc(UUID tenantId, UUID remnantId);
}
