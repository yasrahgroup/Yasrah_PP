package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.service.Glass3dExportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/export")
public class Glass3dExportController {

    private final Glass3dExportService exportService;

    public Glass3dExportController(Glass3dExportService exportService) {
        this.exportService = exportService;
    }

    private static final String EXPORT_AUTH =
            "hasAnyRole('PLATFORM_SUPER_ADMIN','COMPANY_OWNER','COMPANY_SUPER_ADMIN','COMPANY_ADMIN','ADMIN','MANAGER','DEPARTMENT_MANAGER','PRODUCTION_MANAGER','SALES_MANAGER','SALES_EXECUTIVE','ESTIMATOR','QUALITY_MANAGER') or hasAuthority('PERM_GLASS_ENGINEERING.MANAGE') or hasAuthority('PERM_GLASS3D.EXPORT')";

    @GetMapping("/configuration/{id}/json")
    @PreAuthorize(EXPORT_AUTH)
    public ResponseEntity<byte[]> exportConfigurationAsJson(@PathVariable UUID id) {
        byte[] data = exportService.exportConfigurationAsJson(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glass3d-config-" + id + ".json\"")
                .contentType(MediaType.APPLICATION_JSON)
                .body(data);
    }

    @GetMapping("/configuration/{id}/csv")
    @PreAuthorize(EXPORT_AUTH)
    public ResponseEntity<byte[]> exportConfigurationAsCsv(@PathVariable UUID id) {
        byte[] data = exportService.exportConfigurationAsCsv(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glass3d-config-" + id + ".csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(data);
    }

    @GetMapping("/configuration/{id}/glb")
    @PreAuthorize(EXPORT_AUTH)
    public ResponseEntity<byte[]> exportConfigurationAsGlb(@PathVariable UUID id) {
        byte[] data = exportService.exportConfigurationAsGlb(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glass3d-config-" + id + ".glb\"")
                .contentType(MediaType.parseMediaType("model/gltf-binary"))
                .body(data);
    }

    @GetMapping("/model/{id}/glb")
    @PreAuthorize(EXPORT_AUTH)
    public ResponseEntity<byte[]> exportModelAsGlb(@PathVariable UUID id) {
        byte[] data = exportService.exportModelAsGlb(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glass3d-model-" + id + ".glb\"")
                .contentType(MediaType.parseMediaType("model/gltf-binary"))
                .body(data);
    }

    @GetMapping("/configuration/{id}/report")
    @PreAuthorize(EXPORT_AUTH)
    public ResponseEntity<byte[]> generateTechnicalReport(@PathVariable UUID id) {
        byte[] data = exportService.generateTechnicalReport(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glass3d-report-" + id + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(data);
    }
}
