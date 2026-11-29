package com.project.modules.companymanagement.infrastructure.repository;

import com.project.modules.companymanagement.domain.model.CompanySettingsEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface CompanySettingsRepository extends JpaRepository<CompanySettingsEntity, UUID> {
}
