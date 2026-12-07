package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.featuremanagement.application.service.FeatureRegistryCatalog;
import com.project.modules.featuremanagement.web.controller.FeatureAndBoundaryInterceptor;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import com.project.modules.glass3dstudio.application.service.Glass3dExportService;
import com.project.modules.glass3dstudio.application.service.Glass3dGlbMeshBuilder;
import com.project.modules.glass3dstudio.application.service.Glass3dModelService;
import com.project.modules.glass3dstudio.application.service.Glass3dModelStorageService;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dApprovalRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.glass3dstudio.web.Glass3dCategoryController;
import com.project.modules.glass3dstudio.web.Glass3dConfigurationController;
import com.project.modules.glass3dstudio.web.Glass3dExportController;
import com.project.modules.glass3dstudio.web.Glass3dModelController;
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
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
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
    private Glass3dGlbMeshBuilder glbMeshBuilder;

    @BeforeEach
    void setUp() {
        configRepo = mock(Glass3dConfigurationRepository.class);
        layerRepo = mock(Glass3dLayerRepository.class);
        approvalRepo = mock(Glass3dApprovalRepository.class);
        modelService = mock(Glass3dModelService.class);
        objectMapper = new ObjectMapper();
        objectMapper.findAndRegisterModules();
        glbMeshBuilder = new Glass3dGlbMeshBuilder(objectMapper);
        configService = new Glass3dConfigurationService(configRepo, layerRepo, approvalRepo);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private JsonNode parseAndValidateGlb(byte[] glbBytes) throws Exception {
        assertTrue(glbBytes.length > 64, "GLB must be > 64 bytes");
        ByteBuffer hdr = ByteBuffer.wrap(glbBytes, 0, 20).order(ByteOrder.LITTLE_ENDIAN);
        assertEquals(0x46546C67, hdr.getInt(), "GLB magic must equal 'glTF'");
        assertEquals(2, hdr.getInt(), "GLB version must be 2");
        assertEquals(glbBytes.length, hdr.getInt(), "GLB declared length must equal byte length");

        int jsonLen = hdr.getInt();
        int jsonType = hdr.getInt();
        assertEquals(0x4E4F534A, jsonType, "Chunk 0 must be JSON");
        assertTrue(20 + jsonLen <= glbBytes.length);

        String jsonStr = new String(glbBytes, 20, jsonLen, StandardCharsets.UTF_8).trim();
        JsonNode root = objectMapper.readTree(jsonStr);
        assertEquals("2.0", root.path("asset").path("version").asText());
        assertTrue(root.path("meshes").isArray() && root.path("meshes").size() >= 1);
        assertTrue(root.path("nodes").isArray() && root.path("nodes").size() >= 1);
        assertTrue(root.path("materials").isArray() && root.path("materials").size() >= 1);

        // Verify every primitive has both POSITION and NORMAL accessors with exact min/max bounds
        for (JsonNode mesh : root.path("meshes")) {
            JsonNode prim = mesh.path("primitives").get(0);
            int posIdx = prim.path("attributes").path("POSITION").asInt(-1);
            int normIdx = prim.path("attributes").path("NORMAL").asInt(-1);
            assertTrue(posIdx >= 0, "Mesh primitive must declare POSITION attribute");
            assertTrue(normIdx >= 0, "Mesh primitive must declare NORMAL attribute");
            JsonNode posAcc = root.path("accessors").get(posIdx);
            assertEquals(3, posAcc.path("min").size());
            assertEquals(3, posAcc.path("max").size());
            assertTrue(posAcc.path("count").asInt() >= 8);
        }
        return root;
    }

    @Test
    void backendGlbBuilderGeneratesParametricMultiLayerCurvedCustomAndDrilledGeometry() throws Exception {
        // 1. Double-glazed IGU with rounded corners -> 4 meshes (2 glass + spacer + gas cavity)
        Glass3dConfigurationDto igu = new Glass3dConfigurationDto();
        igu.setCode("IGU-1");
        igu.setName("Double IGU");
        igu.setGlassType("DOUBLE_GLAZED");
        igu.setShape("RECTANGULAR");
        igu.setWidthMm(new BigDecimal("1200"));
        igu.setHeightMm(new BigDecimal("1800"));
        igu.setThicknessMm(new BigDecimal("12")); // solid glass sum; cavity is excluded
        igu.setCornerRadiusMm(new BigDecimal("60"));
        igu.setSpacerThicknessMm(new BigDecimal("12"));
        igu.setCustomProperties("{\"spacerMaterial\":\"WARM_EDGE\",\"gasFill\":\"ARGON\"}");

        byte[] iguGlb = glbMeshBuilder.buildConfigurationGlb(igu);
        JsonNode iguJson = parseAndValidateGlb(iguGlb);
        assertEquals(4, iguJson.path("meshes").size(), "Double IGU GLB must export 2 panes + spacer + cavity");
        // Rounded corners produce far more vertices than an 8-vertex box
        assertTrue(iguJson.path("accessors").get(0).path("count").asInt() > 40);

        // 2. Curved cylindrical glass -> significant Z sagitta depth (far exceeding 10mm flat pane)
        Glass3dConfigurationDto curved = new Glass3dConfigurationDto();
        curved.setCode("CRV-1");
        curved.setName("Curved Facade");
        curved.setGlassType("CURVED");
        curved.setShape("RECTANGULAR");
        curved.setWidthMm(new BigDecimal("1200"));
        curved.setHeightMm(new BigDecimal("2000"));
        curved.setThicknessMm(new BigDecimal("10"));
        curved.setCustomProperties("{\"bendRadiusMm\":1400,\"arcAngleDeg\":55}");

        byte[] curvedGlb = glbMeshBuilder.buildConfigurationGlb(curved);
        JsonNode curvedJson = parseAndValidateGlb(curvedGlb);
        JsonNode posAcc = curvedJson.path("accessors").get(0);
        double depthZ = posAcc.path("max").get(2).asDouble() - posAcc.path("min").get(2).asDouble();
        assertTrue(depthZ > 0.10, "Curved glass GLB must have cylindrical sagitta depth > 0.10m, got " + depthZ);

        // 3. Circular & Oval shapes
        for (String shape : List.of("CIRCULAR", "OVAL")) {
            Glass3dConfigurationDto cfg = new Glass3dConfigurationDto();
            cfg.setCode("SHP-" + shape);
            cfg.setGlassType("TEMPERED");
            cfg.setShape(shape);
            cfg.setWidthMm(new BigDecimal("1400"));
            cfg.setHeightMm(new BigDecimal("1000"));
            cfg.setThicknessMm(new BigDecimal("10"));
            JsonNode json = parseAndValidateGlb(glbMeshBuilder.buildConfigurationGlb(cfg));
            JsonNode p = json.path("accessors").get(0);
            double w = p.path("max").get(0).asDouble() - p.path("min").get(0).asDouble();
            double h = p.path("max").get(1).asDouble() - p.path("min").get(1).asDouble();
            if ("CIRCULAR".equals(shape)) {
                assertEquals(1.0, w, 0.02);
                assertEquals(1.0, h, 0.02);
            } else {
                assertEquals(1.4, w, 0.02);
                assertEquals(1.0, h, 0.02);
            }
        }

        // 4. All 5 CUSTOM presets + hardware drill holes + Laminated interlayer + Triple IGU
        for (String preset : List.of("ARCH_TOP", "NOTCHED_SHOWER", "TRAPEZOID", "L_CUTOUT", "OCTAGON")) {
            Glass3dConfigurationDto custom = new Glass3dConfigurationDto();
            custom.setCode("CST-" + preset);
            custom.setGlassType("LAMINATED");
            custom.setShape("CUSTOM");
            custom.setWidthMm(new BigDecimal("1000"));
            custom.setHeightMm(new BigDecimal("2000"));
            custom.setThicknessMm(new BigDecimal("13.52"));
            custom.setInterlayerType("PVB");
            custom.setCustomProperties("{\"customShapePreset\":\"" + preset
                    + "\",\"interlayerThicknessMm\":1.52,\"drillHoles\":[{\"xMm\":0,\"yMm\":0,\"diameterMm\":24}]}");
            JsonNode json = parseAndValidateGlb(glbMeshBuilder.buildConfigurationGlb(custom));
            assertEquals(3, json.path("meshes").size(), "Laminated GLB must export outer + interlayer + inner");
        }

        Glass3dConfigurationDto triple = new Glass3dConfigurationDto();
        triple.setCode("TRP-1");
        triple.setGlassType("TRIPLE_GLAZED");
        triple.setShape("RECTANGULAR");
        triple.setWidthMm(new BigDecimal("1000"));
        triple.setHeightMm(new BigDecimal("1500"));
        triple.setThicknessMm(new BigDecimal("18")); // three 6mm lites; cavities are excluded
        triple.setSpacerThicknessMm(new BigDecimal("12"));
        JsonNode tripleJson = parseAndValidateGlb(glbMeshBuilder.buildConfigurationGlb(triple));
        // 3 glass panes + 2 spacers + 2 gas cavities = 7 meshes
        assertEquals(7, tripleJson.path("meshes").size());
    }

    @Test
    void engineeringMetricsSeparateExactMassFromPreliminaryNonCertifiedThermalEstimates() {
        Glass3dConfigurationDto iguAir = new Glass3dConfigurationDto();
        iguAir.setGlassType("DOUBLE_GLAZED");
        iguAir.setShape("RECTANGULAR");
        iguAir.setWidthMm(new BigDecimal("1000"));
        iguAir.setHeightMm(new BigDecimal("1000"));
        iguAir.setThicknessMm(new BigDecimal("12")); // 6+6mm solid glass; cavity is excluded
        iguAir.setSpacerThicknessMm(new BigDecimal("16"));
        iguAir.setCustomProperties("{\"spacerMaterial\":\"WARM_EDGE\",\"gasFill\":\"AIR\"}");

        Glass3dConfigurationDto iguArgon = new Glass3dConfigurationDto();
        iguArgon.setGlassType("DOUBLE_GLAZED");
        iguArgon.setShape("RECTANGULAR");
        iguArgon.setWidthMm(new BigDecimal("1000"));
        iguArgon.setHeightMm(new BigDecimal("1000"));
        iguArgon.setThicknessMm(new BigDecimal("12"));
        iguArgon.setSpacerThicknessMm(new BigDecimal("16"));
        iguArgon.setCustomProperties("{\"spacerMaterial\":\"WARM_EDGE\",\"gasFill\":\"ARGON\"}");

        Glass3dGlbMeshBuilder.EngineeringMetrics airMetrics = glbMeshBuilder.computeMetrics(iguAir);
        Glass3dGlbMeshBuilder.EngineeringMetrics argonMetrics = glbMeshBuilder.computeMetrics(iguArgon);

        // Nominal mass must NOT weigh the 16mm air cavity as solid glass!
        // 12mm glass = 30.0 kg/m² + 4m * 0.09 kg/m warm-edge spacer = 30.36 kg
        assertEquals(30.36, airMetrics.estimatedWeightKg(), 0.25);
        assertEquals(1.0, airMetrics.areaM2(), 0.001);
        assertEquals(4.0, airMetrics.perimeterM(), 0.001);
        assertTrue(argonMetrics.uValueWm2K() < airMetrics.uValueWm2K(),
                "Argon cavity must yield lower U-value estimate than Air");
        assertTrue(Glass3dGlbMeshBuilder.ESTIMATE_DISCLAIMER.toLowerCase().contains("not certified"));
    }

    @Test
    void solidStackThicknessContractProducesMatchingDoubleAndTripleTotalsAndCurvedDevelopedArea() {
        for (String[] sample : List.of(
                new String[] {"DOUBLE_GLAZED", "10", "8", "18"},
                new String[] {"DOUBLE_GLAZED", "16", "20", "36"},
                new String[] {"TRIPLE_GLAZED", "12", "8", "28"},
                new String[] {"TRIPLE_GLAZED", "21", "14", "49"})) {
            Glass3dConfigurationDto cfg = new Glass3dConfigurationDto();
            cfg.setGlassType(sample[0]);
            cfg.setShape("RECTANGULAR");
            cfg.setWidthMm(new BigDecimal("1000"));
            cfg.setHeightMm(new BigDecimal("1000"));
            cfg.setThicknessMm(new BigDecimal(sample[1]));
            cfg.setSpacerThicknessMm(new BigDecimal(sample[2]));
            assertEquals(Double.parseDouble(sample[3]), glbMeshBuilder.computeMetrics(cfg).totalThicknessMm(), 0.001);
        }

        Glass3dConfigurationDto curved = new Glass3dConfigurationDto();
        curved.setGlassType("CURVED");
        curved.setShape("RECTANGULAR");
        curved.setWidthMm(new BigDecimal("1200"));
        curved.setHeightMm(new BigDecimal("2000"));
        curved.setThicknessMm(new BigDecimal("10"));
        curved.setCustomProperties("{\"bendRadiusMm\":1400,\"arcAngleDeg\":55}");
        assertEquals(2.687, glbMeshBuilder.computeMetrics(curved).areaM2(), 0.002);

        curved.setCustomProperties("{\"bendRadiusMm\":5,\"arcAngleDeg\":55}");
        assertThrows(IllegalArgumentException.class, () -> glbMeshBuilder.computeMetrics(curved));
        curved.setCustomProperties("{\"bendRadiusMm\":1400,\"arcAngleDeg\":151}");
        assertThrows(IllegalArgumentException.class, () -> glbMeshBuilder.computeMetrics(curved));
    }

    @Test
    void writesRepresentativeBackendGlbsForIndependentValidator() throws Exception {
        Path output = Path.of("target", "glb-validation");
        Files.createDirectories(output);

        Glass3dConfigurationDto doubleIgu = new Glass3dConfigurationDto();
        doubleIgu.setCode("double-igu");
        doubleIgu.setGlassType("DOUBLE_GLAZED");
        doubleIgu.setShape("RECTANGULAR");
        doubleIgu.setWidthMm(new BigDecimal("1200"));
        doubleIgu.setHeightMm(new BigDecimal("1800"));
        doubleIgu.setThicknessMm(new BigDecimal("12"));
        doubleIgu.setSpacerThicknessMm(new BigDecimal("12"));
        Files.write(output.resolve("double-igu.glb"), glbMeshBuilder.buildConfigurationGlb(doubleIgu));

        Glass3dConfigurationDto tripleIgu = new Glass3dConfigurationDto();
        tripleIgu.setCode("triple-igu");
        tripleIgu.setGlassType("TRIPLE_GLAZED");
        tripleIgu.setShape("RECTANGULAR");
        tripleIgu.setWidthMm(new BigDecimal("1000"));
        tripleIgu.setHeightMm(new BigDecimal("1500"));
        tripleIgu.setThicknessMm(new BigDecimal("18"));
        tripleIgu.setSpacerThicknessMm(new BigDecimal("12"));
        Files.write(output.resolve("triple-igu.glb"), glbMeshBuilder.buildConfigurationGlb(tripleIgu));

        Glass3dConfigurationDto curved = new Glass3dConfigurationDto();
        curved.setCode("curved");
        curved.setGlassType("CURVED");
        curved.setShape("RECTANGULAR");
        curved.setWidthMm(new BigDecimal("1200"));
        curved.setHeightMm(new BigDecimal("1800"));
        curved.setThicknessMm(new BigDecimal("10"));
        curved.setCustomProperties("{\"bendRadiusMm\":1400,\"arcAngleDeg\":55}");
        Files.write(output.resolve("curved.glb"), glbMeshBuilder.buildConfigurationGlb(curved));

        Glass3dConfigurationDto drilled = new Glass3dConfigurationDto();
        drilled.setCode("drilled");
        drilled.setGlassType("TEMPERED");
        drilled.setShape("RECTANGULAR");
        drilled.setWidthMm(new BigDecimal("1000"));
        drilled.setHeightMm(new BigDecimal("2000"));
        drilled.setThicknessMm(new BigDecimal("10"));
        drilled.setCustomProperties("{\"drillHoles\":[{\"xMm\":0,\"yMm\":-500,\"diameterMm\":24}]}");
        Files.write(output.resolve("drilled.glb"), glbMeshBuilder.buildConfigurationGlb(drilled));

        Glass3dConfigurationDto customCutout = new Glass3dConfigurationDto();
        customCutout.setCode("custom-cutout");
        customCutout.setGlassType("TEMPERED");
        customCutout.setShape("CUSTOM");
        customCutout.setWidthMm(new BigDecimal("1000"));
        customCutout.setHeightMm(new BigDecimal("2000"));
        customCutout.setThicknessMm(new BigDecimal("10"));
        customCutout.setCustomProperties("{\"customShapePreset\":\"NOTCHED_SHOWER\"}");
        Files.write(output.resolve("custom-cutout.glb"), glbMeshBuilder.buildConfigurationGlb(customCutout));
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
    void exportsProduceValidPdfHeaderEscapedJsonFormulaSafeCsvAndParametricGlbBinary() throws Exception {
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
        entity.setSpacerThicknessMm(new BigDecimal("12"));
        entity.setStatus("DRAFT");

        when(configRepo.findByIdAndCompanyId(configId, TENANT_A)).thenReturn(Optional.of(entity));
        when(layerRepo.findByConfigurationIdOrderByLayerSequenceAsc(configId)).thenReturn(List.of());

        Glass3dExportService exportService = new Glass3dExportService(configService, modelService, objectMapper);

        byte[] jsonBytes = exportService.exportConfigurationAsJson(configId);
        JsonNode parsed = objectMapper.readTree(jsonBytes);
        assertEquals("=Dangerous \"Quoted\"\nPanel", parsed.get("name").asText());

        String csv = new String(exportService.exportConfigurationAsCsv(configId), StandardCharsets.UTF_8);
        assertTrue(csv.contains("'=Dangerous"));
        assertTrue(csv.toLowerCase().contains("preliminary analytical estimate"));

        byte[] pdfBytes = exportService.generateTechnicalReport(configId);
        assertTrue(pdfBytes.length > 500);
        assertEquals("%PDF-", new String(pdfBytes, 0, 5, StandardCharsets.US_ASCII));

        byte[] glbBytes = exportService.exportConfigurationAsGlb(configId);
        JsonNode glbJson = parseAndValidateGlb(glbBytes);
        assertEquals(4, glbJson.path("meshes").size());
    }

    @Test
    void storageServiceValidatesMagicBytesRejectsTraversalAndEnforcesTenantConfinement(@TempDir Path tempDir) {
        Glass3dModelStorageService storage = new Glass3dModelStorageService(tempDir.toString(), objectMapper);
        UUID modelId = UUID.randomUUID();

        // Reject invalid non-GLB binary
        MockMultipartFile badFile = new MockMultipartFile("file", "fake.glb", "model/gltf-binary",
                "NOT A REAL GLB FILE".getBytes(StandardCharsets.UTF_8));
        assertThrows(BadRequestException.class, () -> storage.storeModelFile(TENANT_A, modelId, 1, badFile));

        // Reject spoofed PNG thumbnail with HTML payload
        MockMultipartFile badThumb = new MockMultipartFile("thumbnail", "evil.png", "image/png",
                "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8));
        assertThrows(BadRequestException.class, () -> storage.storeThumbnailFile(TENANT_A, modelId, 1, badThumb));

        // Reject path traversal attempts
        assertThrows(BadRequestException.class,
                () -> storage.readStoredFile(TENANT_A, "../" + TENANT_B + "/secret.glb"));
        assertThrows(BadRequestException.class,
                () -> storage.readStoredFile(TENANT_A, TENANT_A + "/../../etc/passwd"));

        // Accept valid GLB 2.0 binary
        Glass3dConfigurationDto dto = new Glass3dConfigurationDto();
        dto.setGlassType("TEMPERED");
        dto.setShape("RECTANGULAR");
        dto.setWidthMm(new BigDecimal("1000"));
        dto.setHeightMm(new BigDecimal("1000"));
        dto.setThicknessMm(new BigDecimal("10"));
        byte[] validGlb = glbMeshBuilder.buildConfigurationGlb(dto);

        MockMultipartFile goodFile = new MockMultipartFile("file", "panel.glb", "model/gltf-binary", validGlb);
        Glass3dModelStorageService.StoredAsset stored = storage.storeModelFile(TENANT_A, modelId, 1, goodFile);
        assertEquals(validGlb.length, stored.fileSize());
        assertEquals(64, stored.sha256Checksum().length());

        // Tenant A can read; Tenant B cannot read Tenant A's file
        assertArrayEquals(validGlb, storage.readStoredFile(TENANT_A, stored.relativePath()));
        assertThrows(ResourceNotFoundException.class, () -> storage.readStoredFile(TENANT_B, stored.relativePath()));
    }

    @Test
    void allGlass3dControllerEndpointsEnforceExplicitRoleOrAuthorityRbac() {
        List<Class<?>> controllers = List.of(
                Glass3dModelController.class,
                Glass3dConfigurationController.class,
                Glass3dCategoryController.class,
                Glass3dExportController.class
        );
        for (Class<?> controller : controllers) {
            for (Method method : controller.getDeclaredMethods()) {
                PreAuthorize preAuth = method.getAnnotation(PreAuthorize.class);
                if (preAuth != null) {
                    String expr = preAuth.value().trim();
                    assertNotEquals("isAuthenticated()", expr,
                            controller.getSimpleName() + "." + method.getName()
                                    + " must not use weak @PreAuthorize(\"isAuthenticated()\")");
                    assertTrue(expr.contains("hasAnyRole") || expr.contains("hasAnyAuthority") || expr.contains("hasPermission"),
                            controller.getSimpleName() + "." + method.getName()
                                    + " must require explicit roles, authorities, or centralized permission check");
                }
            }
        }
    }

    @Test
    void featureRegistryAndInterceptorEnforceGlass3dStudioEntitlement() throws Exception {
        // Verify FeatureRegistryCatalog registers GLASS_3D_STUDIO so H2 test/E2E profiles work cleanly
        assertTrue(FeatureRegistryCatalog.defaultDefinitions().stream()
                .map(FeatureRegistryCatalog.FeatureDefinition::featureKey)
                .anyMatch("GLASS_3D_STUDIO"::equals));

        FeatureAccessService featureAccessService = mock(FeatureAccessService.class);
        CrossCompanyAccessGrantRepository grantRepo = mock(CrossCompanyAccessGrantRepository.class);
        SecurityAuditService auditService = mock(SecurityAuditService.class);

        when(featureAccessService.getConfigVersion(any())).thenReturn(1);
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
