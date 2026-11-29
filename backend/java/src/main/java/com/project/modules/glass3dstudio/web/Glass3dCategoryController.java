package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dCategoryDto;
import com.project.modules.glass3dstudio.application.service.Glass3dCategoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/categories")
@Tag(name = "Glass 3D Studio - Categories", description = "Glass 3D Category Management")
public class Glass3dCategoryController {
    private final Glass3dCategoryService categoryService;

    public Glass3dCategoryController(Glass3dCategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    @Operation(summary = "Get all active categories")
    public ResponseEntity<List<Glass3dCategoryDto>> getAllCategories() {
        return ResponseEntity.ok(categoryService.getAllActiveCategories());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get category by ID")
    public ResponseEntity<Glass3dCategoryDto> getCategoryById(@PathVariable UUID id) {
        Glass3dCategoryDto category = categoryService.getCategoryById(id);
        if (category == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(category);
    }

    @PostMapping
    @Operation(summary = "Create new category")
    public ResponseEntity<Glass3dCategoryDto> createCategory(@RequestBody Glass3dCategoryDto dto) {
        return ResponseEntity.ok(categoryService.createCategory(dto));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update category")
    public ResponseEntity<Glass3dCategoryDto> updateCategory(
            @PathVariable UUID id,
            @RequestBody Glass3dCategoryDto dto) {
        return ResponseEntity.ok(categoryService.updateCategory(id, dto));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete category")
    public ResponseEntity<Void> deleteCategory(@PathVariable UUID id) {
        categoryService.deleteCategory(id);
        return ResponseEntity.noContent().build();
    }
}
