package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmSupportTicketEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmSupportTicketRepository extends JpaRepository<CrmSupportTicketEntity, UUID> {
    List<CrmSupportTicketEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<CrmSupportTicketEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
