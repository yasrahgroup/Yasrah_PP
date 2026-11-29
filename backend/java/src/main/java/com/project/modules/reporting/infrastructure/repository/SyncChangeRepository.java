package com.project.modules.reporting.infrastructure.repository;

import com.project.modules.reporting.domain.model.SyncChangeEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SyncChangeRepository extends JpaRepository<SyncChangeEntity, Long> {
    List<SyncChangeEntity> findByIdGreaterThanOrderByIdAsc(Long cursor, Pageable pageable);
    Optional<SyncChangeEntity> findTopByOrderByIdDesc();
}
