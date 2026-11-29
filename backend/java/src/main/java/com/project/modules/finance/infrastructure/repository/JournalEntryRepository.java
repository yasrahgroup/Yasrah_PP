package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.JournalEntryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface JournalEntryRepository extends JpaRepository<JournalEntryEntity, UUID> {
    List<JournalEntryEntity> findByTenantIdOrderByEntryDateDescCreatedAtDesc(UUID tenantId);
    Optional<JournalEntryEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
