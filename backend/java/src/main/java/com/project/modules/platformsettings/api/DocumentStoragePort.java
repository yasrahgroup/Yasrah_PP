package com.project.modules.platformsettings.api;

import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;

import java.util.List;
import java.util.UUID;

public interface DocumentStoragePort {
    DocumentAttachmentDto store(DocumentUploadCommand command);
    List<DocumentAttachmentDto> listByEntity(String entityType, UUID entityId);
    DocumentAttachmentDto getMetadata(UUID documentId);
    DocumentContentDto loadContent(UUID documentId);
    void delete(UUID documentId);
}
