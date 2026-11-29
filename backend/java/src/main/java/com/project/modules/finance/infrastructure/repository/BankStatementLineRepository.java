package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.BankStatementLineEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BankStatementLineRepository extends JpaRepository<BankStatementLineEntity, UUID> {
    List<BankStatementLineEntity> findByTenantIdAndBankAccountIdOrderByStatementDateDesc(UUID tenantId, UUID bankAccountId);
    Optional<BankStatementLineEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
