package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dVersionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface Glass3dVersionRepository extends JpaRepository<Glass3dVersionEntity, UUID> {
    List<Glass3dVersionEntity> findByCompanyIdAndModelIdOrderByVersionNumberDesc(UUID companyId, UUID modelId);
}
