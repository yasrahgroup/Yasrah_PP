package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dModelDto;
import com.project.modules.glass3dstudio.application.service.Glass3dModelService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/models")
@Tag(name = "Glass 3D Studio - Models", description = "Glass 3D Model Management")
public class Glass3dModelController {
    private final Glass3dModelService modelService;

    public Glass3dModelController(Glass3dModelService modelService) {
        this.modelService = modelService;
    }

    @GetMapping
    @Operation(summary = "Get all active models")
    public ResponseEntity<List<Glass3dModelDto>> getAllModels() {
        return ResponseEntity.ok(modelService.getAllActiveModels());
    }

    @GetMapping("/category/{categoryId}")
    @Operation(summary = "Get models by category")
    public ResponseEntity<List<Glass3dModelDto>> getModelsByCategory(@PathVariable UUID categoryId) {
        return ResponseEntity.ok(modelService.getModelsByCategory(categoryId));
    }

    @GetMapping("/product/{productId}")
    @Operation(summary = "Get models by product")
    public ResponseEntity<List<Glass3dModelDto>> getModelsByProduct(@PathVariable UUID productId) {
        return ResponseEntity.ok(modelService.getModelsByProduct(productId));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get model by ID")
    public ResponseEntity<Glass3dModelDto> getModelById(@PathVariable UUID id) {
        Glass3dModelDto model = modelService.getModelById(id);
        if (model == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(model);
    }

    @PostMapping
    @Operation(summary = "Create new model")
    public ResponseEntity<Glass3dModelDto> createModel(@RequestBody Glass3dModelDto dto) {
        return ResponseEntity.ok(modelService.createModel(dto));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update model")
    public ResponseEntity<Glass3dModelDto> updateModel(
            @PathVariable UUID id,
            @RequestBody Glass3dModelDto dto) {
        return ResponseEntity.ok(modelService.updateModel(id, dto));
    }

    @PostMapping("/{id}/publish")
    @Operation(summary = "Publish model")
    public ResponseEntity<Glass3dModelDto> publishModel(@PathVariable UUID id) {
        return ResponseEntity.ok(modelService.publishModel(id));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete model")
    public ResponseEntity<Void> deleteModel(@PathVariable UUID id) {
        modelService.deleteModel(id);
        return ResponseEntity.noContent().build();
    }
}
