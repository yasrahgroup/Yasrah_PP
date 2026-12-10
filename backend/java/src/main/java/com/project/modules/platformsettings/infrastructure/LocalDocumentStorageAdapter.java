package com.project.modules.platformsettings.infrastructure;

import com.project.modules.platformsettings.api.DocumentStoragePort;
import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;
import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.platformsettings.domain.model.DocumentAttachmentEntity;
import com.project.modules.platformsettings.infrastructure.repository.DocumentAttachmentRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class LocalDocumentStorageAdapter implements DocumentStoragePort {

    private static final long MAX_FILE_SIZE_BYTES = 25L * 1024L * 1024L;

    private final DocumentAttachmentRepository repository;
    private final AppProperties properties;

    public LocalDocumentStorageAdapter(DocumentAttachmentRepository repository, AppProperties properties) {
        this.repository = repository;
        this.properties = properties;
    }

    @Override
    @Transactional
    public DocumentAttachmentDto store(DocumentUploadCommand command) {
        if (command.content() == null || command.content().length == 0) {
            throw new BadRequestException("Document content must not be empty");
        }
        if (command.content().length > MAX_FILE_SIZE_BYTES) {
            throw new BadRequestException("Document exceeds maximum allowed size of 25 MiB");
        }
        String sanitizedEntityType = sanitizeSegment(command.entityType(), "entityType").toUpperCase(Locale.ROOT);
        String sanitizedFileName = sanitizeFileName(command.fileName());
        UUID tenantId = TenantContext.currentOrDefault();

        Path rootDir = resolveRootPath();
        String storageKey = tenantId + "/" + sanitizedEntityType + "/" + command.entityId() + "/"
                + UUID.randomUUID() + "_" + sanitizedFileName;
        Path target = resolveSafePath(rootDir, storageKey);

        try {
            Files.createDirectories(target.getParent());
            Files.write(target, command.content());
        } catch (IOException e) {
            throw new IllegalStateException("Failed to persist document content", e);
        }

        DocumentAttachmentEntity entity = new DocumentAttachmentEntity();
        entity.setTenantId(tenantId);
        entity.setEntityType(sanitizedEntityType);
        entity.setEntityId(command.entityId());
        entity.setFileName(sanitizedFileName);
        entity.setContentType(command.contentType() != null && !command.contentType().isBlank()
                ? command.contentType().trim() : "application/octet-stream");
        entity.setFileSizeBytes(command.content().length);
        entity.setStorageKey(storageKey);
        entity.setChecksumSha256(sha256Hex(command.content()));
        entity.setUploadedByUserId(command.uploadedByUserId());
        entity.setUploadedByUsername(command.uploadedByUsername());

        return toDto(repository.saveAndFlush(entity));
    }

    @Override
    public List<DocumentAttachmentDto> listByEntity(String entityType, UUID entityId) {
        UUID tenantId = TenantContext.currentOrDefault();
        String normalizedType = sanitizeSegment(entityType, "entityType").toUpperCase(Locale.ROOT);
        return repository.findByTenantIdAndEntityTypeAndEntityIdOrderByCreatedAtDesc(tenantId, normalizedType, entityId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    public DocumentAttachmentDto getMetadata(UUID documentId) {
        UUID tenantId = TenantContext.currentOrDefault();
        DocumentAttachmentEntity entity = repository.findByIdAndTenantId(documentId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found"));
        return toDto(entity);
    }

    @Override
    public DocumentContentDto loadContent(UUID documentId) {
        UUID tenantId = TenantContext.currentOrDefault();
        DocumentAttachmentEntity entity = repository.findByIdAndTenantId(documentId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found"));
        Path rootDir = resolveRootPath();
        Path target = resolveSafePath(rootDir, entity.getStorageKey());
        if (!Files.exists(target) || !Files.isRegularFile(target)) {
            throw new ResourceNotFoundException("Stored document payload not found");
        }
        try {
            return new DocumentContentDto(toDto(entity), Files.readAllBytes(target));
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read stored document payload", e);
        }
    }

    @Override
    @Transactional
    public void delete(UUID documentId) {
        UUID tenantId = TenantContext.currentOrDefault();
        DocumentAttachmentEntity entity = repository.findByIdAndTenantId(documentId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found"));
        Path rootDir = resolveRootPath();
        Path target = resolveSafePath(rootDir, entity.getStorageKey());
        try {
            Files.deleteIfExists(target);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to delete stored document payload", e);
        }
        repository.delete(entity);
    }

    private Path resolveRootPath() {
        String configured = properties.getDocumentStoragePath();
        String base = (configured != null && !configured.isBlank()) ? configured.trim() : "./storage/documents";
        return Paths.get(base).toAbsolutePath().normalize();
    }

    private Path resolveSafePath(Path rootDir, String relativeKey) {
        if (relativeKey == null || relativeKey.isBlank() || relativeKey.contains("..")) {
            throw new BadRequestException("Invalid document storage key");
        }
        Path resolved = rootDir.resolve(relativeKey).normalize();
        if (!resolved.startsWith(rootDir)) {
            throw new BadRequestException("Path traversal detected in document storage key");
        }
        return resolved;
    }

    private String sanitizeSegment(String value, String fieldName) {
        if (value == null || value.isBlank()) {
            throw new BadRequestException(fieldName + " is required");
        }
        String trimmed = value.trim();
        if (trimmed.contains("..") || trimmed.contains("/") || trimmed.contains("\\")) {
            throw new BadRequestException("Invalid characters in " + fieldName);
        }
        String clean = trimmed.replaceAll("[^A-Za-z0-9._-]", "_");
        if (clean.isBlank()) {
            throw new BadRequestException("Invalid " + fieldName);
        }
        return clean;
    }

    private String sanitizeFileName(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            throw new BadRequestException("fileName is required");
        }
        if (rawName.contains("..") || rawName.contains("/") || rawName.contains("\\")) {
            throw new BadRequestException("Invalid path characters in fileName");
        }
        String clean = rawName.trim().replaceAll("[^A-Za-z0-9._-]", "_");
        if (clean.isBlank() || clean.equals(".") || clean.equals("..")) {
            throw new BadRequestException("Invalid fileName");
        }
        return clean;
    }

    private String sha256Hex(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    private DocumentAttachmentDto toDto(DocumentAttachmentEntity e) {
        return new DocumentAttachmentDto(
                e.getId(),
                e.getEntityType(),
                e.getEntityId(),
                e.getFileName(),
                e.getContentType(),
                e.getFileSizeBytes(),
                e.getStorageKey(),
                e.getChecksumSha256(),
                e.getUploadedByUserId(),
                e.getUploadedByUsername(),
                e.getCreatedAt()
        );
    }
}
