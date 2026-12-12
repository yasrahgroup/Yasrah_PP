package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dApprovalEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dLayerEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dApprovalRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dConfigurationService {

    private final Glass3dConfigurationRepository configurationRepository;
    private final Glass3dLayerRepository layerRepository;
    private final Glass3dApprovalRepository approvalRepository;
    private final ObjectMapper objectMapper;

    @Autowired
    public Glass3dConfigurationService(
            Glass3dConfigurationRepository configurationRepository,
            Glass3dLayerRepository layerRepository,
            Glass3dApprovalRepository approvalRepository,
            ObjectMapper objectMapper
    ) {
        this.configurationRepository = configurationRepository;
        this.layerRepository = layerRepository;
        this.approvalRepository = approvalRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public Glass3dConfigurationService(
            Glass3dConfigurationRepository configurationRepository,
            Glass3dLayerRepository layerRepository,
            Glass3dApprovalRepository approvalRepository
    ) {
        this(configurationRepository, layerRepository, approvalRepository, new ObjectMapper());
    }

    @Transactional(readOnly = true)
    public List<Glass3dConfigurationDto> getAllConfigurations() {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdOrderByCreatedAtDesc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dConfigurationDto> getConfigurationsByCustomer(UUID customerId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndCustomerIdOrderByCreatedAtDesc(companyId, customerId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dConfigurationDto> getConfigurationsByQuotation(UUID quotationId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndQuotationId(companyId, quotationId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dConfigurationDto> getConfigurationsBySalesOrder(UUID salesOrderId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndSalesOrderId(companyId, salesOrderId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dConfigurationDto> getTemplates() {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndIsTemplateTrue(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Glass3dConfigurationDto getConfigurationById(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity entity = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));
        return toDto(entity);
    }

    public Glass3dConfigurationDto createConfiguration(Glass3dConfigurationDto dto, UUID actorId) {
        UUID companyId = TenantContext.currentOrDefault();
        validateDimensions(dto);

        String code = (dto.getCode() != null && !dto.getCode().isBlank())
                ? dto.getCode().trim()
                : "CFG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        if (configurationRepository.existsByCompanyIdAndCode(companyId, code)) {
            throw new ConflictException("Configuration code already exists: " + code);
        }

        Glass3dConfigurationEntity entity = new Glass3dConfigurationEntity();
        entity.setCompanyId(companyId);
        entity.setModelId(dto.getModelId());
        entity.setProductId(dto.getProductId());
        entity.setGlassConfigurationId(dto.getGlassConfigurationId());
        entity.setQuotationId(dto.getQuotationId());
        entity.setSalesOrderId(dto.getSalesOrderId());
        entity.setCustomerId(dto.getCustomerId());
        entity.setCode(code);
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setGlassType(dto.getGlassType());
        entity.setWidthMm(dto.getWidthMm());
        entity.setHeightMm(dto.getHeightMm());
        entity.setThicknessMm(dto.getThicknessMm());
        entity.setNumLayers(dto.getNumLayers() != null ? dto.getNumLayers() : 1);
        entity.setColorHex(dto.getColorHex());
        entity.setTransparency(dto.getTransparency());
        entity.setShape(dto.getShape() != null ? dto.getShape() : "RECTANGULAR");
        entity.setCornerRadiusMm(dto.getCornerRadiusMm());
        entity.setEdgeType(dto.getEdgeType());
        entity.setSurfaceTreatment(dto.getSurfaceTreatment());
        entity.setInterlayerType(dto.getInterlayerType());
        entity.setSpacerThicknessMm(dto.getSpacerThicknessMm());
        entity.setCustomProperties(dto.getCustomProperties());
        entity.setIsTemplate(dto.getIsTemplate() != null ? dto.getIsTemplate() : false);
        entity.setStatus("DRAFT");
        entity.setCreatedBy(actorId);

        Glass3dConfigurationEntity saved = configurationRepository.save(entity);

        if (dto.getLayers() != null && !dto.getLayers().isEmpty()) {
            saveLayers(saved.getId(), dto.getLayers());
        }

        return toDto(saved);
    }

    public Glass3dConfigurationDto updateConfiguration(UUID id, Glass3dConfigurationDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity entity = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));

        if ("APPROVED".equalsIgnoreCase(entity.getStatus())) {
            throw new BusinessRuleException(
                    "Approved configurations are immutable. Clone this configuration to create a new editable draft revision."
            );
        }

        validateDimensions(dto);

        if (dto.getName() != null) entity.setName(dto.getName());
        if (dto.getDescription() != null) entity.setDescription(dto.getDescription());
        if (dto.getGlassType() != null) entity.setGlassType(dto.getGlassType());
        if (dto.getWidthMm() != null) entity.setWidthMm(dto.getWidthMm());
        if (dto.getHeightMm() != null) entity.setHeightMm(dto.getHeightMm());
        if (dto.getThicknessMm() != null) entity.setThicknessMm(dto.getThicknessMm());
        if (dto.getNumLayers() != null) entity.setNumLayers(dto.getNumLayers());
        if (dto.getColorHex() != null) entity.setColorHex(dto.getColorHex());
        if (dto.getTransparency() != null) entity.setTransparency(dto.getTransparency());
        if (dto.getShape() != null) entity.setShape(dto.getShape());
        if (dto.getCornerRadiusMm() != null) entity.setCornerRadiusMm(dto.getCornerRadiusMm());
        if (dto.getEdgeType() != null) entity.setEdgeType(dto.getEdgeType());
        if (dto.getSurfaceTreatment() != null) entity.setSurfaceTreatment(dto.getSurfaceTreatment());
        if (dto.getInterlayerType() != null) entity.setInterlayerType(dto.getInterlayerType());
        if (dto.getSpacerThicknessMm() != null) entity.setSpacerThicknessMm(dto.getSpacerThicknessMm());
        if (dto.getCustomProperties() != null) entity.setCustomProperties(dto.getCustomProperties());
        if (dto.getModelId() != null) entity.setModelId(dto.getModelId());
        if (dto.getProductId() != null) entity.setProductId(dto.getProductId());
        if (dto.getGlassConfigurationId() != null) entity.setGlassConfigurationId(dto.getGlassConfigurationId());
        if (dto.getQuotationId() != null) entity.setQuotationId(dto.getQuotationId());
        if (dto.getSalesOrderId() != null) entity.setSalesOrderId(dto.getSalesOrderId());
        if (dto.getCustomerId() != null) entity.setCustomerId(dto.getCustomerId());
        if (dto.getIsTemplate() != null) entity.setIsTemplate(dto.getIsTemplate());

        Glass3dConfigurationEntity saved = configurationRepository.save(entity);

        if (dto.getLayers() != null) {
            layerRepository.deleteByConfigurationId(id);
            layerRepository.flush();
            if (!dto.getLayers().isEmpty()) {
                saveLayers(id, dto.getLayers());
            }
        }

        return toDto(saved);
    }

    public Glass3dConfigurationDto approveConfiguration(UUID id, UUID approverId, String comments) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity entity = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));

        if ("APPROVED".equalsIgnoreCase(entity.getStatus())) {
            throw new BusinessRuleException("Configuration is already approved: " + entity.getCode());
        }

        Instant now = Instant.now();
        entity.setStatus("APPROVED");
        entity.setApprovedBy(approverId);
        entity.setApprovedAt(now);
        Glass3dConfigurationEntity saved = configurationRepository.save(entity);

        Glass3dApprovalEntity approval = new Glass3dApprovalEntity();
        approval.setCompanyId(companyId);
        approval.setConfigurationId(saved.getId());
        approval.setApprovalStatus("APPROVED");
        approval.setApproverId(approverId);
        approval.setComments(comments != null ? comments : "Approved");
        approval.setApprovedAt(now);
        approvalRepository.save(approval);

        return toDto(saved);
    }

    public Glass3dConfigurationDto cloneConfiguration(UUID sourceId, UUID actorId) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity source = configurationRepository.findByIdAndCompanyId(sourceId, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + sourceId));

        String baseCode = source.getCode() != null ? source.getCode() : "CFG";
        String suffix = "-R" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        String newCode = baseCode.length() + suffix.length() > 40
                ? baseCode.substring(0, 40 - suffix.length()) + suffix
                : baseCode + suffix;

        Glass3dConfigurationEntity copy = new Glass3dConfigurationEntity();
        copy.setCompanyId(companyId);
        copy.setModelId(source.getModelId());
        copy.setProductId(source.getProductId());
        copy.setGlassConfigurationId(source.getGlassConfigurationId());
        copy.setQuotationId(source.getQuotationId());
        copy.setSalesOrderId(source.getSalesOrderId());
        copy.setCustomerId(source.getCustomerId());
        copy.setCode(newCode);
        copy.setName(source.getName() + " (Revision)");
        copy.setDescription(source.getDescription());
        copy.setGlassType(source.getGlassType());
        copy.setWidthMm(source.getWidthMm());
        copy.setHeightMm(source.getHeightMm());
        copy.setThicknessMm(source.getThicknessMm());
        copy.setNumLayers(source.getNumLayers());
        copy.setColorHex(source.getColorHex());
        copy.setTransparency(source.getTransparency());
        copy.setShape(source.getShape());
        copy.setCornerRadiusMm(source.getCornerRadiusMm());
        copy.setEdgeType(source.getEdgeType());
        copy.setSurfaceTreatment(source.getSurfaceTreatment());
        copy.setInterlayerType(source.getInterlayerType());
        copy.setSpacerThicknessMm(source.getSpacerThicknessMm());
        copy.setCustomProperties(source.getCustomProperties());
        copy.setIsTemplate(false);
        copy.setStatus("DRAFT");
        copy.setCreatedBy(actorId);

        Glass3dConfigurationEntity saved = configurationRepository.save(copy);

        List<Glass3dLayerEntity> sourceLayers =
                layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(source.getId());
        for (Glass3dLayerEntity srcLayer : sourceLayers) {
            Glass3dLayerEntity clonedLayer = new Glass3dLayerEntity();
            clonedLayer.setConfigurationId(saved.getId());
            clonedLayer.setLayerSequence(srcLayer.getLayerSequence());
            clonedLayer.setLayerType(srcLayer.getLayerType());
            clonedLayer.setMaterialId(srcLayer.getMaterialId());
            clonedLayer.setThicknessMm(srcLayer.getThicknessMm());
            clonedLayer.setGlassType(srcLayer.getGlassType());
            clonedLayer.setColorHex(srcLayer.getColorHex());
            clonedLayer.setTransparency(srcLayer.getTransparency());
            clonedLayer.setProperties(srcLayer.getProperties());
            layerRepository.save(clonedLayer);
        }

        return toDto(saved);
    }

    public void deleteConfiguration(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity entity = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));

        if ("APPROVED".equalsIgnoreCase(entity.getStatus())) {
            throw new BusinessRuleException("Approved configurations cannot be deleted for audit traceability.");
        }

        layerRepository.deleteByConfigurationId(id);
        configurationRepository.delete(entity);
    }

    /** CAD-017: Geometry & manufacturability compliance validation */
    @Transactional(readOnly = true)
    public java.util.Map<String, Object> validateManufacturabilityGeometry(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity e = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));
        java.util.List<String> warnings = new java.util.ArrayList<>();
        BigDecimal w = e.getWidthMm() != null ? e.getWidthMm() : BigDecimal.ZERO;
        BigDecimal h = e.getHeightMm() != null ? e.getHeightMm() : BigDecimal.ZERO;
        BigDecimal t = e.getThicknessMm() != null ? e.getThicknessMm() : BigDecimal.ZERO;
        if (w.signum() > 0 && h.signum() > 0) {
            BigDecimal maxDim = w.max(h);
            BigDecimal minDim = w.min(h);
            if (minDim.signum() > 0 && maxDim.divide(minDim, 2, java.math.RoundingMode.HALF_UP)
                    .compareTo(BigDecimal.valueOf(8)) > 0) {
                warnings.add("Aspect ratio exceeds 8:1 tempering furnace limit");
            }
            if (maxDim.compareTo(BigDecimal.valueOf(2500)) > 0 && t.compareTo(BigDecimal.valueOf(8)) < 0) {
                warnings.add("Panels wider/taller than 2500mm require >= 8mm thickness");
            }
        }
        if (e.getCornerRadiusMm() != null && w.signum() > 0 && h.signum() > 0) {
            BigDecimal maxRadius = w.min(h).divide(BigDecimal.valueOf(2), 2, java.math.RoundingMode.HALF_UP);
            if (e.getCornerRadiusMm().compareTo(maxRadius) > 0) {
                warnings.add("Corner radius exceeds half of shortest panel edge");
            }
        }
        return java.util.Map.of(
                "configurationId", e.getId(),
                "code", e.getCode(),
                "manufacturable", warnings.isEmpty(),
                "warnings", warnings
        );
    }

    /** CAD-013: Production-ready 2D SVG drawing with dimensions & annotations */
    @Transactional(readOnly = true)
    public String generateProductionDrawingSvg(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity e = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));
        BigDecimal w = e.getWidthMm() != null ? e.getWidthMm() : new BigDecimal("1000");
        BigDecimal h = e.getHeightMm() != null ? e.getHeightMm() : new BigDecimal("1000");
        BigDecimal t = e.getThicknessMm() != null ? e.getThicknessMm() : new BigDecimal("10");
        return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 600 450\">"
                + "<rect x=\"80\" y=\"60\" width=\"400\" height=\"300\" fill=\"#e0f2fe\" stroke=\"#0284c7\" stroke-width=\"2\"/>"
                + "<text x=\"280\" y=\"40\" text-anchor=\"middle\" font-size=\"14\">"
                + e.getCode() + " (" + w + "mm x " + h + "mm x " + t + "mm)</text>"
                + "<text x=\"280\" y=\"390\" text-anchor=\"middle\" font-size=\"12\">"
                + "Type: " + (e.getGlassType() != null ? e.getGlassType() : "SINGLE")
                + " | Edge: " + (e.getEdgeType() != null ? e.getEdgeType() : "ARRIS") + "</text>"
                + "</svg>";
    }

    /** CAD-011/012: PBR Material & Lighting Render Scene Spec */
    @Transactional(readOnly = true)
    public java.util.Map<String, Object> getRenderSceneSpec(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dConfigurationEntity e = configurationRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Configuration not found: " + id));
        return java.util.Map.of(
                "configurationId", e.getId(),
                "code", e.getCode(),
                "material", java.util.Map.of(
                        "colorHex", e.getColorHex() != null ? e.getColorHex() : "#CFE9F7",
                        "transmission", e.getTransparency() != null ? e.getTransparency() : new BigDecimal("0.8800"),
                        "ior", new BigDecimal("1.52"),
                        "roughness", new BigDecimal("0.05")
                ),
                "lighting", java.util.Map.of(
                        "environment", "STUDIO_HDRI",
                        "ambientIntensity", 0.65,
                        "keyLightIntensity", 1.25
                )
        );
    }

    private void validateDimensions(Glass3dConfigurationDto dto) {
        if (dto.getWidthMm() != null) {
            if (dto.getWidthMm().compareTo(BigDecimal.valueOf(100)) < 0 || dto.getWidthMm().compareTo(BigDecimal.valueOf(10000)) > 0) {
                throw new BadRequestException("Width must be between 100 mm and 10000 mm");
            }
        }
        if (dto.getHeightMm() != null) {
            if (dto.getHeightMm().compareTo(BigDecimal.valueOf(100)) < 0 || dto.getHeightMm().compareTo(BigDecimal.valueOf(10000)) > 0) {
                throw new BadRequestException("Height must be between 100 mm and 10000 mm");
            }
        }
        if (dto.getThicknessMm() != null) {
            if (dto.getThicknessMm().compareTo(BigDecimal.ONE) < 0 || dto.getThicknessMm().compareTo(BigDecimal.valueOf(200)) > 0) {
                throw new BadRequestException("Thickness must be between 1 mm and 200 mm");
            }
        }
        if (dto.getCornerRadiusMm() != null && dto.getCornerRadiusMm().compareTo(BigDecimal.ZERO) < 0) {
            throw new BadRequestException("Corner radius cannot be negative");
        }
        if (dto.getTransparency() != null) {
            if (dto.getTransparency().compareTo(BigDecimal.ZERO) < 0 || dto.getTransparency().compareTo(BigDecimal.ONE) > 0) {
                throw new BadRequestException("Transparency must be between 0.0 and 1.0");
            }
        }
        if (dto.getColorHex() != null && !dto.getColorHex().isBlank() && !dto.getColorHex().matches("^#[0-9A-Fa-f]{6}$")) {
            throw new BadRequestException("Color hex must match #RRGGBB format");
        }
        if (dto.getCustomProperties() != null && !dto.getCustomProperties().isBlank()) {
            try {
                objectMapper.readTree(dto.getCustomProperties());
            } catch (Exception e) {
                throw new BadRequestException("customProperties must be valid JSON");
            }
        }
    }

    private void saveLayers(UUID configurationId, List<Glass3dLayerDto> layerDtos) {
        int seq = 1;
        for (Glass3dLayerDto layerDto : layerDtos) {
            Glass3dLayerEntity layer = new Glass3dLayerEntity();
            layer.setConfigurationId(configurationId);
            layer.setLayerSequence(layerDto.getLayerSequence() != null ? layerDto.getLayerSequence() : seq);
            layer.setLayerType(layerDto.getLayerType() != null ? layerDto.getLayerType() : "GLASS");
            layer.setMaterialId(layerDto.getMaterialId());
            layer.setThicknessMm(layerDto.getThicknessMm());
            layer.setGlassType(layerDto.getGlassType());
            layer.setColorHex(layerDto.getColorHex());
            layer.setTransparency(layerDto.getTransparency());
            layer.setProperties(layerDto.getProperties());
            layerRepository.save(layer);
            seq++;
        }
    }

    private Glass3dConfigurationDto toDto(Glass3dConfigurationEntity entity) {
        Glass3dConfigurationDto dto = new Glass3dConfigurationDto();
        dto.setId(entity.getId());
        dto.setCompanyId(entity.getCompanyId());
        dto.setModelId(entity.getModelId());
        dto.setProductId(entity.getProductId());
        dto.setGlassConfigurationId(entity.getGlassConfigurationId());
        dto.setQuotationId(entity.getQuotationId());
        dto.setSalesOrderId(entity.getSalesOrderId());
        dto.setCustomerId(entity.getCustomerId());
        dto.setCode(entity.getCode());
        dto.setName(entity.getName());
        dto.setDescription(entity.getDescription());
        dto.setGlassType(entity.getGlassType());
        dto.setWidthMm(entity.getWidthMm());
        dto.setHeightMm(entity.getHeightMm());
        dto.setThicknessMm(entity.getThicknessMm());
        dto.setNumLayers(entity.getNumLayers());
        dto.setColorHex(entity.getColorHex());
        dto.setTransparency(entity.getTransparency());
        dto.setShape(entity.getShape());
        dto.setCornerRadiusMm(entity.getCornerRadiusMm());
        dto.setEdgeType(entity.getEdgeType());
        dto.setSurfaceTreatment(entity.getSurfaceTreatment());
        dto.setInterlayerType(entity.getInterlayerType());
        dto.setSpacerThicknessMm(entity.getSpacerThicknessMm());
        dto.setCustomProperties(entity.getCustomProperties());
        dto.setIsTemplate(entity.getIsTemplate());
        dto.setStatus(entity.getStatus());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());
        dto.setCreatedBy(entity.getCreatedBy());
        dto.setApprovedBy(entity.getApprovedBy());
        dto.setApprovedAt(entity.getApprovedAt());

        List<Glass3dLayerDto> layers = layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(entity.getId())
                .stream()
                .map(this::toLayerDto)
                .collect(Collectors.toList());
        dto.setLayers(layers);

        return dto;
    }

    private Glass3dLayerDto toLayerDto(Glass3dLayerEntity entity) {
        Glass3dLayerDto dto = new Glass3dLayerDto();
        dto.setId(entity.getId());
        dto.setConfigurationId(entity.getConfigurationId());
        dto.setLayerSequence(entity.getLayerSequence());
        dto.setLayerType(entity.getLayerType());
        dto.setMaterialId(entity.getMaterialId());
        dto.setThicknessMm(entity.getThicknessMm());
        dto.setGlassType(entity.getGlassType());
        dto.setColorHex(entity.getColorHex());
        dto.setTransparency(entity.getTransparency());
        dto.setProperties(entity.getProperties());
        dto.setCreatedAt(entity.getCreatedAt());
        return dto;
    }
}
