package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CustomerContactEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CustomerContactRepository extends JpaRepository<CustomerContactEntity, UUID> {
    List<CustomerContactEntity> findByTenantIdAndCustomerIdOrderByPrimaryDescFullNameAsc(UUID tenantId, UUID customerId);
    Optional<CustomerContactEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
