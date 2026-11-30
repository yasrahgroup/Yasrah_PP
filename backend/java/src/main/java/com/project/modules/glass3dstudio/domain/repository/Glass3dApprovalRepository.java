package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dApprovalEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface Glass3dApprovalRepository extends JpaRepository<Glass3dApprovalEntity, UUID> {
    List<Glass3dApprovalEntity> findByCompanyIdAndConfigurationIdOrderByCreatedAtDesc(UUID companyId, UUID configurationId);
}
