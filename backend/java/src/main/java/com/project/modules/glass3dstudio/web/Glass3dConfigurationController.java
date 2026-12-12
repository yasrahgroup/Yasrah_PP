package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/configurations")
public class Glass3dConfigurationController {

    private final Glass3dConfigurationService configurationService;

    public Glass3dConfigurationController(Glass3dConfigurationService configurationService) {
        this.configurationService = configurationService;
    }

    private static final String VIEW_AUTH =
            "@authz.hasPermission(authentication, 'GLASS3D.VIEW')";

    @GetMapping
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dConfigurationDto>> getAllConfigurations() {
        return ResponseEntity.ok(configurationService.getAllConfigurations());
    }

    @GetMapping("/customer/{customerId}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsByCustomer(@PathVariable UUID customerId) {
        return ResponseEntity.ok(configurationService.getConfigurationsByCustomer(customerId));
    }

    @GetMapping("/quotation/{quotationId}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsByQuotation(@PathVariable UUID quotationId) {
        return ResponseEntity.ok(configurationService.getConfigurationsByQuotation(quotationId));
    }

    @GetMapping("/sales-order/{salesOrderId}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsBySalesOrder(@PathVariable UUID salesOrderId) {
        return ResponseEntity.ok(configurationService.getConfigurationsBySalesOrder(salesOrderId));
    }

    @GetMapping("/templates")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dConfigurationDto>> getTemplates() {
        return ResponseEntity.ok(configurationService.getTemplates());
    }

    @GetMapping("/{id}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<Glass3dConfigurationDto> getConfigurationById(@PathVariable UUID id) {
        return ResponseEntity.ok(configurationService.getConfigurationById(id));
    }

    @PostMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.MANAGE') or @authz.hasPermission(authentication, 'SALES.QUOTATION.CREATE')")
    public ResponseEntity<Glass3dConfigurationDto> createConfiguration(
            @RequestBody Glass3dConfigurationDto dto,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(configurationService.createConfiguration(dto, actorId));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<Glass3dConfigurationDto> updateConfiguration(
            @PathVariable UUID id,
            @RequestBody Glass3dConfigurationDto dto
    ) {
        return ResponseEntity.ok(configurationService.updateConfiguration(id, dto));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<Glass3dConfigurationDto> approveConfiguration(
            @PathVariable UUID id,
            @RequestParam(required = false) String notes,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID approverId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(configurationService.approveConfiguration(id, approverId, notes));
    }

    @PostMapping("/{id}/clone")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.MANAGE') or @authz.hasPermission(authentication, 'SALES.QUOTATION.CREATE')")
    public ResponseEntity<Glass3dConfigurationDto> cloneConfiguration(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(configurationService.cloneConfiguration(id, actorId));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<Void> deleteConfiguration(@PathVariable UUID id) {
        configurationService.deleteConfiguration(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/geometry-validation")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.VIEW') or @authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<java.util.Map<String, Object>> validateGeometry(@PathVariable UUID id) {
        return ResponseEntity.ok(configurationService.validateManufacturabilityGeometry(id));
    }

    @GetMapping(value = "/{id}/production-drawing.svg", produces = "image/svg+xml")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.VIEW') or @authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<String> productionDrawingSvg(@PathVariable UUID id) {
        return ResponseEntity.ok(configurationService.generateProductionDrawingSvg(id));
    }

    @GetMapping("/{id}/render-scene")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS3D.VIEW') or @authz.hasPermission(authentication, 'GLASS3D.MANAGE')")
    public ResponseEntity<java.util.Map<String, Object>> renderSceneSpec(@PathVariable UUID id) {
        return ResponseEntity.ok(configurationService.getRenderSceneSpec(id));
    }
}
