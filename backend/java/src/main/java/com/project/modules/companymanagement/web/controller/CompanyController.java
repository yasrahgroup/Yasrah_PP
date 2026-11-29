package com.project.modules.companymanagement.web.controller;

import com.project.modules.companymanagement.application.service.CompanySettingsService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/company/settings")
public class CompanyController {

    private final CompanySettingsService companySettingsService;

    public CompanyController(CompanySettingsService companySettingsService) {
        this.companySettingsService = companySettingsService;
    }

    public record UpdateCompanySettingsRequest(String companyName, String timezone, String currencyCode) {}

    @GetMapping
    @PreAuthorize("hasAnyRole('COMPANY_SUPER_ADMIN','ADMIN','MANAGER')")
    public CompanySettingsService.CompanySettingsView getSettings() {
        return companySettingsService.getCurrentSettings();
    }

    @PutMapping
    @PreAuthorize("hasAnyRole('COMPANY_SUPER_ADMIN','ADMIN','MANAGER')")
    public CompanySettingsService.CompanySettingsView updateSettings(@RequestBody UpdateCompanySettingsRequest req) {
        return companySettingsService.updateCurrentSettings(req.companyName(), req.timezone(), req.currencyCode());
    }
}
