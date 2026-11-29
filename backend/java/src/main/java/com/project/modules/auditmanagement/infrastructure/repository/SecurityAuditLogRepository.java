package com.project.modules.auditmanagement.infrastructure.repository;

import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SecurityAuditLogRepository extends JpaRepository<SecurityAuditLogEntity, Long> {
    List<SecurityAuditLogEntity> findByCompanyIdOrderByCreatedAtDesc(UUID companyId, Pageable pageable);
    List<SecurityAuditLogEntity> findByEventTypeOrderByCreatedAtDesc(String eventType, Pageable pageable);
    List<SecurityAuditLogEntity> findByOutcomeOrderByCreatedAtDesc(String outcome, Pageable pageable);
}
