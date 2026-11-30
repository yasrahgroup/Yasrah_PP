package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface Glass3dConfigurationRepository extends JpaRepository<Glass3dConfigurationEntity, UUID> {
    List<Glass3dConfigurationEntity> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);
    List<Glass3dConfigurationEntity> findByCompanyIdAndCustomerIdOrderByCreatedAtDesc(UUID companyId, UUID customerId);
    List<Glass3dConfigurationEntity> findByCompanyIdAndQuotationId(UUID companyId, UUID quotationId);
    List<Glass3dConfigurationEntity> findByCompanyIdAndSalesOrderId(UUID companyId, UUID salesOrderId);
    List<Glass3dConfigurationEntity> findByCompanyIdAndProductId(UUID companyId, UUID productId);
    List<Glass3dConfigurationEntity> findByCompanyIdAndStatus(UUID companyId, String status);
    List<Glass3dConfigurationEntity> findByCompanyIdAndIsTemplateTrue(UUID companyId);
    Optional<Glass3dConfigurationEntity> findByIdAndCompanyId(UUID id, UUID companyId);
    Optional<Glass3dConfigurationEntity> findByCompanyIdAndCode(UUID companyId, String code);
    boolean existsByCompanyIdAndCode(UUID companyId, String code);
}
