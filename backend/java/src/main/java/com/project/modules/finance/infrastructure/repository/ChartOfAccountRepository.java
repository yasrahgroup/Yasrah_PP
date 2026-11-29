package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.ChartOfAccountEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChartOfAccountRepository extends JpaRepository<ChartOfAccountEntity, UUID> {
    List<ChartOfAccountEntity> findByTenantIdOrderByAccountCodeAsc(UUID tenantId);
    Optional<ChartOfAccountEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<ChartOfAccountEntity> findByTenantIdAndAccountCode(UUID tenantId, String accountCode);
    Optional<ChartOfAccountEntity> findFirstByTenantIdAndSubTypeAndActiveTrue(UUID tenantId, String subType);
}
