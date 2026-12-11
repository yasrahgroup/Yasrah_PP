package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.NcrEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NcrRepository extends JpaRepository<NcrEntity, UUID> {
    Optional<NcrEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<NcrEntity> findByTenantIdAndNcrNumber(UUID tenantId, String ncrNumber);
    List<NcrEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<NcrEntity> findByTenantIdAndJobCardIdOrderByCreatedAtDesc(UUID tenantId, UUID jobCardId);
    List<NcrEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);
}
