package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.AfterSalesServiceTicketEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AfterSalesServiceTicketRepository extends JpaRepository<AfterSalesServiceTicketEntity, UUID> {
    List<AfterSalesServiceTicketEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<AfterSalesServiceTicketEntity> findByTenantIdAndProjectIdOrderByCreatedAtDesc(UUID tenantId, UUID projectId);
    Optional<AfterSalesServiceTicketEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
