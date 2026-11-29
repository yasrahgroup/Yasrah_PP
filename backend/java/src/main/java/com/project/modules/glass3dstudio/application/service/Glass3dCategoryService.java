package com.project.modules.glass3dstudio.application.service;

import com.project.modules.glass3dstudio.application.dto.Glass3dCategoryDto;
import com.project.modules.glass3dstudio.domain.model.Glass3dCategoryEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dCategoryRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class Glass3dCategoryService {
    private final Glass3dCategoryRepository repository;

    public Glass3dCategoryService(Glass3dCategoryRepository repository) {
        this.repository = repository;
    }

    public List<Glass3dCategoryDto> getAllActiveCategories() {
        UUID companyId = TenantContext.currentOrDefault();
        return repository.findByCompanyIdAndActiveTrueOrderBySortOrderAsc(companyId)
                .stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    public Glass3dCategoryDto getCategoryById(UUID id) {
        return repository.findById(id)
                .map(this::toDto)
                .orElse(null);
    }

    public Glass3dCategoryDto createCategory(Glass3dCategoryDto dto) {
        UUID companyId = TenantContext.currentOrDefault();
        if (repository.existsByCompanyIdAndCode(companyId, dto.getCode())) {
            throw new IllegalArgumentException("Category code already exists");
        }
        Glass3dCategoryEntity entity = toEntity(dto);
        entity.setCompanyId(companyId);
        entity = repository.save(entity);
        return toDto(entity);
    }

    public Glass3dCategoryDto updateCategory(UUID id, Glass3dCategoryDto dto) {
        Glass3dCategoryEntity entity = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found"));
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setIcon(dto.getIcon());
        entity.setSortOrder(dto.getSortOrder());
        entity.setActive(dto.getActive());
        entity = repository.save(entity);
        return toDto(entity);
    }

    public void deleteCategory(UUID id) {
        repository.deleteById(id);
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

    private Glass3dCategoryEntity toEntity(Glass3dCategoryDto dto) {
        Glass3dCategoryEntity entity = new Glass3dCategoryEntity();
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setIcon(dto.getIcon());
        entity.setSortOrder(dto.getSortOrder());
        entity.setActive(dto.getActive());
        return entity;
    }
}
