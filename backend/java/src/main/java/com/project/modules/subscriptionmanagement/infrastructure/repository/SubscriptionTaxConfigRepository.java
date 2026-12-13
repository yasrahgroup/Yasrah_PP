package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionTaxConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionTaxConfigRepository extends JpaRepository<SubscriptionTaxConfigEntity, UUID> {
    Optional<SubscriptionTaxConfigEntity> findByTaxCode(String taxCode);
    List<SubscriptionTaxConfigEntity> findByActiveTrueOrderByJurisdictionCountryAsc();
    List<SubscriptionTaxConfigEntity> findByJurisdictionCountryAndActiveTrue(String jurisdictionCountry);
}
