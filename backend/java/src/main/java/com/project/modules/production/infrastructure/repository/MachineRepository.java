package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface MachineRepository extends JpaRepository<MachineEntity, UUID> {
    List<MachineEntity> findByTenantIdOrderByMachineCodeAsc(UUID tenantId);
}
