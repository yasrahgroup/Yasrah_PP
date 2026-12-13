package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.RegisterFeatureRequest;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.service.Glass3dConfigurationService;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dApprovalRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glass3dstudio.domain.repository.Glass3dLayerRepository;
import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.*;
import com.project.modules.glassengineering.application.service.GlassConfigurationEngine;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationLayerEntity;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class GlassConfigurationEngineTest {

    private static final UUID TENANT_A = TenantContext.DEFAULT_TENANT_ID;
    private static final UUID TENANT_B = UUID.fromString("22222222-2222-2222-2222-222222222222");

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;
    @Autowired private FeatureAccessService featureAccessService;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService subscriptionValidationService;
    @Autowired private UserRepository userRepository;
    @Autowired private GlassConfigurationEngine engine;

    private Authentication tenantAAuth;
    private Authentication tenantAReadOnlyAuth;
    private Authentication tenantBAuth;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TENANT_A);
        ensureTenant(TENANT_A, "Default Tenant", "default-tenant");
        ensureTenant(TENANT_B, "Tenant B", "tenant-b-glass");

        featureAccessService.registerFeature(new RegisterFeatureRequest(
                "GLASS_CONFIGURATOR", "Glass Configurator", "Parametric Glass Configuration Engine",
                "ESTIMATION", null, "ENGINEERING", false, true,
                List.of(), List.of("GLASS.CONFIG.MANAGE"), List.of("/glass-configurations"),
                "ACTIVE", Map.of(), 34
        ));
        featureAccessService.setGlobalFeature("GLASS_CONFIGURATOR", true);

        UserEntity adminA = helper.ensureUser("gc_eng_a", "Glass Engineer A", "Pass123456!", UserRole.MANAGER);
        tenantAAuth = authFor(adminA, Set.of("GLASS.CONFIG.MANAGE"));

        UserEntity viewerA = helper.ensureUser("gc_view_a", "Glass Viewer A", "Pass123456!", UserRole.VIEWER);
        tenantAReadOnlyAuth = authFor(viewerA, Set.of("REPORTING.VIEW"));

        TenantContext.setTenantId(TENANT_B);
        UserEntity adminB = helper.ensureUser("gc_eng_b", "Glass Engineer B", "Pass123456!", UserRole.MANAGER);
        if (!TENANT_B.equals(adminB.getTenantId())) {
            adminB.setTenantId(TENANT_B);
            adminB = userRepository.saveAndFlush(adminB);
        }
        tenantBAuth = authFor(adminB, Set.of("GLASS.CONFIG.MANAGE"));
        TenantContext.setTenantId(TENANT_A);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void parametricValidationEnforcesGlazingRulesAndPhysicsCalculations() {
        // 1. Valid Double IGU with Low-E + Argon
        GlassConfigurationEntity igu = new GlassConfigurationEntity();
        igu.setGlazingType("DOUBLE_IGU");
        igu.setWidthMm(new BigDecimal("1200"));
        igu.setHeightMm(new BigDecimal("2000"));
        igu.setEdgeProcessType("FLAT_GRIND");
        igu.setDrillingCount(0);
        igu.setCutoutCount(0);

        GlassConfigurationLayerEntity outer = layer(1, "GLASS", "TEMPERED", "6", "CLEAR", "LOW_E", null, null, null);
        GlassConfigurationLayerEntity cavity = layer(2, "SPACER", null, "16", null, null, "WARM_EDGE", "ARGON", null);
        GlassConfigurationLayerEntity inner = layer(3, "GLASS", "TEMPERED", "6", "CLEAR", null, null, null, null);
        GlassValidationResult argonRes = engine.validateAndCompute(igu, List.of(outer, cavity, inner));

        assertThat(argonRes.valid()).isTrue();
        assertThat(argonRes.totalThicknessMm()).isEqualByComparingTo("28.00");
        assertThat(argonRes.estimatedUValueWm2k()).isLessThan(new BigDecimal("1.500"));

        // 2. Same IGU with AIR instead of ARGON must yield higher U-value
        cavity.setGasFill("AIR");
        GlassValidationResult airRes = engine.validateAndCompute(igu, List.of(outer, cavity, inner));
        assertThat(airRes.estimatedUValueWm2k()).isGreaterThan(argonRes.estimatedUValueWm2k());

        // 3. Invalid RAW edge + holes auto-tempering conflict
        GlassConfigurationEntity badSingle = new GlassConfigurationEntity();
        badSingle.setGlazingType("SINGLE");
        badSingle.setWidthMm(new BigDecimal("1000"));
        badSingle.setHeightMm(new BigDecimal("1500"));
        badSingle.setEdgeProcessType("RAW");
        badSingle.setDrillingCount(2);
        GlassValidationResult badRes = engine.validateAndCompute(badSingle,
                List.of(layer(1, "GLASS", "FLOAT", "10", "CLEAR", null, null, null, null)));

        assertThat(badRes.valid()).isFalse();
        assertThat(badRes.temperingRequired()).isTrue();
        assertThat(badRes.issues()).extracting(ValidationIssue::code).contains("RAW_EDGE_TEMPERING_CONFLICT");

        // 4. Laminated without interlayer fails
        GlassConfigurationEntity badLam = new GlassConfigurationEntity();
        badLam.setGlazingType("LAMINATED");
        badLam.setWidthMm(new BigDecimal("1000"));
        badLam.setHeightMm(new BigDecimal("1500"));
        badLam.setEdgeProcessType("FLAT_POLISH");
        GlassValidationResult lamRes = engine.validateAndCompute(badLam, List.of(
                layer(1, "GLASS", "FLOAT", "6", null, null, null, null, null),
                layer(2, "GLASS", "FLOAT", "6", null, null, null, null, null)
        ));
        assertThat(lamRes.valid()).isFalse();
        assertThat(lamRes.issues()).extracting(ValidationIssue::code).contains("LAMINATED_INTERLAYER_MISSING");
    }

    @Test
    void configurableCatalogAndRulesDriveBomAndRoutingApprovalVersionConflictAndTenantIsolation() throws Exception {
        String code = "GC-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        // RBAC checks
        mockMvc.perform(get("/api/v1/glass-configurations"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/glass-configurations")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAReadOnlyAuth)))
                .andExpect(status().isForbidden());

        // 1. Add custom operation + rule (SILK_SCREEN for shape RECTANGULAR)
        String customOpCode = "OP_SILK_" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        mockMvc.perform(post("/api/v1/glass-configurations/operations")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "operation_code": "%s",
                                  "operation_name": "Ceramic Frit Silk Screen",
                                  "stage": "SILK_SCREEN",
                                  "default_work_center_code": "WC-FRIT-01",
                                  "qty_type": "SQM",
                                  "setup_minutes": 15,
                                  "run_minutes_per_unit": 6.5,
                                  "rate_per_unit": 14.0
                                }
                                """.formatted(customOpCode)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stage").value("SILK_SCREEN"));

        String customRuleCode = "R-CUSTOM-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        mockMvc.perform(post("/api/v1/glass-configurations/rules")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "rule_code": "%s",
                                  "rule_name": "Apply Ceramic Frit Ink",
                                  "glazing_type": "DOUBLE_IGU",
                                  "condition_attribute": "shape",
                                  "condition_operator": "EQ",
                                  "condition_value": "RECTANGULAR",
                                  "target_stage": "SILK_SCREEN",
                                  "operation_code": "%s",
                                  "bom_component_type": "CERAMIC_INK",
                                  "bom_material_code": "INK-BLACK-RAL9005",
                                  "sequence_order": 45,
                                  "qty_formula": "AREA_M2"
                                }
                                """.formatted(customRuleCode, customOpCode)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.target_stage").value("SILK_SCREEN"));

        // 2. Create Double IGU configuration in Tenant A
        MvcResult createRes = mockMvc.perform(post("/api/v1/glass-configurations")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "%s",
                                  "name": "Curtain Wall Double IGU 28mm",
                                  "glazing_type": "DOUBLE_IGU",
                                  "shape": "RECTANGULAR",
                                  "width_mm": 1500,
                                  "height_mm": 2400,
                                  "tempering_required": true,
                                  "heat_soak_required": true,
                                  "edge_process_type": "FLAT_POLISH",
                                  "drilling_count": 2,
                                  "layers": [
                                    {"layer_sequence": 1, "layer_type": "GLASS", "glass_type": "TEMPERED", "thickness_mm": 6, "tint": "CLEAR", "coating": "LOW_E"},
                                    {"layer_sequence": 2, "layer_type": "SPACER", "thickness_mm": 16, "spacer_material": "WARM_EDGE", "gas_fill": "ARGON"},
                                    {"layer_sequence": 3, "layer_type": "GLASS", "glass_type": "TEMPERED", "thickness_mm": 6, "tint": "CLEAR"}
                                  ]
                                }
                                """.formatted(code)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.validation_status").value("VALID"))
                .andExpect(jsonPath("$.total_thickness_mm").value(28.0))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        UUID configId = UUID.fromString(createdJson.get("id").asText());
        long version = createdJson.get("version").asLong();

        // 3. Validate & generate dynamic BOM/Routing
        mockMvc.perform(post("/api/v1/glass-configurations/" + configId + "/validate")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));

        MvcResult bomRes = mockMvc.perform(post("/api/v1/glass-configurations/" + configId + "/generate-bom-routing")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bom.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(5)))
                .andExpect(jsonPath("$.routing.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(8)))
                .andReturn();

        String bomStr = bomRes.getResponse().getContentAsString();
        assertThat(bomStr).contains("INK-BLACK-RAL9005");
        assertThat(bomStr).contains("SILK_SCREEN");
        assertThat(bomStr).contains("HEAT_SOAKING");
        assertThat(bomStr).contains("DRILLING");
        assertThat(bomStr).contains("IGU");

        // 4. Stale @Version conflict -> HTTP 409
        mockMvc.perform(put("/api/v1/glass-configurations/" + configId)
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Stale Update",
                                  "expected_version": 999
                                }
                                """))
                .andExpect(status().isConflict());

        // 5. Approve & verify immutability
        mockMvc.perform(post("/api/v1/glass-configurations/" + configId + "/approve")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "approved_by": "chief-glass-eng"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        mockMvc.perform(put("/api/v1/glass-configurations/" + configId)
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Blocked After Approval\"}"))
                .andExpect(status().isUnprocessableEntity());

        // 6. Cross-tenant isolation: Tenant B cannot read Tenant A's configuration
        mockMvc.perform(get("/api/v1/glass-configurations/" + configId)
                        .header("X-Tenant-Id", TENANT_B.toString())
                        .with(authentication(tenantBAuth)))
                .andExpect(status().isNotFound());
    }

    @Test
    void glass3dStudioPreservesOptionalGlassConfigurationLinkage() {
        Glass3dConfigurationRepository cfgRepo = mock(Glass3dConfigurationRepository.class);
        Glass3dLayerRepository layerRepo = mock(Glass3dLayerRepository.class);
        Glass3dApprovalRepository approvalRepo = mock(Glass3dApprovalRepository.class);
        when(cfgRepo.existsByCompanyIdAndCode(any(), any())).thenReturn(false);
        when(cfgRepo.save(any(Glass3dConfigurationEntity.class))).thenAnswer(inv -> {
            Glass3dConfigurationEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });

        Glass3dConfigurationService svc = new Glass3dConfigurationService(cfgRepo, layerRepo, approvalRepo);
        UUID linkedSpecId = UUID.randomUUID();
        Glass3dConfigurationDto req = new Glass3dConfigurationDto();
        req.setCode("3D-LINK-1");
        req.setName("Linked 3D Spec");
        req.setGlassType("DOUBLE_GLAZED");
        req.setGlassConfigurationId(linkedSpecId);
        req.setWidthMm(new BigDecimal("1200"));
        req.setHeightMm(new BigDecimal("1800"));
        req.setThicknessMm(new BigDecimal("12"));

        Glass3dConfigurationDto created = svc.createConfiguration(req, UUID.randomUUID());
        assertThat(created.getGlassConfigurationId()).isEqualTo(linkedSpecId);
    }

    private GlassConfigurationLayerEntity layer(
            int seq, String type, String glassType, String thickness,
            String tint, String coating, String spacerMat, String gas, String interlayer
    ) {
        GlassConfigurationLayerEntity l = new GlassConfigurationLayerEntity();
        l.setLayerSequence(seq);
        l.setLayerType(type);
        l.setGlassType(glassType);
        l.setThicknessMm(new BigDecimal(thickness));
        l.setTint(tint);
        l.setCoating(coating);
        l.setSpacerMaterial(spacerMat);
        l.setGasFill(gas);
        l.setInterlayerType(interlayer);
        return l;
    }

    private void ensureTenant(UUID id, String name, String slug) {
        if (tenantRepository.findById(id).isEmpty()) {
            TenantEntity t = new TenantEntity();
            t.setId(id);
            t.setName(name);
            t.setSlug(slug);
            t.setStatus("ACTIVE");
            t.setSubscriptionTier("ENTERPRISE");
            tenantRepository.saveAndFlush(t);
        }
        subscriptionValidationService.upsertSubscription(
                id,
                new com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest(
                        "ENTERPRISE", "ACTIVE", 50,
                        java.time.Instant.now().plus(30, java.time.temporal.ChronoUnit.DAYS),
                        "MONTHLY", BigDecimal.ZERO, "AED", true, "Test subscription"
                )
        );
    }

    private Authentication authFor(UserEntity user, Set<String> permissions) {
        UserPrincipal principal = new UserPrincipal(user, permissions);
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }
}
