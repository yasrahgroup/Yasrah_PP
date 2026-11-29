package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.QuotationItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface QuotationItemRepository extends JpaRepository<QuotationItemEntity, UUID> {
    List<QuotationItemEntity> findByQuotationIdAndRevisionNoOrderByLineNoAsc(UUID quotationId, Integer revisionNo);
}
