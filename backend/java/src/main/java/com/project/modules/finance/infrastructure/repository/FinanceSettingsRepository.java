package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.FinanceSettingsEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface FinanceSettingsRepository extends JpaRepository<FinanceSettingsEntity, UUID> {
}
