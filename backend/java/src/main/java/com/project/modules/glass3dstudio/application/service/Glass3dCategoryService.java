package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dCategoryDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dCategoryEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dCategoryRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dCategoryService {

    private final Glass3dCategoryRepository categoryRepository;

    public Glass3dCategoryService(Glass3dCategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Transactional(readOnly = true)
    public List<Glass3dCategoryDto> getAllCategories() {
        UUID companyId = TenantContext.currentOrDefault();
        return categoryRepository.findByCompanyIdAndActiveTrueOrderBySortOrderAsc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public Glass3dCategoryDto getCategoryById(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dCategoryEntity entity = categoryRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
        return toDto(entity);
    }

    public Glass3dCategoryDto createCategory(Glass3dCategoryDto dto, UUID actorId) {
        UUID companyId = TenantContext.currentOrDefault();
        if (categoryRepository.existsByCompanyIdAndCode(companyId, dto.getCode())) {
            throw new ConflictException("Category code already exists: " + dto.getCode());
        }

        Glass3dCategoryEntity entity = new Glass3dCategoryEntity();
        entity.setCompanyId(companyId);
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setIcon(dto.getIcon());
        entity.setSortOrder(dto.getSortOrder() != null ? dto.getSortOrder() : 0);
        entity.setActive(true);
        entity.setCreatedBy(actorId != null ? actorId : dto.getCreatedBy());

        Glass3dCategoryEntity saved = categoryRepository.save(entity);
        return toDto(saved);
    }

    public Glass3dCategoryDto updateCategory(UUID id, Glass3dCategoryDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dCategoryEntity entity = categoryRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));

        if (dto.getName() != null) entity.setName(dto.getName());
        if (dto.getDescription() != null) entity.setDescription(dto.getDescription());
        if (dto.getIcon() != null) entity.setIcon(dto.getIcon());
        if (dto.getSortOrder() != null) entity.setSortOrder(dto.getSortOrder());
        if (dto.getActive() != null) entity.setActive(dto.getActive());

        Glass3dCategoryEntity saved = categoryRepository.save(entity);
        return toDto(saved);
    }

    public void deleteCategory(UUID id) {
        UUID companyId = TenantContext.currentOrDefault();
        Glass3dCategoryEntity entity = categoryRepository.findByIdAndCompanyId(id, companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
        categoryRepository.delete(entity);
    }

    private Glass3dCategoryDto toDto(Glass3dCategoryEntity entity) {
        Glass3dCategoryDto dto = new Glass3dCategoryDto();
        dto.setId(entity.getId());
        dto.setCompanyId(entity.getCompanyId());
        dto.setCode(entity.getCode());
        dto.setName(entity.getName());
        dto.setDescription(entity.getDescription());
        dto.setIcon(entity.getIcon());
        dto.setSortOrder(entity.getSortOrder());
        dto.setActive(entity.getActive());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());
        dto.setCreatedBy(entity.getCreatedBy());
        return dto;
    }
}
