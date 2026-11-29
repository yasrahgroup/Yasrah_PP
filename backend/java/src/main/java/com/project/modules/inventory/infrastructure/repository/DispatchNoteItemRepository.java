package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.DispatchNoteItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface DispatchNoteItemRepository extends JpaRepository<DispatchNoteItemEntity, UUID> {
    List<DispatchNoteItemEntity> findByDispatchNoteIdOrderByCreatedAtAsc(UUID dispatchNoteId);
}
