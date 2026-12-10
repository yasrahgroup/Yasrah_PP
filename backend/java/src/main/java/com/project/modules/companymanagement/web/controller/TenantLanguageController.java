package com.project.modules.companymanagement.web.controller;

import com.project.modules.companymanagement.application.service.CompanySettingsService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/tenants/language")
public class TenantLanguageController {

    private final CompanySettingsService companySettingsService;

    public TenantLanguageController(CompanySettingsService companySettingsService) {
        this.companySettingsService = companySettingsService;
    }

    public record UpdateTenantLanguageRequest(String language) {}

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public CompanySettingsService.TenantLanguageView getTenantLanguage() {
        return companySettingsService.getEffectiveLanguage();
    }

    @PostMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN')")
    public CompanySettingsService.TenantLanguageView updateTenantLanguage(@RequestBody UpdateTenantLanguageRequest req) {
        return companySettingsService.updateLanguage(req != null ? req.language() : null);
    }
}
