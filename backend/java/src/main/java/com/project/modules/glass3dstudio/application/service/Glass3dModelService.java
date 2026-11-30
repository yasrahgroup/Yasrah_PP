package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dModelDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dModelVersionDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dModelEntity;
import com.project.modules.glass3dstudio.domain.model.Glass3dVersionEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dModelRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dVersionRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dModelService {

    private final Glass3dModelRepository modelRepository;
    private final Glass3dVersionRepository versionRepository;
    private final Glass3dModelStorageService storageService;

    public Glass3dModelService(
            Glass3dModelRepository modelRepository,
            Glass3dVersionRepository versionRepository,
            Glass3dModelStorageService storageService
    ) {
        this.modelRepository = modelRepository;
        this.versionRepository = versionRepository;
        this.storageService = storageService;
    }

    @Transactional(readOnly = true)
    public List<Glass3dModelDto> getAllModels() {
        UUID companyId = TenantContext.currentOrDefault();
        return modelRepository.findByCompanyIdAndActiveTrueOrderByCreatedAtDesc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dModelDto> getModelsByCategory(UUID categoryId) {
        UUID companyId = TenantContext.currentOrDefault();
        return modelRepository.findByCompanyIdAndCategoryIdAndActiveTrueOrderByCreatedAtDesc(companyId, categoryId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<Glass3dModelDto> getModelsByProduct(UUID productId) {
        UUID companyId = TenantContext.currentOrDefault();
        return modelRepository.findByCompanyIdAndProductIdAndActiveTrue(companyId, productId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Glass3dModelDto getModelById(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));
        return toDto(entity);
    }

    public Glass3dModelDto createModel(Glass3dModelDto dto, UUID actorId) {
        UUID companyId = TenantContext.currentOrDefault();
        String code = (dto.getCode() != null && !dto.getCode().isBlank())
                ? dto.getCode().trim()
                : "MDL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        if (modelRepository.existsByCompanyIdAndCode(companyId, code)) {
            throw new ConflictException("Model code already exists: " + code);
        }

        Glass3dModelEntity entity = new Glass3dModelEntity();
        entity.setCompanyId(companyId);
        entity.setCategoryId(dto.getCategoryId());
        entity.setProductId(dto.getProductId());
        entity.setCode(code);
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setModelFormat(dto.getModelFormat() != null ? dto.getModelFormat() : "GLB");
        entity.setVersion(1);
        entity.setStatus("DRAFT");
        entity.setIsTemplate(dto.getIsTemplate() != null ? dto.getIsTemplate() : false);
        entity.setMetadata(dto.getMetadata());
        entity.setTags(dto.getTags());
        entity.setActive(true);
        entity.setCreatedBy(actorId != null ? actorId : dto.getCreatedBy());

        Glass3dModelEntity saved = modelRepository.save(entity);
        return toDto(saved);
    }

    public Glass3dModelDto updateModel(UUID id, Glass3dModelDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));

        if (dto.getName() != null) entity.setName(dto.getName());
        if (dto.getDescription() != null) entity.setDescription(dto.getDescription());
        if (dto.getCategoryId() != null) entity.setCategoryId(dto.getCategoryId());
        if (dto.getProductId() != null) entity.setProductId(dto.getProductId());
        if (dto.getIsTemplate() != null) entity.setIsTemplate(dto.getIsTemplate());
        if (dto.getMetadata() != null) entity.setMetadata(dto.getMetadata());
        if (dto.getTags() != null) entity.setTags(dto.getTags());
        if (dto.getActive() != null) entity.setActive(dto.getActive());

        Glass3dModelEntity saved = modelRepository.save(entity);
        return toDto(saved);
    }

    public Glass3dModelDto uploadModelFile(
            UUID id,
            MultipartFile modelFile,
            MultipartFile thumbnailFile,
            String changeNotes,
            UUID actorId
    ) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));

        int nextVersion = (entity.getModelFilePath() == null || entity.getModelFilePath().isBlank())
                ? Math.max(1, entity.getVersion() != null ? entity.getVersion() : 1)
                : (entity.getVersion() != null ? entity.getVersion() : 1) + 1;

        Glass3dModelStorageService.StoredAsset storedModel =
                storageService.storeModelFile(companyId, entity.getId(), nextVersion, modelFile);

        entity.setModelFilePath(storedModel.relativePath());
        entity.setModelFileSize(storedModel.fileSize());
        entity.setModelFormat(storedModel.format());
        entity.setVersion(nextVersion);

        if (thumbnailFile != null && !thumbnailFile.isEmpty()) {
            Glass3dModelStorageService.StoredAsset storedThumb =
                    storageService.storeThumbnailFile(companyId, entity.getId(), nextVersion, thumbnailFile);
            entity.setThumbnailPath(storedThumb.relativePath());
        }

        Glass3dModelEntity saved = modelRepository.save(entity);

        Glass3dVersionEntity version = new Glass3dVersionEntity();
        version.setCompanyId(companyId);
        version.setModelId(saved.getId());
        version.setVersionNumber(nextVersion);
        version.setFilePath(storedModel.relativePath());
        version.setFileSize(storedModel.fileSize());
        version.setChangeDescription(
                (changeNotes != null && !changeNotes.isBlank() ? changeNotes.trim() : "Uploaded 3D asset")
                        + " [SHA-256: " + storedModel.sha256Checksum() + "]"
        );
        version.setCreatedBy(actorId);
        versionRepository.save(version);

        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public byte[] downloadModelFile(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));
        return storageService.readStoredFile(companyId, entity.getModelFilePath());
    }

    @Transactional(readOnly = true)
    public List<Glass3dModelVersionDto> getModelVersions(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        // Verify model exists in current tenant first
        modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));

        return versionRepository.findByCompanyIdAndModelIdOrderByVersionNumberDesc(companyId, id)
                .stream()
                .map(v -> {
                    Glass3dModelVersionDto dto = new Glass3dModelVersionDto();
                    dto.setId(v.getId());
                    dto.setModelId(v.getModelId());
                    dto.setVersionNumber(v.getVersionNumber());
                    dto.setFilePath(v.getFilePath());
                    dto.setFileSize(v.getFileSize());
                    dto.setChangeNotes(v.getChangeDescription());
                    dto.setCreatedAt(v.getCreatedAt());
                    dto.setCreatedBy(v.getCreatedBy());
                    return dto;
                })
                .collect(Collectors.toList());
    }

    public Glass3dModelDto publishModel(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));

        entity.setStatus("PUBLISHED");
        entity.setPublishedAt(Instant.now());

        Glass3dModelEntity saved = modelRepository.save(entity);
        return toDto(saved);
    }

    public void deleteModel(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dModelEntity entity = modelRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Model not found: " + id));
        modelRepository.delete(entity);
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
}
