package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.VatReturnEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface VatReturnRepository extends JpaRepository<VatReturnEntity, UUID> {
    List<VatReturnEntity> findByTenantIdOrderByPeriodToDescCreatedAtDesc(UUID tenantId);
}
