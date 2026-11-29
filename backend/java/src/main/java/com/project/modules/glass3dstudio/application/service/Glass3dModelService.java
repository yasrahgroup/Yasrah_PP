package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dModelDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dModelEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dModelRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dModelService {
    private final Glass3dModelRepository repository;

    public Glass3dModelService(Glass3dModelRepository repository) {
        this.repository = repository;
    }

    public List<Glass3dModelDto> getAllActiveModels() {
        UUID companyId = TenantContext.currentOrDefault();
        return repository.findByCompanyIdAndActiveTrueOrderByCreatedAtDesc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dModelDto> getModelsByCategory(UUID categoryId) {
        UUID companyId = TenantContext.currentOrDefault();
        return repository.findByCompanyIdAndCategoryIdAndActiveTrueOrderByCreatedAtDesc(companyId, categoryId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public List<Glass3dModelDto> getModelsByProduct(UUID productId) {
        UUID companyId = TenantContext.currentOrDefault();
        return repository.findByCompanyIdAndProductIdAndActiveTrue(companyId, productId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public Glass3dModelDto getModelById(UUID id) {
        return repository.findById(id)
                .map(this::toDto)
                .orElse(null);
    }

    public Glass3dModelDto createModel(Glass3dModelDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        if (repository.existsByCompanyIdAndCode(companyId, dto.getCode())) {
            throw new IllegalArgumentException("Model code already exists");
        }
        Glass3dModelEntity entity = toEntity(dto);
        entity.setCompanyId(companyId);
        entity = repository.save(entity);
        return toDto(entity);
    }

    public Glass3dModelDto updateModel(UUID id, Glass3dModelDto dto) {
        Glass3dModelEntity entity = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Model not found"));
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setCategoryId(dto.getCategoryId());
        entity.setProductId(dto.getProductId());
        entity.setModelFilePath(dto.getModelFilePath());
        entity.setModelFileSize(dto.getModelFileSize());
        entity.setModelFormat(dto.getModelFormat());
        entity.setThumbnailPath(dto.getThumbnailPath());
        entity.setPreviewImagePath(dto.getPreviewImagePath());
        entity.setMetadata(dto.getMetadata());
        entity.setTags(dto.getTags());
        entity.setActive(dto.getActive());
        entity = repository.save(entity);
        return toDto(entity);
    }

    public Glass3dModelDto publishModel(UUID id) {
        Glass3dModelEntity entity = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Model not found"));
        entity.setStatus("PUBLISHED");
        entity.setPublishedAt(Instant.now());
        entity = repository.save(entity);
        return toDto(entity);
    }

    public void deleteModel(UUID id) {
        repository.deleteById(id);
    }

    private Glass3dModelDto toDto(Glass3dModelEntity entity) {
        Glass3dModelDto dto = new Glass3dModelDto();
        dto.setId(entity.getId());
        dto.setCompanyId(entity.getCompanyId());
        dto.setCategoryId(entity.getCategoryId());
        dto.setProductId(entity.getProductId());
        dto.setCode(entity.getCode());
        dto.setName(entity.getName());
        dto.setDescription(entity.getDescription());
        dto.setModelFilePath(entity.getModelFilePath());
        dto.setModelFileSize(entity.getModelFileSize());
        dto.setModelFormat(entity.getModelFormat());
        dto.setThumbnailPath(entity.getThumbnailPath());
        dto.setPreviewImagePath(entity.getPreviewImagePath());
        dto.setVersion(entity.getVersion());
        dto.setStatus(entity.getStatus());
        dto.setIsTemplate(entity.getIsTemplate());
        dto.setMetadata(entity.getMetadata());
        dto.setTags(entity.getTags());
        dto.setActive(entity.getActive());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());
        dto.setCreatedBy(entity.getCreatedBy());
        dto.setPublishedAt(entity.getPublishedAt());
        return dto;
    }

    private Glass3dModelEntity toEntity(Glass3dModelDto dto) {
        Glass3dModelEntity entity = new Glass3dModelEntity();
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setCategoryId(dto.getCategoryId());
        entity.setProductId(dto.getProductId());
        entity.setModelFilePath(dto.getModelFilePath());
        entity.setModelFileSize(dto.getModelFileSize());
        entity.setModelFormat(dto.getModelFormat());
        entity.setThumbnailPath(dto.getThumbnailPath());
        entity.setPreviewImagePath(dto.getPreviewImagePath());
        entity.setMetadata(dto.getMetadata());
        entity.setTags(dto.getTags());
        entity.setActive(dto.getActive());
        return entity;
    }
}
