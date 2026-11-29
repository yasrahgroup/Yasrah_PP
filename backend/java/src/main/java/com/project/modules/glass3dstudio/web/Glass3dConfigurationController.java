package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/configurations")
@Tag(name = "Glass 3D Studio - Configurations", description = "Glass 3D Configuration Management")
public class Glass3dConfigurationController {
    private final Glass3dConfigurationService configurationService;

    public Glass3dConfigurationController(Glass3dConfigurationService configurationService) {
        this.configurationService = configurationService;
    }

    @GetMapping
    @Operation(summary = "Get all configurations")
    public ResponseEntity<List<Glass3dConfigurationDto>> getAllConfigurations() {
        return ResponseEntity.ok(configurationService.getAllConfigurations());
    }

    @GetMapping("/customer/{customerId}")
    @Operation(summary = "Get configurations by customer")
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsByCustomer(@PathVariable UUID customerId) {
        return ResponseEntity.ok(configurationService.getConfigurationsByCustomer(customerId));
    }

    @GetMapping("/quotation/{quotationId}")
    @Operation(summary = "Get configurations by quotation")
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsByQuotation(@PathVariable UUID quotationId) {
        return ResponseEntity.ok(configurationService.getConfigurationsByQuotation(quotationId));
    }

    @GetMapping("/sales-order/{salesOrderId}")
    @Operation(summary = "Get configurations by sales order")
    public ResponseEntity<List<Glass3dConfigurationDto>> getConfigurationsBySalesOrder(@PathVariable UUID salesOrderId) {
        return ResponseEntity.ok(configurationService.getConfigurationsBySalesOrder(salesOrderId));
    }

    @GetMapping("/templates")
    @Operation(summary = "Get template configurations")
    public ResponseEntity<List<Glass3dConfigurationDto>> getTemplates() {
        return ResponseEntity.ok(configurationService.getTemplates());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get configuration by ID")
    public ResponseEntity<Glass3dConfigurationDto> getConfigurationById(@PathVariable UUID id) {
        return ResponseEntity.ok(configurationService.getConfigurationById(id));
    }

    @PostMapping
    @Operation(summary = "Create new configuration")
    public ResponseEntity<Glass3dConfigurationDto> createConfiguration(@RequestBody Glass3dConfigurationDto dto) {
        return ResponseEntity.ok(configurationService.createConfiguration(dto));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update configuration")
    public ResponseEntity<Glass3dConfigurationDto> updateConfiguration(
            @PathVariable UUID id,
            @RequestBody Glass3dConfigurationDto dto) {
        return ResponseEntity.ok(configurationService.updateConfiguration(id, dto));
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Approve configuration")
    public ResponseEntity<Glass3dConfigurationDto> approveConfiguration(
            @PathVariable UUID id,
            @RequestParam UUID approvedBy) {
        return ResponseEntity.ok(configurationService.approveConfiguration(id, approvedBy));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete configuration")
    public ResponseEntity<Void> deleteConfiguration(@PathVariable UUID id) {
        configurationService.deleteConfiguration(id);
        return ResponseEntity.noContent().build();
    }
}
