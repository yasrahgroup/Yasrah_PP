package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.JournalEntryLineEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface JournalEntryLineRepository extends JpaRepository<JournalEntryLineEntity, UUID> {
    List<JournalEntryLineEntity> findByJournalEntryId(UUID journalEntryId);
    List<JournalEntryLineEntity> findByTenantIdOrderByIdAsc(UUID tenantId);
    List<JournalEntryLineEntity> findByTenantIdAndAccountId(UUID tenantId, UUID accountId);
}
