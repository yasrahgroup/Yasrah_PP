package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.InstallationTeamMemberEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstallationTeamMemberRepository extends JpaRepository<InstallationTeamMemberEntity, UUID> {
    List<InstallationTeamMemberEntity> findByTenantIdAndTeamIdOrderByFullNameAsc(UUID tenantId, UUID teamId);
    List<InstallationTeamMemberEntity> findByTenantIdOrderByFullNameAsc(UUID tenantId);
    Optional<InstallationTeamMemberEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
