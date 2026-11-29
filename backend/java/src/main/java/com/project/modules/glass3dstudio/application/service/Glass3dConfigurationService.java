package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dLayerEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dConfigurationService {
    private final Glass3dConfigurationRepository configurationRepository;
    private final Glass3dLayerRepository layerRepository;

    public Glass3dConfigurationService(
            Glass3dConfigurationRepository configurationRepository,
            Glass3dLayerRepository layerRepository) {
        this.configurationRepository = configurationRepository;
        this.layerRepository = layerRepository;
    }

    public List<Glass3dConfigurationDto> getAllConfigurations() {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdOrderByCreatedAtDesc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dConfigurationDto> getConfigurationsByCustomer(UUID customerId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndCustomerIdOrderByCreatedAtDesc(companyId, customerId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dConfigurationDto> getConfigurationsByQuotation(UUID quotationId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndQuotationId(companyId, quotationId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dConfigurationDto> getConfigurationsBySalesOrder(UUID salesOrderId) {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndSalesOrderId(companyId, salesOrderId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dConfigurationDto> getTemplates() {
        UUID companyId = TenantContext.currentOrDefault();
        return configurationRepository.findByCompanyIdAndIsTemplateTrue(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public Glass3dConfigurationDto getConfigurationById(UUID id) {
        Glass3dConfigurationEntity entity = configurationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        Glass3dConfigurationDto dto = toDto(entity);
        dto.setLayers(getLayersByConfiguration(id));
        return dto;
    }

    public Glass3dConfigurationDto createConfiguration(Glass3dConfigurationDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        if (configurationRepository.existsByCompanyIdAndCode(companyId, dto.getCode())) {
            throw new IllegalArgumentException("Configuration code already exists");
        }
        Glass3dConfigurationEntity entity = toEntity(dto);
        entity.setCompanyId(companyId);
        entity = configurationRepository.save(entity);
        
        if (dto.getLayers() != null && !dto.getLayers().isEmpty()) {
            for (Glass3dLayerDto layerDto : dto.getLayers()) {
                Glass3dLayerEntity layerEntity = toLayerEntity(layerDto);
                layerEntity.setConfigurationId(entity.getId());
                layerRepository.save(layerEntity);
            }
        }
        
        return toDto(entity);
    }

    public Glass3dConfigurationDto updateConfiguration(UUID id, Glass3dConfigurationDto dto) {
        Glass3dConfigurationEntity entity = configurationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setModelId(dto.getModelId());
        entity.setProductId(dto.getProductId());
        entity.setQuotationId(dto.getQuotationId());
        entity.setSalesOrderId(dto.getSalesOrderId());
        entity.setCustomerId(dto.getCustomerId());
        entity.setGlassType(dto.getGlassType());
        entity.setWidthMm(dto.getWidthMm());
        entity.setHeightMm(dto.getHeightMm());
        entity.setThicknessMm(dto.getThicknessMm());
        entity.setNumLayers(dto.getNumLayers());
        entity.setColorHex(dto.getColorHex());
        entity.setTransparency(dto.getTransparency());
        entity.setShape(dto.getShape());
        entity.setCornerRadiusMm(dto.getCornerRadiusMm());
        entity.setEdgeType(dto.getEdgeType());
        entity.setSurfaceTreatment(dto.getSurfaceTreatment());
        entity.setInterlayerType(dto.getInterlayerType());
        entity.setSpacerThicknessMm(dto.getSpacerThicknessMm());
        entity.setCustomProperties(dto.getCustomProperties());
        entity.setIsTemplate(dto.getIsTemplate());
        entity.setStatus(dto.getStatus());
        
        entity = configurationRepository.save(entity);
        
        layerRepository.deleteByConfigurationId(id);
        if (dto.getLayers() != null && !dto.getLayers().isEmpty()) {
            for (Glass3dLayerDto layerDto : dto.getLayers()) {
                Glass3dLayerEntity layerEntity = toLayerEntity(layerDto);
                layerEntity.setConfigurationId(entity.getId());
                layerRepository.save(layerEntity);
            }
        }
        
        return toDto(entity);
    }

    public Glass3dConfigurationDto approveConfiguration(UUID id, UUID approvedBy) {
        Glass3dConfigurationEntity entity = configurationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Configuration not found"));
        entity.setStatus("APPROVED");
        entity.setApprovedBy(approvedBy);
        entity.setApprovedAt(Instant.now());
        entity = configurationRepository.save(entity);
        return toDto(entity);
    }

    public void deleteConfiguration(UUID id) {
        layerRepository.deleteByConfigurationId(id);
        configurationRepository.deleteById(id);
    }

    private List<Glass3dLayerDto> getLayersByConfiguration(UUID configurationId) {
        return layerRepository.findByConfigurationIdOrderByLayerSequenceAsc(configurationId)
                .stream()
                .map(this::toLayerDto)
                .collect(Collectors.toList());
    }

    private Glass3dConfigurationDto toDto(Glass3dConfigurationEntity entity) {
        Glass3dConfigurationDto dto = new Glass3dConfigurationDto();
        dto.setId(entity.getId());
        dto.setCompanyId(entity.getCompanyId());
        dto.setModelId(entity.getModelId());
        dto.setProductId(entity.getProductId());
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
        return dto;
    }

    private Glass3dConfigurationEntity toEntity(Glass3dConfigurationDto dto) {
        Glass3dConfigurationEntity entity = new Glass3dConfigurationEntity();
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setModelId(dto.getModelId());
        entity.setProductId(dto.getProductId());
        entity.setQuotationId(dto.getQuotationId());
        entity.setSalesOrderId(dto.getSalesOrderId());
        entity.setCustomerId(dto.getCustomerId());
        entity.setGlassType(dto.getGlassType());
        entity.setWidthMm(dto.getWidthMm());
        entity.setHeightMm(dto.getHeightMm());
        entity.setThicknessMm(dto.getThicknessMm());
        entity.setNumLayers(dto.getNumLayers());
        entity.setColorHex(dto.getColorHex());
        entity.setTransparency(dto.getTransparency());
        entity.setShape(dto.getShape());
        entity.setCornerRadiusMm(dto.getCornerRadiusMm());
        entity.setEdgeType(dto.getEdgeType());
        entity.setSurfaceTreatment(dto.getSurfaceTreatment());
        entity.setInterlayerType(dto.getInterlayerType());
        entity.setSpacerThicknessMm(dto.getSpacerThicknessMm());
        entity.setCustomProperties(dto.getCustomProperties());
        entity.setIsTemplate(dto.getIsTemplate());
        entity.setStatus(dto.getStatus());
        return entity;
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

    private Glass3dLayerEntity toLayerEntity(Glass3dLayerDto dto) {
        Glass3dLayerEntity entity = new Glass3dLayerEntity();
        entity.setLayerSequence(dto.getLayerSequence());
        entity.setLayerType(dto.getLayerType());
        entity.setMaterialId(dto.getMaterialId());
        entity.setThicknessMm(dto.getThicknessMm());
        entity.setGlassType(dto.getGlassType());
        entity.setColorHex(dto.getColorHex());
        entity.setTransparency(dto.getTransparency());
        entity.setProperties(dto.getProperties());
        return entity;
    }
}
