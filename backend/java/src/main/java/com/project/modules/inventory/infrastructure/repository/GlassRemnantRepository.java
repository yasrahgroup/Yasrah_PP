package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.GlassRemnantEntity;
import com.project.modules.inventory.domain.model.GlassRemnantStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GlassRemnantRepository extends JpaRepository<GlassRemnantEntity, UUID> {
    List<GlassRemnantEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<GlassRemnantEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, GlassRemnantStatus status);
    Optional<GlassRemnantEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<GlassRemnantEntity> findByTenantIdAndRemnantCode(UUID tenantId, String remnantCode);
    List<GlassRemnantEntity> findByTenantIdAndStatusAndThicknessMmOrderByAreaM2Asc(
            UUID tenantId, GlassRemnantStatus status, BigDecimal thicknessMm
    );
}
