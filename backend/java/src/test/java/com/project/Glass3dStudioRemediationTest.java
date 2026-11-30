package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.featuremanagement.web.controller.FeatureAndBoundaryInterceptor;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import com.project.modules.glass3dstudio.application.service.Glass3dExportService;
import com.project.modules.glass3dstudio.application.service.Glass3dModelService;
import com.project.modules.glass3dstudio.application.service.Glass3dModelStorageService;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dApprovalRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.repository.CrossCompanyAccessGrantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;

import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class Glass3dStudioRemediationTest {

    private static final UUID TENANT_A = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID TENANT_B = UUID.fromString("22222222-2222-2222-2222-222222222222");

    private Glass3dConfigurationRepository configRepo;
    private Glass3dLayerRepository layerRepo;
    private Glass3dApprovalRepository approvalRepo;
    private Glass3dConfigurationService configService;
    private Glass3dModelService modelService;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        configRepo = mock(Glass3dConfigurationRepository.class);
        layerRepo = mock(Glass3dLayerRepository.class);
        approvalRepo = mock(Glass3dApprovalRepository.class);
        modelService = mock(Glass3dModelService.class);
        objectMapper = new ObjectMapper();
        objectMapper.findAndRegisterModules();
        configService = new Glass3dConfigurationService(configRepo, layerRepo, approvalRepo);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void tenantIsolationBlocksCrossTenantReadUpdateAndDelete() {
        UUID configId = UUID.randomUUID();
        TenantContext.setTenantId(TENANT_B);
        when(configRepo.findByIdAndCompanyId(configId, TENANT_B)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> configService.getConfigurationById(configId));
        assertThrows(ResourceNotFoundException.class, () -> configService.updateConfiguration(configId, new Glass3dConfigurationDto()));
        assertThrows(ResourceNotFoundException.class, () -> configService.deleteConfiguration(configId));
    }

    @Test
    void approvedConfigurationsAreImmutableAndCanBeClonedToDraft() {
        UUID configId = UUID.randomUUID();
        UUID actorId = UUID.randomUUID();
        TenantContext.setTenantId(TENANT_A);

        Glass3dConfigurationEntity approved = new Glass3dConfigurationEntity();
        approved.setId(configId);
        approved.setCompanyId(TENANT_A);
        approved.setCode("CFG-LOCKED");
        approved.setName("Approved Curtain Wall");
        approved.setStatus("APPROVED");
        approved.setWidthMm(new BigDecimal("1200"));
        approved.setHeightMm(new BigDecimal("1800"));
        approved.setThicknessMm(new BigDecimal("24"));

        when(configRepo.findByIdAndCompanyId(configId, TENANT_A)).thenReturn(Optional.of(approved));
        when(layerRepo.findByConfigurationIdOrderByLayerSequenceAsc(configId)).thenReturn(List.of());
        when(configRepo.save(any(Glass3dConfigurationEntity.class))).thenAnswer(inv -> {
            Glass3dConfigurationEntity saved = inv.getArgument(0);
            if (saved.getId() == null) saved.setId(UUID.randomUUID());
            return saved;
        });

        assertThrows(BusinessRuleException.class,
                () -> configService.updateConfiguration(configId, new Glass3dConfigurationDto()));
        assertThrows(BusinessRuleException.class,
                () -> configService.deleteConfiguration(configId));

        Glass3dConfigurationDto cloned = configService.cloneConfiguration(configId, actorId);
        assertEquals("DRAFT", cloned.getStatus());
        assertNotEquals(configId, cloned.getId());
        assertTrue(cloned.getCode().startsWith("CFG-LOCKED-R"));
    }

    @Test
    void exportsProduceValidPdfHeaderEscapedJsonFormulaSafeCsvAndValidGlbBinary() throws Exception {
        UUID configId = UUID.randomUUID();
        TenantContext.setTenantId(TENANT_A);

        Glass3dConfigurationEntity entity = new Glass3dConfigurationEntity();
        entity.setId(configId);
        entity.setCompanyId(TENANT_A);
        entity.setCode("CFG-EXP-1");
        entity.setName("=Dangerous \"Quoted\"\nPanel");
        entity.setGlassType("DOUBLE_GLAZED");
        entity.setShape("RECTANGULAR");
        entity.setWidthMm(new BigDecimal("1200"));
        entity.setHeightMm(new BigDecimal("1800"));
        entity.setThicknessMm(new BigDecimal("24"));
        entity.setStatus("DRAFT");

        when(configRepo.findByIdAndCompanyId(configId, TENANT_A)).thenReturn(Optional.of(entity));
        when(layerRepo.findByConfigurationIdOrderByLayerSequenceAsc(configId)).thenReturn(List.of());

        Glass3dExportService exportService = new Glass3dExportService(configService, modelService, objectMapper);

        // 1. Valid JSON despite quotes and newlines
        byte[] jsonBytes = exportService.exportConfigurationAsJson(configId);
        JsonNode parsed = objectMapper.readTree(jsonBytes);
        assertEquals("=Dangerous \"Quoted\"\nPanel", parsed.get("name").asText());

        // 2. Formula-safe CSV
        String csv = new String(exportService.exportConfigurationAsCsv(configId), StandardCharsets.UTF_8);
        assertTrue(csv.contains("'=Dangerous"));

        // 3. Real PDF with %PDF- magic header
        byte[] pdfBytes = exportService.generateTechnicalReport(configId);
        assertTrue(pdfBytes.length > 500);
        assertEquals("%PDF-", new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII));

        // 4. Valid GLB 2.0 binary with "glTF" magic header and version 2
        byte[] glbBytes = exportService.exportConfigurationAsGlb(configId);
        assertTrue(glbBytes.length > 64);
        ByteBuffer hdr = ByteBuffer.wrap(glbBytes, 0, 12).order(ByteOrder.LITTLE_ENDIAN);
        assertEquals(0x46546C67, hdr.getInt());
        assertEquals(2, hdr.getInt());
        assertEquals(glbBytes.length, hdr.getInt());
    }

    @Test
    void storageServiceValidatesGlbHeaderAndEnforcesTenantPathConfinement(@TempDir Path tempDir) {
        Glass3dModelStorageService storage = new Glass3dModelStorageService(tempDir.toString(), objectMapper);
        UUID modelId = UUID.randomUUID();

        // Reject invalid non-GLB binary
        MockMultipartFile badFile = new MockMultipartFile("file", "fake.glb", "model/gltf-binary",
                "NOT A REAL GLB FILE".getBytes(StandardCharsets.UTF_8));
        assertThrows(BadRequestException.class, () -> storage.storeModelFile(TENANT_A, modelId, 1, badFile));

        // Accept valid GLB 2.0 binary
        Glass3dExportService exportHelper = new Glass3dExportService(configService, modelService, objectMapper);
        UUID cfgId = UUID.randomUUID();
        TenantContext.setTenantId(TENANT_A);
        Glass3dConfigurationEntity cfg = new Glass3dConfigurationEntity();
        cfg.setId(cfgId);
        cfg.setCompanyId(TENANT_A);
        cfg.setCode("C1");
        cfg.setName("Panel");
        cfg.setWidthMm(new BigDecimal("1000"));
        cfg.setHeightMm(new BigDecimal("1000"));
        cfg.setThicknessMm(new BigDecimal("10"));
        when(configRepo.findByIdAndCompanyId(cfgId, TENANT_A)).thenReturn(Optional.of(cfg));
        when(layerRepo.findByConfigurationIdOrderByLayerSequenceAsc(cfgId)).thenReturn(List.of());
        byte[] validGlb = exportHelper.exportConfigurationAsGlb(cfgId);

        MockMultipartFile goodFile = new MockMultipartFile("file", "panel.glb", "model/gltf-binary", validGlb);
        Glass3dModelStorageService.StoredAsset stored = storage.storeModelFile(TENANT_A, modelId, 1, goodFile);
        assertEquals(validGlb.length, stored.fileSize());
        assertEquals(64, stored.sha256Checksum().length());

        // Tenant A can read; Tenant B cannot read Tenant A's file
        assertArrayEquals(validGlb, storage.readStoredFile(TENANT_A, stored.relativePath()));
        assertThrows(ResourceNotFoundException.class, () -> storage.readStoredFile(TENANT_B, stored.relativePath()));
    }

    @Test
    void featureInterceptorBlocksGlass3dApiWhenFeatureDisabled() throws Exception {
        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);
        CrossCompanyAccessGrantRepository grantRepo = mock(CrossCompanyAccessGrantRepository.class);
        SecurityAuditService auditService = mock(SecurityAuditService.class);

        when(featureAccessService.getConfigVersion(any())).thenReturn(1L);
        when(featureAccessService.isEnabled("GLASS_3D_STUDIO")).thenReturn(false);

        FeatureAndBoundaryInterceptor interceptor =
                new FeatureAndBoundaryInterceptor(featureAccessService, grantRepo, auditService, objectMapper);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/glass3d/models");
        MockHttpServletResponse res = new MockHttpServletResponse();

        boolean allowed = interceptor.preHandle(req, res, new Object());
        assertFalse(allowed);
        assertEquals(403, res.getStatus());
        assertTrue(res.getContentAsString().contains("FEATURE_DISABLED"));
        assertTrue(res.getContentAsString().contains("GLASS_3D_STUDIO"));
    }
}
