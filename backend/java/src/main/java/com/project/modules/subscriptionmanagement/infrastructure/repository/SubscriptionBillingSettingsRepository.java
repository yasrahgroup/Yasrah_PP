package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionBillingSettingsEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionBillingSettingsRepository extends JpaRepository<SubscriptionBillingSettingsEntity, String> {
}
