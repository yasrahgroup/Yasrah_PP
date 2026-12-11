package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.QuotaReservationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuotaReservationRepository extends JpaRepository<QuotaReservationEntity, UUID> {

    Optional<QuotaReservationEntity> findByTenantIdAndQuotaCodeAndIdempotencyKey(
            UUID tenantId, String quotaCode, String idempotencyKey);

    List<QuotaReservationEntity> findByTenantIdAndQuotaCodeAndStatus(
            UUID tenantId, String quotaCode, String status);
}
