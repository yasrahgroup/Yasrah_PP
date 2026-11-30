package com.project.modules.glass3dstudio.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Secure, tenant-confined binary storage service for Glass 3D Studio assets (.glb, .gltf, thumbnails).
 * Enforces extension allowlists, binary GLB 2.0 header validation, file size caps,
 * SHA-256 checksums, and strict canonical path confinement against directory traversal.
 */
@Service
public class Glass3dModelStorageService {

    private static final long MAX_MODEL_BYTES = 50L * 1024 * 1024; // 50 MB
    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;  // 5 MB
    private static final int GLB_MAGIC_LE = 0x46546C67;            // ASCII "glTF"
    private static final int GLB_VERSION_2 = 2;

    private static final Set<String> MODEL_EXTENSIONS = Set.of("glb", "gltf");
    private static final Set<String> IMAGE_EXTENSIONS = Set.of("png", "jpg", "jpeg", "webp");

    private final Path storageRoot;
    private final ObjectMapper objectMapper;

    public Glass3dModelStorageService(
            @Value("${app.glass3d.storage-dir:./storage/glass3d}") String storageDir,
            ObjectMapper objectMapper
    ) {
        this.storageRoot = Paths.get(storageDir).toAbsolutePath().normalize();
        this.objectMapper = objectMapper;
    }

    public record StoredAsset(String relativePath, long fileSize, String format, String sha256Checksum) {}

    public StoredAsset storeModelFile(UUID companyId, UUID modelId, int versionNumber, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("3D model file is required and cannot be empty");
        }
        if (file.getSize() > MAX_MODEL_BYTES) {
            throw new BadRequestException("3D model file exceeds maximum allowed size of 50 MB");
        }

        String ext = extractSafeExtension(file.getOriginalFilename(), MODEL_EXTENSIONS);
        byte[] bytes = readBytes(file);
        validateModelContent(bytes, ext);

        String sha256 = sha256Hex(bytes);
        String relativePath = String.format("%s/models/%s/v%d.%s", companyId, modelId, versionNumber, ext);
        Path target = resolveTenantConfinedPath(companyId, relativePath);
        writeFile(target, bytes);

        return new StoredAsset(relativePath, bytes.length, ext.toUpperCase(Locale.ROOT), sha256);
    }

    public StoredAsset storeThumbnailFile(UUID companyId, UUID modelId, int versionNumber, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Thumbnail image cannot be empty");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new BadRequestException("Thumbnail image exceeds maximum allowed size of 5 MB");
        }

        String ext = extractSafeExtension(file.getOriginalFilename(), IMAGE_EXTENSIONS);
        byte[] bytes = readBytes(file);
        validateImageContent(bytes, ext);
        String sha256 = sha256Hex(bytes);
        String relativePath = String.format("%s/thumbnails/%s/v%d.%s", companyId, modelId, versionNumber, ext);
        Path target = resolveTenantConfinedPath(companyId, relativePath);
        writeFile(target, bytes);

        return new StoredAsset(relativePath, bytes.length, ext.toUpperCase(Locale.ROOT), sha256);
    }

    public byte[] readStoredFile(UUID companyId, String relativePath) {
        if (relativePath == null || relativePath.isBlank()) {
            throw new ResourceNotFoundException("3D model file has not been uploaded");
        }
        if (relativePath.indexOf('\0') >= 0 || relativePath.contains("..")) {
            throw new BadRequestException("Invalid storage path");
        }
        String expectedPrefix = companyId.toString() + "/";
        String normalizedRel = relativePath.replace("\\", "/");
        if (!normalizedRel.startsWith(expectedPrefix)) {
            throw new ResourceNotFoundException("3D model file not found for current tenant");
        }

        Path target = resolveTenantConfinedPath(companyId, normalizedRel);
        if (!Files.exists(target) || !Files.isRegularFile(target)) {
            throw new ResourceNotFoundException("Stored 3D model file not found on disk");
        }
        try {
            return Files.readAllBytes(target);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read stored 3D model file", e);
        }
    }

    public void validateModelContent(byte[] bytes, String ext) {
        if ("glb".equals(ext)) {
            if (bytes.length < 20) {
                throw new BadRequestException("Invalid GLB file: binary header too short");
            }
            ByteBuffer header = ByteBuffer.wrap(bytes, 0, 20).order(ByteOrder.LITTLE_ENDIAN);
            int magic = header.getInt();
            int version = header.getInt();
            int declaredLength = header.getInt();
            int chunk0Length = header.getInt();
            int chunk0Type = header.getInt();
            if (magic != GLB_MAGIC_LE) {
                throw new BadRequestException("Invalid GLB file: missing binary 'glTF' magic header");
            }
            if (version != GLB_VERSION_2) {
                throw new BadRequestException("Unsupported GLB version: only glTF 2.0 binary assets are accepted");
            }
            if (declaredLength < 20 || declaredLength > bytes.length + 4) {
                throw new BadRequestException("Invalid GLB file: declared binary length does not match file size");
            }
            if (chunk0Type != 0x4E4F534A || chunk0Length <= 0 || 20L + chunk0Length > bytes.length) {
                throw new BadRequestException("Invalid GLB file: malformed primary JSON chunk");
            }
        } else if ("gltf".equals(ext)) {
            try {
                var tree = objectMapper.readTree(bytes);
                if (tree == null || !tree.has("asset")) {
                    throw new BadRequestException("Invalid glTF JSON file: missing required 'asset' object");
                }
            } catch (BadRequestException e) {
                throw e;
            } catch (IOException e) {
                throw new BadRequestException("Invalid glTF file: malformed JSON content");
            }
        }
    }

    public void validateImageContent(byte[] bytes, String ext) {
        if (bytes == null || bytes.length < 12) {
            throw new BadRequestException("Invalid thumbnail image: file too short");
        }
        boolean valid = switch (ext) {
            case "png" -> (bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47;
            case "jpg", "jpeg" -> (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF;
            case "webp" -> bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                    && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
            default -> false;
        };
        if (!valid) {
            throw new BadRequestException("Invalid thumbnail image: binary content does not match '." + ext + "' format");
        }
    }

    private Path resolveTenantConfinedPath(UUID companyId, String relativePath) {
        if (relativePath == null || relativePath.indexOf('\0') >= 0 || relativePath.contains("..")) {
            throw new BadRequestException("Invalid storage path");
        }
        Path tenantRoot = storageRoot.resolve(companyId.toString()).normalize();
        if (!tenantRoot.startsWith(storageRoot)) {
            throw new BadRequestException("Invalid tenant storage root");
        }
        Path resolved = storageRoot.resolve(relativePath).normalize();
        if (!resolved.startsWith(tenantRoot)) {
            throw new BadRequestException("Invalid storage path outside tenant directory");
        }
        return resolved;
    }

    private String extractSafeExtension(String filename, Set<String> allowlist) {
        if (filename == null || !filename.contains(".")) {
            throw new BadRequestException("File must have a valid extension: " + allowlist);
        }
        String ext = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT).trim();
        if (!allowlist.contains(ext)) {
            throw new BadRequestException("Unsupported file extension '." + ext + "'. Allowed: " + allowlist);
        }
        return ext;
    }

    private byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to read uploaded file", e);
        }
    }

    private void writeFile(Path target, byte[] bytes) {
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to persist 3D asset to storage", e);
        }
    }

    public static String sha256Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }
}
