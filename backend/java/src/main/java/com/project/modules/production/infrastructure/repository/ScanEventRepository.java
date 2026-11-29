package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.ScanEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.UUID;

public interface ScanEventRepository extends JpaRepository<ScanEventEntity, Long>, JpaSpecificationExecutor<ScanEventEntity> {
    List<ScanEventEntity> findByJobCardIdOrderByScannedAtAsc(UUID jobCardId);
}
