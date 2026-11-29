package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.SalesOrderAmendmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SalesOrderAmendmentRepository extends JpaRepository<SalesOrderAmendmentEntity, UUID> {
    List<SalesOrderAmendmentEntity> findBySalesOrderIdOrderByAmendmentNoDesc(UUID salesOrderId);
}
