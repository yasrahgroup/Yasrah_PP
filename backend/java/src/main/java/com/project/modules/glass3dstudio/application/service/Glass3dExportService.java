package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dModelDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dLayerEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dModelEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dModelRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dExportService {
    private final Glass3dConfigurationRepository configurationRepository;
    private final Glass3dLayerRepository layerRepository;
    private final Glass3dModelRepository modelRepository;

    public Glass3dExportService(
            Glass3dConfigurationRepository configurationRepository,
            Glass3dLayerRepository layerRepository,
            Glass3dModelRepository modelRepository) {
        this.configurationRepository = configurationRepository;
        this.layerRepository = layerRepository;
        this.modelRepository = modelRepository;
    }

    public byte[] exportConfigurationAsJson(UUID configurationId) throws IOException {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity config = configurationRepository.findById(configurationId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        
        if (!config.getCompanyId().equals(companyId)) {
            throw new IllegalArgumentException("Access denied");
        }

        List<Glass3dLayerEntity> layers = layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(configurationId);
        
        StringBuilder json = new StringBuilder();
        json.append("{\n");
        json.append("  \"id\": \"").append(config.getId()).append("\",\n");
        json.append("  \"code\": \"").append(config.getCode()).append("\",\n");
        json.append("  \"name\": \"").append(config.getName()).append("\",\n");
        json.append("  \"description\": \"").append(config.getDescription()).append("\",\n");
        json.append("  \"glassType\": \"").append(config.getGlassType()).append("\",\n");
        json.append("  \"widthMm\": ").append(config.getWidthMm()).append(",\n");
        json.append("  \"heightMm\": ").append(config.getHeightMm()).append(",\n");
        json.append("  \"thicknessMm\": ").append(config.getThicknessMm()).append(",\n");
        json.append("  \"numLayers\": ").append(config.getNumLayers()).append(",\n");
        json.append("  \"colorHex\": \"").append(config.getColorHex()).append("\",\n");
        json.append("  \"transparency\": ").append(config.getTransparency()).append(",\n");
        json.append("  \"shape\": \"").append(config.getShape()).append("\",\n");
        json.append("  \"cornerRadiusMm\": ").append(config.getCornerRadiusMm()).append(",\n");
        json.append("  \"edgeType\": \"").append(config.getEdgeType()).append("\",\n");
        json.append("  \"surfaceTreatment\": \"").append(config.getSurfaceTreatment()).append("\",\n");
        json.append("  \"interlayerType\": \"").append(config.getInterlayerType()).append("\",\n");
        json.append("  \"spacerThicknessMm\": ").append(config.getSpacerThicknessMm()).append(",\n");
        json.append("  \"status\": \"").append(config.getStatus()).append("\",\n");
        json.append("  \"createdAt\": \"").append(config.getCreatedAt()).append("\",\n");
        json.append("  \"updatedAt\": \"").append(config.getUpdatedAt()).append("\",\n");
        
        json.append("  \"layers\": [\n");
        for (int i = 0; i < layers.size(); i++) {
            Glass3dLayerEntity layer = layers.get(i);
            json.append("    {\n");
            json.append("      \"layerSequence\": ").append(layer.getLayerSequence()).append(",\n");
            json.append("      \"layerType\": \"").append(layer.getLayerType()).append("\",\n");
            json.append("      \"thicknessMm\": ").append(layer.getThicknessMm()).append(",\n");
            json.append("      \"glassType\": \"").append(layer.getGlassType()).append("\",\n");
            json.append("      \"colorHex\": \"").append(layer.getColorHex()).append("\",\n");
            json.append("      \"transparency\": ").append(layer.getTransparency()).append("\n");
            json.append("    }");
            if (i < layers.size() - 1) {
                json.append(",");
            }
            json.append("\n");
        }
        json.append("  ]\n");
        json.append("}\n");

        return json.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] exportConfigurationAsCsv(UUID configurationId) throws IOException {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity config = configurationRepository.findById(configurationId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        
        if (!config.getCompanyId().equals(companyId)) {
            throw new IllegalArgumentException("Access denied");
        }

        List<Glass3dLayerEntity> layers = layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(configurationId);
        
        StringBuilder csv = new StringBuilder();
        csv.append("Configuration ID,Code,Name,Glass Type,Width (mm),Height (mm),Thickness (mm),Layers,Color,Transparency,Shape,Status\n");
        csv.append(config.getId()).append(",");
        csv.append(config.getCode()).append(",");
        csv.append(config.getName()).append(",");
        csv.append(config.getGlassType()).append(",");
        csv.append(config.getWidthMm()).append(",");
        csv.append(config.getHeightMm()).append(",");
        csv.append(config.getThicknessMm()).append(",");
        csv.append(config.getNumLayers()).append(",");
        csv.append(config.getColorHex()).append(",");
        csv.append(config.getTransparency()).append(",");
        csv.append(config.getShape()).append(",");
        csv.append(config.getStatus()).append("\n");
        
        csv.append("\nLayer Details\n");
        csv.append("Sequence,Type,Thickness (mm),Glass Type,Color,Transparency\n");
        for (Glass3dLayerEntity layer : layers) {
            csv.append(layer.getLayerSequence()).append(",");
            csv.append(layer.getLayerType()).append(",");
            csv.append(layer.getThicknessMm()).append(",");
            csv.append(layer.getGlassType()).append(",");
            csv.append(layer.getColorHex()).append(",");
            csv.append(layer.getTransparency()).append("\n");
        }

        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] exportModelAsGlb(UUID modelId) throws IOException {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity model = modelRepository.findById(modelId)
                .orElseThrow(() -> new IllegalArgumentException("Model not found"));
        
        if (!model.getCompanyId().equals(companyId)) {
            throw new IllegalArgumentException("Access denied");
        }

        if (model.getModelFilePath() == null || model.getModelFilePath().isEmpty()) {
            throw new IllegalArgumentException("Model file not found");
        }

        // In a real implementation, this would read the file from storage
        // For now, return a placeholder
        String placeholder = "GLB file content would be here";
        return placeholder.getBytes(StandardCharsets.UTF_8);
    }

    public byte[] generateTechnicalReport(UUID configurationId) throws IOException {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity config = configurationRepository.findById(configurationId)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        
        if (!config.getCompanyId().equals(companyId)) {
            throw new IllegalArgumentException("Access denied");
        }

        List<Glass3dLayerEntity> layers = layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(configurationId);
        
        StringBuilder report = new StringBuilder();
        report.append("GLASS 3D STUDIO - TECHNICAL SPECIFICATION REPORT\n");
        report.append("=============================================\n\n");
        
        report.append("Configuration Details\n");
        report.append("---------------------\n");
        report.append("Code: ").append(config.getCode()).append("\n");
        report.append("Name: ").append(config.getName()).append("\n");
        report.append("Description: ").append(config.getDescription()).append("\n");
        report.append("Status: ").append(config.getStatus()).append("\n");
        report.append("Created: ").append(config.getCreatedAt()).append("\n");
        report.append("Updated: ").append(config.getUpdatedAt()).append("\n\n");
        
        report.append("Glass Specifications\n");
        report.append("--------------------\n");
        report.append("Glass Type: ").append(config.getGlassType()).append("\n");
        report.append("Dimensions: ").append(config.getWidthMm()).append(" x ").append(config.getHeightMm()).append(" mm\n");
        report.append("Thickness: ").append(config.getThicknessMm()).append(" mm\n");
        report.append("Number of Layers: ").append(config.getNumLayers()).append("\n");
        report.append("Color: ").append(config.getColorHex()).append("\n");
        report.append("Transparency: ").append(config.getTransparency()).append("\n");
        report.append("Shape: ").append(config.getShape()).append("\n");
        if (config.getCornerRadiusMm() != null) {
            report.append("Corner Radius: ").append(config.getCornerRadiusMm()).append(" mm\n");
        }
        report.append("Edge Type: ").append(config.getEdgeType()).append("\n");
        report.append("Surface Treatment: ").append(config.getSurfaceTreatment()).append("\n");
        report.append("Interlayer Type: ").append(config.getInterlayerType()).append("\n");
        if (config.getSpacerThicknessMm() != null) {
            report.append("Spacer Thickness: ").append(config.getSpacerThicknessMm()).append(" mm\n");
        }
        report.append("\n");
        
        report.append("Layer Structure\n");
        report.append("--------------\n");
        for (Glass3dLayerEntity layer : layers) {
            report.append("Layer ").append(layer.getLayerSequence()).append(":\n");
            report.append("  Type: ").append(layer.getLayerType()).append("\n");
            report.append("  Thickness: ").append(layer.getThicknessMm()).append(" mm\n");
            report.append("  Glass Type: ").append(layer.getGlassType()).append("\n");
            report.append("  Color: ").append(layer.getColorHex()).append("\n");
            report.append("  Transparency: ").append(layer.getTransparency()).append("\n\n");
        }
        
        report.append("Total Thickness: ").append(calculateTotalThickness(layers)).append(" mm\n\n");
        
        report.append("Generated by Glass 3D Studio\n");
        report.append("Date: ").append(DateTimeFormatter.ISO_INSTANT.format(Instant.now())).append("\n");

        return report.toString().getBytes(StandardCharsets.UTF_8);
    }

    private double calculateTotalThickness(List<Glass3dLayerEntity> layers) {
        return layers.stream()
                .mapToDouble(layer -> layer.getThicknessMm() != null ? layer.getThicknessMm().doubleValue() : 0)
                .sum();
    }
}
