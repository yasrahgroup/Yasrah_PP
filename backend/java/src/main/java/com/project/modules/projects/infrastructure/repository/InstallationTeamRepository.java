package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.InstallationTeamEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstallationTeamRepository extends JpaRepository<InstallationTeamEntity, UUID> {
    List<InstallationTeamEntity> findByTenantIdOrderByNameAsc(UUID tenantId);
    Optional<InstallationTeamEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
