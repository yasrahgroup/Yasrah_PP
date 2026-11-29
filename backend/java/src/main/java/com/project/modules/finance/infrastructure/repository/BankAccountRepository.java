package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.BankAccountEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BankAccountRepository extends JpaRepository<BankAccountEntity, UUID> {
    List<BankAccountEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<BankAccountEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
