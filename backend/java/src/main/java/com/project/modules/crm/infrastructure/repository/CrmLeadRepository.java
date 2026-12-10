package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmLeadEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmLeadRepository extends JpaRepository<CrmLeadEntity, UUID> {
    List<CrmLeadEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<CrmLeadEntity> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);
    Optional<CrmLeadEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantId(java.util.UUID tenantId);

}
