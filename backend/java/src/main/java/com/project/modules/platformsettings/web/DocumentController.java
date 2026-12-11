package com.project.modules.platformsettings.web;

import com.project.modules.platformsettings.api.DocumentStoragePort;
import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import jakarta.validation.Valid;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/documents")
public class DocumentController {

    private final DocumentStoragePort documentStoragePort;

    public DocumentController(DocumentStoragePort documentStoragePort) {
        this.documentStoragePort = documentStoragePort;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public DocumentAttachmentDto uploadMultipart(
            @RequestParam String entityType,
            @RequestParam UUID entityId,
            @RequestPart("file") MultipartFile file,
            Authentication authentication
    ) {
        try {
            return documentStoragePort.store(new DocumentUploadCommand(
                    entityType,
                    entityId,
                    file.getOriginalFilename() != null ? file.getOriginalFilename() : "document.bin",
                    file.getContentType() != null ? file.getContentType() : MediaType.APPLICATION_OCTET_STREAM_VALUE,
                    file.getBytes(),
                    extractUserId(authentication),
                    authentication != null ? authentication.getName() : "system"
            ));
        } catch (IOException e) {
            throw new BadRequestException("Unable to read uploaded file");
        }
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public DocumentAttachmentDto uploadJson(
            @Valid @RequestBody DocumentBase64UploadRequest request,
            Authentication authentication
    ) {
        byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(request.contentBase64());
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid base64 document payload");
        }
        return documentStoragePort.store(new DocumentUploadCommand(
                request.entityType(),
                request.entityId(),
                request.fileName(),
                request.contentType(),
                decoded,
                extractUserId(authentication),
                authentication != null ? authentication.getName() : "system"
        ));
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<DocumentAttachmentDto> listByEntity(
            @RequestParam String entityType,
            @RequestParam UUID entityId
    ) {
        return documentStoragePort.listByEntity(entityType, entityId);
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public DocumentAttachmentDto getMetadata(@PathVariable UUID id) {
        return documentStoragePort.getMetadata(id);
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<byte[]> download(@PathVariable UUID id) {
        DocumentContentDto content = documentStoragePort.loadContent(id);
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(content.metadata().contentType());
        } catch (Exception e) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(mediaType);
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(content.metadata().fileName(), StandardCharsets.UTF_8)
                .build());
        return ResponseEntity.ok().headers(headers).body(content.content());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'COMPANY.ADMIN') or @authz.hasPermission(authentication, 'APPROVAL.DECIDE')")
    public void delete(@PathVariable UUID id) {
        documentStoragePort.delete(id);
    }

    private UUID extractUserId(Authentication auth) {
        if (auth == null || auth.getPrincipal() == null) return null;
        try {
            Object id = auth.getPrincipal().getClass().getMethod("getId").invoke(auth.getPrincipal());
            return id instanceof UUID uuid ? uuid : null;
        } catch (Exception ignored) {
            return null;
        }
    }
}
