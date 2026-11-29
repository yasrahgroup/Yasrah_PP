package com.project.modules.glass3dstudio.web;

import com.project.modules.glass3dstudio.application.service.Glass3dExportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.UUID;

@RestController
@RequestMapping("/api/glass3d/export")
@Tag(name = "Glass 3D Studio - Export", description = "Glass 3D Export and Documentation")
public class Glass3dExportController {
    private final Glass3dExportService exportService;

    public Glass3dExportController(Glass3dExportService exportService) {
        this.exportService = exportService;
    }

    @GetMapping("/configuration/{id}/json")
    @Operation(summary = "Export configuration as JSON")
    public ResponseEntity<byte[]> exportConfigurationAsJson(@PathVariable UUID id) throws IOException {
        byte[] data = exportService.exportConfigurationAsJson(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=glass3d-config-" + id + ".json")
                .contentType(MediaType.APPLICATION_JSON)
                .body(data);
    }

    @GetMapping("/configuration/{id}/csv")
    @Operation(summary = "Export configuration as CSV")
    public ResponseEntity<byte[]> exportConfigurationAsCsv(@PathVariable UUID id) throws IOException {
        byte[] data = exportService.exportConfigurationAsCsv(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=glass3d-config-" + id + ".csv")
                .contentType(MediaType.TEXT_PLAIN)
                .body(data);
    }

    @GetMapping("/model/{id}/glb")
    @Operation(summary = "Export model as GLB")
    public ResponseEntity<byte[]> exportModelAsGlb(@PathVariable UUID id) throws IOException {
        byte[] data = exportService.exportModelAsGlb(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=glass3d-model-" + id + ".glb")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(data);
    }

    @GetMapping("/configuration/{id}/report")
    @Operation(summary = "Generate technical report")
    public ResponseEntity<byte[]> generateTechnicalReport(@PathVariable UUID id) throws IOException {
        byte[] data = exportService.generateTechnicalReport(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=glass3d-report-" + id + ".txt")
                .contentType(MediaType.TEXT_PLAIN)
                .body(data);
    }
}
