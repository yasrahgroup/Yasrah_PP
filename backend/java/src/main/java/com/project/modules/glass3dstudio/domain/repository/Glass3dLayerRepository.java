package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dLayerEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface Glass3dLayerRepository extends JpaRepository<Glass3dLayerEntity, UUID> {
    List<Glass3dLayerEntity> findByConfigurationIdOrderByLayerSequenceAsc(UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}
