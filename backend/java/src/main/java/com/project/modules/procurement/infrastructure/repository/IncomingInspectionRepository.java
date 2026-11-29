package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.IncomingInspectionEntity;
import com.project.modules.procurement.domain.model.InspectionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface IncomingInspectionRepository extends JpaRepository<IncomingInspectionEntity, UUID> {

    Optional<IncomingInspectionEntity> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndInspectionNumber(UUID tenantId, String inspectionNumber);

    List<IncomingInspectionEntity> findAllByTenantIdOrderByInspectedAtDesc(UUID tenantId);

    List<IncomingInspectionEntity> findByTenantIdAndStatusIn(UUID tenantId, List<InspectionStatus> statuses);

    List<IncomingInspectionEntity> findByGrnId(UUID grnId);
}
