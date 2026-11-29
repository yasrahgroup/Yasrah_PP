package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.CreditDebitNoteEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CreditDebitNoteRepository extends JpaRepository<CreditDebitNoteEntity, UUID> {
    List<CreditDebitNoteEntity> findByTenantIdOrderByIssueDateDescCreatedAtDesc(UUID tenantId);
    Optional<CreditDebitNoteEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
