package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.ProductionOrderEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductionOrderRepository extends JpaRepository<ProductionOrderEntity, UUID>, JpaSpecificationExecutor<ProductionOrderEntity> {
    Optional<ProductionOrderEntity> findByOrderNo(String orderNo);
    Optional<ProductionOrderEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<ProductionOrderEntity> findByOrderNoStartingWithOrderByOrderNoDesc(String prefix);
}
