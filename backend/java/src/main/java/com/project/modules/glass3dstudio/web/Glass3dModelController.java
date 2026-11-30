package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.dto.Glass3dModelDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dModelVersionDto;
import com.project.modules.glass3dstudio.application.service.Glass3dModelService;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/models")
public class Glass3dModelController {

    private final Glass3dModelService modelService;

    public Glass3dModelController(Glass3dModelService modelService) {
        this.modelService = modelService;
    }

    private static final String VIEW_AUTH =
            "hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','SALES_MANAGER','SALES_EXECUTIVE','ESTIMATOR','QUALITY_MANAGER','QC','ASSEMBLY_OPERATOR') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE') or hasAuthority('PERM_GLASS3D.VIEW')";

    @GetMapping
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dModelDto>> getAllModels() {
        return ResponseEntity.ok(modelService.getAllModels());
    }

    @GetMapping("/category/{categoryId}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dModelDto>> getModelsByCategory(@PathVariable UUID categoryId) {
        return ResponseEntity.ok(modelService.getModelsByCategory(categoryId));
    }

    @GetMapping("/product/{productId}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dModelDto>> getModelsByProduct(@PathVariable UUID productId) {
        return ResponseEntity.ok(modelService.getModelsByProduct(productId));
    }

    @GetMapping("/{id}")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<Glass3dModelDto> getModelById(@PathVariable UUID id) {
        return ResponseEntity.ok(modelService.getModelById(id));
    }

    @GetMapping("/{id}/file")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<byte[]> downloadModelFile(@PathVariable UUID id) {
        byte[] data = modelService.downloadModelFile(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"model-" + id + ".glb\"")
                .contentType(MediaType.parseMediaType("model/gltf-binary"))
                .body(data);
    }

    @GetMapping("/{id}/versions")
    @PreAuthorize(VIEW_AUTH)
    public ResponseEntity<List<Glass3dModelVersionDto>> getModelVersions(@PathVariable UUID id) {
        return ResponseEntity.ok(modelService.getModelVersions(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','ESTIMATOR','SALES_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dModelDto> createModel(
            @RequestBody Glass3dModelDto dto,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(modelService.createModel(dto, actorId));
    }

    @PostMapping(value = "/{id}/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','ESTIMATOR','SALES_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dModelDto> uploadModelFile(
            @PathVariable UUID id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "thumbnail", required = false) MultipartFile thumbnail,
            @RequestParam(value = "changeNotes", required = false) String changeNotes,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(modelService.uploadModelFile(id, file, thumbnail, changeNotes, actorId));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','ESTIMATOR','SALES_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dModelDto> updateModel(
            @PathVariable UUID id,
            @RequestBody Glass3dModelDto dto
    ) {
        return ResponseEntity.ok(modelService.updateModel(id, dto));
    }

    @PostMapping("/{id}/publish")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','PRODUCTION_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Glass3dModelDto> publishModel(@PathVariable UUID id) {
        return ResponseEntity.ok(modelService.publishModel(id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE')")
    public ResponseEntity<Void> deleteModel(@PathVariable UUID id) {
        modelService.deleteModel(id);
        return ResponseEntity.noContent().build();
    }
}
