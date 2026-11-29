package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.ExpenseEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExpenseRepository extends JpaRepository<ExpenseEntity, UUID> {
    List<ExpenseEntity> findByTenantIdOrderByExpenseDateDescCreatedAtDesc(UUID tenantId);
    Optional<ExpenseEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
