package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EngineeringDesignRevisionRepository extends JpaRepository<EngineeringDesignRevisionEntity, UUID> {
    List<EngineeringDesignRevisionEntity> findByTenantIdAndDesignIdOrderByRevisionNoDesc(UUID tenantId, UUID designId);
    Optional<EngineeringDesignRevisionEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
