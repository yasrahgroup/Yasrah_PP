package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.GlassPassportEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GlassPassportRepository extends JpaRepository<GlassPassportEntity, UUID> {
    Optional<GlassPassportEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<GlassPassportEntity> findByQrToken(UUID qrToken);
    Optional<GlassPassportEntity> findByQrTokenAndTenantId(UUID qrToken, UUID tenantId);
    Optional<GlassPassportEntity> findByTenantIdAndPassportCode(UUID tenantId, String passportCode);
    List<GlassPassportEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<GlassPassportEntity> findByTenantIdAndJobCardIdOrderByLiteIndexAsc(UUID tenantId, UUID jobCardId);
    List<GlassPassportEntity> findByTenantIdAndProductionOrderIdOrderByLiteIndexAsc(UUID tenantId, UUID productionOrderId);
}
