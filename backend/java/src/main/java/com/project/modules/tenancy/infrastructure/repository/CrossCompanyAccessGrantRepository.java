package com.project.modules.tenancy.infrastructure.repository;

import com.project.modules.tenancy.domain.model.CrossCompanyAccessGrantEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CrossCompanyAccessGrantRepository extends JpaRepository<CrossCompanyAccessGrantEntity, UUID> {
    List<CrossCompanyAccessGrantEntity> findByAdminUserIdAndTargetTenantIdAndRevokedAtIsNull(
            UUID adminUserId, UUID targetTenantId);
    List<CrossCompanyAccessGrantEntity> findTop50ByOrderByGrantedAtDesc();
}
