package com.project.modules.glass3dstudio.application.dto;

import java.time.Instant;
import java.util.UUID;

public class Glass3dModelDto {
    private UUID id;
    private UUID companyId;
    private UUID categoryId;
    private UUID productId;
    private String code;
    private String name;
    private String description;
    private String modelFilePath;
    private Long modelFileSize;
    private String modelFormat;
    private String thumbnailPath;
    private String previewImagePath;
    private Integer version;
    private String status;
    private Boolean isTemplate;
    private String metadata;
    private String[] tags;
    private Boolean active;
    private Instant createdAt;
    private Instant updatedAt;
    private UUID createdBy;
    private Instant publishedAt;

    public Glass3dModelDto() {}

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getCompanyId() { return companyId; }
    public void setCompanyId(UUID companyId) { this.companyId = companyId; }
    public UUID getCategoryId() { return categoryId; }
    public void setCategoryId(UUID categoryId) { this.categoryId = categoryId; }
    public UUID getProductId() { return productId; }
    public void setProductId(UUID productId) { this.productId = productId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getModelFilePath() { return modelFilePath; }
    public void setModelFilePath(String modelFilePath) { this.modelFilePath = modelFilePath; }
    public Long getModelFileSize() { return modelFileSize; }
    public void setModelFileSize(Long modelFileSize) { this.modelFileSize = modelFileSize; }
    public String getModelFormat() { return modelFormat; }
    public void setModelFormat(String modelFormat) { this.modelFormat = modelFormat; }
    public String getThumbnailPath() { return thumbnailPath; }
    public void setThumbnailPath(String thumbnailPath) { this.thumbnailPath = thumbnailPath; }
    public String getPreviewImagePath() { return previewImagePath; }
    public void setPreviewImagePath(String previewImagePath) { this.previewImagePath = previewImagePath; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Boolean getIsTemplate() { return isTemplate; }
    public void setIsTemplate(Boolean isTemplate) { this.isTemplate = isTemplate; }
    public String getMetadata() { return metadata; }
    public void setMetadata(String metadata) { this.metadata = metadata; }
    public String[] getTags() { return tags; }
    public void setTags(String[] tags) { this.tags = tags; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID createdBy) { this.createdBy = createdBy; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
}
