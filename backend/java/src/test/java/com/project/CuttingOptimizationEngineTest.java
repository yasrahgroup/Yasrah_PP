package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.RegisterFeatureRequest;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.OrderPartDemand;
import com.project.modules.glassengineering.application.service.CuttingOptimizationEngine.OptimizationPlanInput;
import com.project.modules.glassengineering.application.service.CuttingOptimizationEngine.OptimizationPlanResult;
import com.project.modules.glassengineering.application.service.GuillotineBatchOptimizationEngine;
import com.project.modules.glassengineering.application.service.MaxRectsOptimizationEngine;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantView;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CuttingOptimizationEngineTest {

    private static final UUID TENANT_A = TenantContext.DEFAULT_TENANT_ID;
    private static final UUID TENANT_B = UUID.fromString("22222222-2222-2222-2222-222222222222");

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;
    @Autowired private FeatureAccessService featureAccessService;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private SubscriptionValidationService subscriptionValidationService;
    @Autowired private UserRepository userRepository;
    @Autowired private MaxRectsOptimizationEngine maxRectsEngine;
    @Autowired private GuillotineBatchOptimizationEngine guillotineEngine;

    private Authentication tenantAOptimizerAuth;
    private Authentication tenantAExportBlockedAuth;
    private Authentication tenantBAuth;

    @BeforeEach
    void setUp() {
        TenantContext.setTenantId(TENANT_A);
        ensureTenant(TENANT_A, "Default Tenant", "default-tenant");
        ensureTenant(TENANT_B, "Tenant B", "tenant-b-cut");

        featureAccessService.registerFeature(new RegisterFeatureRequest(
                "CUTTING_OPTIMIZATION_AI", "AI Cutting Optimization", "Multi-order AI Cutting & Remnants",
                "ESTIMATION", null, "ENGINEERING", false, true,
                List.of(), List.of("CUTTING.OPTIMIZE", "CUTTING.EXPORT"), List.of("/cutting-optimization"),
                "ACTIVE", Map.of(), 35
        ));
        featureAccessService.registerFeature(new RegisterFeatureRequest(
                "INVENTORY.STOCK_MANAGEMENT", "Stock Management", "Inventory & Remnants",
                "INVENTORY", null, "SUPPLY_CHAIN", false, true,
                List.of(), List.of("INVENTORY.READ", "INVENTORY.WRITE"), List.of("/inventory"),
                "ACTIVE", Map.of(), 51
        ));
        featureAccessService.setGlobalFeature("CUTTING_OPTIMIZATION_AI", true);
        featureAccessService.setGlobalFeature("INVENTORY.STOCK_MANAGEMENT", true);

        UserEntity optA = helper.ensureUser("cut_opt_a", "Cut Optimizer A", "Pass123456!", UserRole.MANAGER);
        tenantAOptimizerAuth = authFor(optA, Set.of(
                "CUTTING.OPTIMIZE", "CUTTING.EXPORT", "INVENTORY.READ", "INVENTORY.WRITE"
        ));

        UserEntity noExportA = helper.ensureUser("cut_noexp_a", "Cut Planner No Export", "Pass123456!", UserRole.OPERATOR);
        tenantAExportBlockedAuth = authFor(noExportA, Set.of("CUTTING.OPTIMIZE"));

        TenantContext.setTenantId(TENANT_B);
        UserEntity optB = helper.ensureUser("cut_opt_b", "Cut Optimizer B", "Pass123456!", UserRole.MANAGER);
        if (!TENANT_B.equals(optB.getTenantId())) {
            optB.setTenantId(TENANT_B);
            optB = userRepository.saveAndFlush(optB);
        }
        tenantBAuth = authFor(optB, Set.of(
                "CUTTING.OPTIMIZE", "CUTTING.EXPORT", "INVENTORY.READ", "INVENTORY.WRITE"
        ));
        TenantContext.setTenantId(TENANT_A);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void replaceableMaxRectsAndGuillotineEnginesSupportMultiOrderNestingAndRemnants() {
        List<OrderPartDemand> demands = List.of(
                new OrderPartDemand("ORD-101", UUID.randomUUID(), "Window-A", new BigDecimal("1000"), new BigDecimal("1500"), 2, true),
                new OrderPartDemand("ORD-102", UUID.randomUUID(), "Door-B", new BigDecimal("900"), new BigDecimal("2100"), 1, true),
                new OrderPartDemand("ORD-102", UUID.randomUUID(), "Transom-C", new BigDecimal("800"), new BigDecimal("600"), 2, true)
        );
        RemnantView remnant = new RemnantView(
                UUID.randomUUID(), "REM-TEST-1", null, null, "CLEAR_FLOAT",
                new BigDecimal("6.00"), new BigDecimal("1200"), new BigDecimal("1000"),
                new BigDecimal("1.2000"), null, "RACK-1", "AVAILABLE", null, 0L
        );

        OptimizationPlanInput input = new OptimizationPlanInput(
                new BigDecimal("3660"), new BigDecimal("2440"),
                new BigDecimal("5"), new BigDecimal("15"), true,
                new BigDecimal("300"), new BigDecimal("300"),
                demands, List.of(remnant)
        );

        OptimizationPlanResult maxRects = maxRectsEngine.optimize(input);
        OptimizationPlanResult guillotine = guillotineEngine.optimize(input);

        assertThat(maxRects.engineCode()).isEqualTo("MAXRECTS_BSSF");
        assertThat(maxRects.unplacedParts()).isEmpty();
        assertThat(maxRects.sheets().stream().anyMatch(s -> "REMNANT".equals(s.sourceType()))).isTrue();
        assertThat(maxRects.sheets().stream().flatMap(s -> s.placements().stream())
                .map(p -> p.orderRef()).distinct()).containsExactlyInAnyOrder("ORD-101", "ORD-102");

        assertThat(guillotine.engineCode()).isEqualTo("GUILLOTINE_XY");
        assertThat(guillotine.unplacedParts()).isEmpty();
        assertThat(guillotine.sheets().stream()
                .filter(s -> "NEW_SHEET".equals(s.sourceType()))
                .flatMap(s -> s.guillotineCuts().stream())).isNotEmpty();
    }

    @Test
    void multiOrderRunRemnantConsumptionMachineExportsAndVersionConflictsWorkEndToEnd() throws Exception {
        // 1. Create and auto-register an available remnant in inventory
        MvcResult remRes = mockMvc.perform(post("/api/v1/inventory/remnants")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "glass_type": "CLEAR_FLOAT",
                                  "thickness_mm": 6.00,
                                  "width_mm": 1200,
                                  "height_mm": 900,
                                  "rack_code": "RACK-A1",
                                  "location": "RACK-A1",
                                  "auto_register": true
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("REGISTERED"))
                .andReturn();
        String remnantId = objectMapper.readTree(remRes.getResponse().getContentAsString()).get("id").asText();

        // Reserve and release remnant back to REGISTERED stock
        mockMvc.perform(post("/api/v1/inventory/remnants/" + remnantId + "/reserve")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\": \"Pre-check reservation\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESERVED"));

        mockMvc.perform(post("/api/v1/inventory/remnants/" + remnantId + "/release")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notes\": \"Release for cutting optimization\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REGISTERED"));

        // 2. Run multi-order optimization with GUILLOTINE_XY consuming the remnant & generating offcuts
        MvcResult runRes = mockMvc.perform(post("/api/v1/cutting-optimizations/runs")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Batch Multi-Order Cut #1",
                                  "glass_type": "CLEAR_FLOAT",
                                  "glass_spec": "6mm Clear Float",
                                  "sheet_width_mm": 3660,
                                  "sheet_height_mm": 2440,
                                  "sheet_thickness_mm": 6.00,
                                  "engine_code": "GUILLOTINE_XY",
                                  "use_remnants": true,
                                  "apply_remnants": true,
                                  "create_offcut_remnants": true,
                                  "parts": [
                                    {"order_ref": "SO-001", "part_name": "=InjectTest", "width_mm": 800, "height_mm": 600, "quantity": 1},
                                    {"order_ref": "SO-002", "part_name": "Facade-Lite", "width_mm": 1400, "height_mm": 1800, "quantity": 1}
                                  ]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.engine_code").value("GUILLOTINE_XY"))
                .andExpect(jsonPath("$.remnants_used_count").value(1))
                .andExpect(jsonPath("$.remnants_created_count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andReturn();

        JsonNode runJson = objectMapper.readTree(runRes.getResponse().getContentAsString());
        UUID runId = UUID.fromString(runJson.get("id").asText());

        // Consumed remnant cannot be reserved again -> 422
        mockMvc.perform(post("/api/v1/inventory/remnants/" + remnantId + "/reserve")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity());

        // 3. Export DXF, CSV (formula safe), and OPTIMA + RBAC check on CUTTING.EXPORT
        mockMvc.perform(get("/api/v1/cutting-optimizations/runs/" + runId + "/export?format=DXF")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAExportBlockedAuth)))
                .andExpect(status().isForbidden());

        MvcResult dxfRes = mockMvc.perform(get("/api/v1/cutting-optimizations/runs/" + runId + "/export?format=DXF")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.format").value("DXF"))
                .andReturn();
        String dxfPayload = objectMapper.readTree(dxfRes.getResponse().getContentAsString()).get("payload").asText();
        assertThat(dxfPayload).contains("SECTION").contains("ENTITIES").contains("LWPOLYLINE").contains("EOF");

        MvcResult csvRes = mockMvc.perform(get("/api/v1/cutting-optimizations/runs/" + runId + "/export?format=CSV")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.format").value("CSV"))
                .andReturn();
        String csvPayload = objectMapper.readTree(csvRes.getResponse().getContentAsString()).get("payload").asText();
        assertThat(csvPayload).contains("'=InjectTest").contains("SO-002");

        MvcResult optRes = mockMvc.perform(get("/api/v1/cutting-optimizations/runs/" + runId + "/export?format=OPTIMA")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.format").value("OPTIMA"))
                .andReturn();
        String optPayload = objectMapper.readTree(optRes.getResponse().getContentAsString()).get("payload").asText();
        assertThat(optPayload).contains("[OPTIMA_JOB]").contains("[SHEET]").contains("PART=").contains("[END]");

        // 4. RawMaterialStock @Version optimistic lock check -> HTTP 409
        MvcResult matRes = mockMvc.perform(post("/api/v1/raw-materials")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "MAT-OPT-%s",
                                  "name": "6mm Clear Stock",
                                  "material_type": "GLASS_SHEET",
                                  "unit_of_measure": "SHEET"
                                }
                                """.formatted(UUID.randomUUID().toString().substring(0, 5))))
                .andExpect(status().isCreated())
                .andReturn();
        String matId = objectMapper.readTree(matRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult stockRes = mockMvc.perform(post("/api/v1/raw-materials/" + matId + "/stock")
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"location\":\"MAIN\",\"batch_no\":\"B1\",\"quantity_on_hand\":25,\"quantity_reserved\":0}"))
                .andExpect(status().isCreated())
                .andReturn();
        String stockId = objectMapper.readTree(stockRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(patch("/api/v1/raw-materials/stock/" + stockId)
                        .header("X-Tenant-Id", TENANT_A.toString())
                        .with(authentication(tenantAOptimizerAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantity_on_hand\":30,\"expected_version\":999}"))
                .andExpect(status().isConflict());

        // 5. Cross-tenant isolation: Tenant B cannot view or export Tenant A's cutting run
        mockMvc.perform(get("/api/v1/cutting-optimizations/runs/" + runId)
                        .header("X-Tenant-Id", TENANT_B.toString())
                        .with(authentication(tenantBAuth)))
                .andExpect(status().isNotFound());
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
                new UpsertSubscriptionRequest(
                        "ENTERPRISE", "ACTIVE", 50,
                        Instant.now().plus(30, ChronoUnit.DAYS),
                        "MONTHLY", BigDecimal.ZERO, "AED", true, "Test subscription"
                )
        );
    }

    private Authentication authFor(UserEntity user, Set<String> permissions) {
        UserPrincipal principal = new UserPrincipal(user, permissions);
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }
}
