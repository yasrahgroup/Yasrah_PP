package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassBomRoutingRuleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GlassBomRoutingRuleRepository extends JpaRepository<GlassBomRoutingRuleEntity, UUID> {
    List<GlassBomRoutingRuleEntity> findByTenantIdAndActiveTrueOrderBySequenceOrderAscRuleCodeAsc(UUID tenantId);
    List<GlassBomRoutingRuleEntity> findByTenantIdOrderBySequenceOrderAscRuleCodeAsc(UUID tenantId);
    Optional<GlassBomRoutingRuleEntity> findByTenantIdAndRuleCode(UUID tenantId, String ruleCode);
}
