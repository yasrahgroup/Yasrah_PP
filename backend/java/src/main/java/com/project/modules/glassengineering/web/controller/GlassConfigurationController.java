package com.project.modules.glassengineering.web.controller;

import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.*;
import com.project.modules.glassengineering.application.service.GlassConfigurationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/glass-configurations")
public class GlassConfigurationController {

    private final GlassConfigurationService service;

    public GlassConfigurationController(GlassConfigurationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public GlassConfigurationResponse create(@Valid @RequestBody GlassConfigurationCreateRequest request) {
        return service.create(request);
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public List<GlassConfigurationResponse> list() {
        return service.list();
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public GlassConfigurationResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public GlassConfigurationResponse update(
            @PathVariable UUID id,
            @Valid @RequestBody GlassConfigurationUpdateRequest request
    ) {
        return service.update(id, request);
    }

    @PostMapping("/{id}/validate")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public GlassValidationResult validate(@PathVariable UUID id) {
        return service.validate(id);
    }

    @PostMapping("/{id}/generate-bom-routing")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public BomAndRoutingResult generateBomAndRouting(@PathVariable UUID id) {
        return service.generateBomAndRouting(id);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public GlassConfigurationResponse approve(
            @PathVariable UUID id,
            @RequestBody(required = false) GlassConfigurationApproveRequest request
    ) {
        return service.approve(id, request);
    }

    @GetMapping("/operations")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public List<OperationCatalogResponse> listOperations() {
        return service.listOperations();
    }

    @PostMapping("/operations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public OperationCatalogResponse createOperation(@Valid @RequestBody OperationCatalogCreateRequest request) {
        return service.createOperation(request);
    }

    @GetMapping("/rules")
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public List<BomRoutingRuleResponse> listRules() {
        return service.listRules();
    }

    @PostMapping("/rules")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'GLASS.CONFIG.MANAGE', 'GLASS_CONFIGURATOR')")
    public BomRoutingRuleResponse createRule(@Valid @RequestBody BomRoutingRuleCreateRequest request) {
        return service.createRule(request);
    }
}
