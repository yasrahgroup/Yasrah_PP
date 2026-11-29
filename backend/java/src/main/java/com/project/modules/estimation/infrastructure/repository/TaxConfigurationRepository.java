package com.project.modules.estimation.infrastructure.repository;

import com.project.modules.estimation.domain.model.TaxConfigurationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TaxConfigurationRepository extends JpaRepository<TaxConfigurationEntity, UUID> {
    List<TaxConfigurationEntity> findByTenantIdAndActiveTrueOrderByTaxNameAsc(UUID tenantId);
    Optional<TaxConfigurationEntity> findByTenantIdAndTaxCode(UUID tenantId, String taxCode);
    Optional<TaxConfigurationEntity> findFirstByTenantIdAndIsDefaultTrue(UUID tenantId);
}
