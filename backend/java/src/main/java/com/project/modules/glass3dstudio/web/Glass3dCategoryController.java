package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dCategoryDto;
import com.project.modules.glass3dstudio.application.service.Glass3dCategoryService;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/categories")
public class Glass3dCategoryController {

    private final Glass3dCategoryService categoryService;

    public Glass3dCategoryController(Glass3dCategoryService categoryService) {
        this.categoryService = categoryService;
    }

    private static final String VIEW_AUTH =
            "hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','SALES_MANAGER','SALES_EXECUTIVE','ESTIMATOR','QUALITY_MANAGER','QC','ASSEMBLY_OPERATOR') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE') or hasAuthority('PERM_GLASS3D.VIEW')";

    @GetMapping
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dCategoryDto>> getAllCategories() {
        return ResponseEntity.ok(categoryService.getAllCategories());
    }

    @GetMapping("/{id}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<Glass3dCategoryDto> getCategoryById(@PathVariable UUID id) {
        return ResponseEntity.ok(categoryService.getCategoryById(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','ESTIMATOR','SALES_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dCategoryDto> createCategory(
            @RequestBody Glass3dCategoryDto dto,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(categoryService.createCategory(dto, actorId));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','ESTIMATOR','SALES_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dCategoryDto> updateCategory(
            @PathVariable UUID id,
            @RequestBody Glass3dCategoryDto dto
    ) {
        return ResponseEntity.ok(categoryService.updateCategory(id, dto));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Void> deleteCategory(@PathVariable UUID id) {
        categoryService.deleteCategory(id);
        return ResponseEntity.noContent().build();
    }
}
