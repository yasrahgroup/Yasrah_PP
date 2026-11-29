package com.project.modules.tenancy.infrastructure.repository;

import com.project.modules.tenancy.domain.model.TenantEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface TenantRepository extends JpaRepository<TenantEntity, UUID> {
    Optional<TenantEntity> findBySlug(String slug);
    Optional<TenantEntity> findByCustomDomainIgnoreCase(String customDomain);
    boolean existsBySlug(String slug);
    boolean existsByCustomDomainIgnoreCase(String customDomain);
}
