package com.project.modules.companymanagement.application.service;

import com.project.modules.companymanagement.domain.model.CompanySettingsEntity;
import com.project.modules.companymanagement.infrastructure.repository.CompanySettingsRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

/**
 * Manages tenant-scoped company configuration persisted in PostgreSQL and isolated by TenantContext.
 */
@Service
public class CompanySettingsService {

    private static final String DEFAULT_COMPANY_NAME = "Glass ERP Plant";
    private static final String DEFAULT_TIMEZONE = "Asia/Dubai";
    private static final String DEFAULT_CURRENCY_CODE = "USD";
    private static final String DEFAULT_LANGUAGE = "en";

    public record CompanySettingsView(
            UUID tenantId,
            String companyName,
            String timezone,
            String currencyCode,
            String language
    ) {}

    public record TenantLanguageView(String language, String direction) {}

    private final CompanySettingsRepository companySettingsRepository;
    private final FeatureAccessService featureAccessService;
    private final SecurityAuditService securityAuditService;

    @Autowired
    public CompanySettingsService(
            CompanySettingsRepository companySettingsRepository,
            FeatureAccessService featureAccessService,
            SecurityAuditService securityAuditService
    ) {
        this.companySettingsRepository = companySettingsRepository;
        this.featureAccessService = featureAccessService;
        this.securityAuditService = securityAuditService;
    }

    public CompanySettingsService(CompanySettingsRepository companySettingsRepository) {
        this(companySettingsRepository, null, null);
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
                        DEFAULT_CURRENCY_CODE,
                        DEFAULT_LANGUAGE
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

    @Transactional(readOnly = true)
    public TenantLanguageView getEffectiveLanguage() {
        UUID tenantId = TenantContext.currentOrDefault();
        if (featureAccessService != null && !featureAccessService.isEnabledForTenant(tenantId, "LANGUAGE_ENABLED")) {
            return new TenantLanguageView("en", "ltr");
        }
        String language = companySettingsRepository.findById(tenantId)
                .map(CompanySettingsEntity::getLanguage)
                .filter(value -> "en".equals(value) || "ar".equals(value))
                .orElse(DEFAULT_LANGUAGE);
        return new TenantLanguageView(language, "ar".equals(language) ? "rtl" : "ltr");
    }

    @Transactional
    public TenantLanguageView updateLanguage(String language) {
        if (!"en".equals(language) && !"ar".equals(language)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Language must be either en or ar");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        if (featureAccessService != null && !featureAccessService.isEnabledForTenant(tenantId, "LANGUAGE_ENABLED")) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "LANGUAGE_ENABLED is disabled");
        }

        CompanySettingsEntity entity = companySettingsRepository.findById(tenantId)
                .orElseGet(() -> {
                    CompanySettingsEntity created = new CompanySettingsEntity();
                    created.setTenantId(tenantId);
                    return created;
                });
        String previousLanguage = entity.getLanguage();
        entity.setLanguage(language);
        companySettingsRepository.save(entity);

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        UUID userId = authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal
                ? principal.getId() : null;
        String username = authentication != null ? authentication.getName() : null;
        if (securityAuditService != null) securityAuditService.recordAudit(new SecurityAuditService.AuditEventRequest(
                userId, username, null, tenantId, "COMPANY_MANAGEMENT", "LANGUAGE_ENABLED",
                previousLanguage, language, null, "Tenant language preference changed",
                "API", "SUCCESS", "TENANT_LANGUAGE_CHANGED", null,
                java.util.Map.of("tenant_id", tenantId.toString(), "language", language)
        ));
        return new TenantLanguageView(language, "ar".equals(language) ? "rtl" : "ltr");
    }

    private CompanySettingsView toView(CompanySettingsEntity entity) {
        return new CompanySettingsView(
                entity.getTenantId(),
                entity.getCompanyName(),
                entity.getTimezone(),
                entity.getCurrencyCode(),
                entity.getLanguage()
        );
    }
}
