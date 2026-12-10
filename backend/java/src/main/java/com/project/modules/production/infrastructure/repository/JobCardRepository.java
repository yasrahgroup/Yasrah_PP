package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface JobCardRepository extends JpaRepository<JobCardEntity, UUID> {
    Optional<JobCardEntity> findByProductionOrderId(UUID productionOrderId);
    List<JobCardEntity> findByProductionOrderIdIn(Collection<UUID> productionOrderIds);
    Optional<JobCardEntity> findByJobCardNo(String jobCardNo);
    Optional<JobCardEntity> findByQrToken(UUID qrToken);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT jc FROM JobCardEntity jc WHERE jc.qrToken = :qrToken")
    Optional<JobCardEntity> findByQrTokenForUpdate(@Param("qrToken") UUID qrToken);

    List<JobCardEntity> findByJobCardNoStartingWithOrderByJobCardNoDesc(String prefix);
    List<JobCardEntity> findByDeletedAtIsNullOrderByCreatedAtDesc();
    List<JobCardEntity> findByDeletedAtIsNullAndStatusOrderByCreatedAtDesc(JobCardStatus status);
    long countByTenantIdAndStatusInAndDeletedAtIsNull(java.util.UUID tenantId, java.util.Collection<com.project.modules.production.domain.model.JobCardStatus> statuses);

}
