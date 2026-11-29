package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmFollowUpEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmFollowUpRepository extends JpaRepository<CrmFollowUpEntity, UUID> {
    List<CrmFollowUpEntity> findByTenantIdOrderByScheduledAtAsc(UUID tenantId);
    List<CrmFollowUpEntity> findByTenantIdAndCustomerIdOrderByScheduledAtDesc(UUID tenantId, UUID customerId);
    Optional<CrmFollowUpEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
