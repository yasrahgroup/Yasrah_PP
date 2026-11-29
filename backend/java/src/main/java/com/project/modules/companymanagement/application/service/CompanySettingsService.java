package com.project.modules.companymanagement.application.service;

import com.project.modules.companymanagement.domain.model.CompanySettingsEntity;
import com.project.modules.companymanagement.infrastructure.repository.CompanySettingsRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Manages tenant-scoped company configuration persisted in PostgreSQL and isolated by TenantContext.
 */
@Service
public class CompanySettingsService {

    private static final String DEFAULT_COMPANY_NAME = "Glass ERP Plant";
    private static final String DEFAULT_TIMEZONE = "Asia/Dubai";
    private static final String DEFAULT_CURRENCY_CODE = "USD";

    public record CompanySettingsView(
            UUID tenantId,
            String companyName,
            String timezone,
            String currencyCode
    ) {}

    private final CompanySettingsRepository companySettingsRepository;

    public CompanySettingsService(CompanySettingsRepository companySettingsRepository) {
        this.companySettingsRepository = companySettingsRepository;
    }

    @Transactional(readOnly = true)
    public CompanySettingsView getCurrentSettings() {
        UUID tenantId = TenantContext.currentOrDefault();
        return companySettingsRepository.findById(tenantId)
                .map(this::toView)
                .orElseGet(() -> new CompanySettingsView(
                        tenantId,
                        DEFAULT_COMPANY_NAME,
                        DEFAULT_TIMEZONE,
                        DEFAULT_CURRENCY_CODE
                ));
    }

    @Transactional
    public CompanySettingsView updateCurrentSettings(String companyName, String timezone, String currencyCode) {
        UUID tenantId = TenantContext.currentOrDefault();
        CompanySettingsEntity entity = companySettingsRepository.findById(tenantId)
                .orElseGet(() -> {
                    CompanySettingsEntity created = new CompanySettingsEntity();
                    created.setTenantId(tenantId);
                    return created;
                });

        entity.setCompanyName(companyName != null && !companyName.isBlank() ? companyName.trim() : DEFAULT_COMPANY_NAME);
        entity.setTimezone(timezone != null && !timezone.isBlank() ? timezone.trim() : DEFAULT_TIMEZONE);
        entity.setCurrencyCode(currencyCode != null && !currencyCode.isBlank() ? currencyCode.trim().toUpperCase() : DEFAULT_CURRENCY_CODE);

        return toView(companySettingsRepository.save(entity));
    }

    private CompanySettingsView toView(CompanySettingsEntity entity) {
        return new CompanySettingsView(
                entity.getTenantId(),
                entity.getCompanyName(),
                entity.getTimezone(),
                entity.getCurrencyCode()
        );
    }
}
