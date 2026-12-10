package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.glassengineering.domain.model.EngineeringDesignRevisionEntity;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import java.util.UUID;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.tenancy.api.TenantContext;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureMockMvc
class OrderWorkflowIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.autoconfigure.exclude", () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;
    @Autowired private JdbcTemplate jdbcTemplate;

    private String managerToken;
    private String operatorToken;
    private String qcToken;
    private String packingToken;
    private CustomerEntity customer;
    private ProjectEntity project;
    private ProductEntity product;
    private UUID tenantId = UUID.fromString("00000000-0000-0000-0000-000000000001");

    @BeforeEach
    void setup() throws Exception {
        // Configure tenant context via Testcontainers + Flyway
        TenantContext.setTenantId(tenantId);

        helper.ensureUser("wf_manager", "Manager", "Pass123456!", UserRole.MANAGER);
        helper.ensureUser("wf_operator", "Operator", "Pass123456!", UserRole.OPERATOR);
        helper.ensureUser("wf_qc", "QC Inspector", "Pass123456!", UserRole.QC);
        helper.ensureUser("wf_packing", "Packing Op", "Pass123456!", UserRole.PACKING);

        // Create tenant-scoped entities
        customer = helper.ensureCustomer("CUST-WF-1", "Al Noor Contracting LLC");
        project = helper.ensureProject(customer, "PRJ-WF-1", "Dubai Commercial Tower");
        product = helper.ensureDguProduct();
        helper.ensureStandardWorkCenters();

        // Create approved design revision for production orders
        UUID designId = UUID.randomUUID();
        EngineeringDesignRevisionEntity approvedRevision = helper.ensureApprovedDesignRevision(designId);

        managerToken = login("wf_manager");
        operatorToken = login("wf_operator");
        qcToken = login("wf_qc");
        packingToken = login("wf_packing");
    }

    private String login(String username) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"Pass123456!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("access_token").asText();
    }

    @Test
    void fullGlassManufacturingLifecycleAndGates() throws Exception {
        // 1. Operator cannot create orders (RBAC enforcement -> 403)
        mockMvc.perform(post("/api/v1/orders")
                        .header("Authorization", "Bearer " + operatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customer_id\":\"" + customer.getId() + "\",\"product_id\":\"" + product.getId()
                                + "\",\"glass_spec\":\"6mm Clear\",\"width_mm\":1200,\"height_mm\":1800,\"quantity\":40,\"delivery_date\":\"2026-12-30\"}"))
                .andExpect(status().isForbidden());

        // 2. Manager creates valid order with approved design revision -> area = 86.400 m2
        // First create an approved design revision
        TenantContext.setTenantId(tenantId);
        EngineeringDesignRevisionEntity approvedRevision = helper.ensureApprovedDesignRevision(null);
        UUID revisionId = approvedRevision.getId();

        MvcResult orderRes = mockMvc.perform(post("/api/v1/orders")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customer_id\":\"" + customer.getId() + "\",\"project_id\":\"" + project.getId()
                                + "\",\"product_id\":\"" + product.getId()
                                + "\",\"glass_spec\":\"6mm Clear + 12mm Argon + 6mm Low-E\",\"width_mm\":1200,\"height_mm\":1800,\"quantity\":40,\"delivery_date\":\"2026-12-30\",\"design_revision_id\":\"" + revisionId + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.area_m2").value(86.4))
                .andReturn();
        String orderId = objectMapper.readTree(orderRes.getResponse().getContentAsString()).get("id").asText();

        // 3. Generate Job Card -> 80 lites for first 3 stages, 40 units for last 3
        MvcResult jcRes = mockMvc.perform(post("/api/v1/orders/" + orderId + "/job-card")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode jcNode = objectMapper.readTree(jcRes.getResponse().getContentAsString());
        String jobCardId = jcNode.get("id").asText();
        String qrToken = jcNode.get("qr_token").asText();

        // 4. Out-of-sequence scan (GRINDING before CUTTING) rejected with 422 and logged
        mockMvc.perform(post("/api/v1/scans")
                        .header("Authorization", "Bearer " + operatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"qr_token\":\"" + qrToken + "\",\"station_code\":\"WC-EDG-01\",\"action\":\"START\"}"))
                .andExpect(status().isUnprocessableEntity());

        // 5. Execute Cutting, Grinding, Tempering (80 lites), Assembly (40 units)
        scan(qrToken, "WC-CUT-01", "START", null);
        // Duplicate START must fail
        mockMvc.perform(post("/api/v1/scans")
                        .header("Authorization", "Bearer " + operatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"qr_token\":\"" + qrToken + "\",\"station_code\":\"WC-CUT-01\",\"action\":\"START\"}"))
                .andExpect(status().isUnprocessableEntity());
        scan(qrToken, "WC-CUT-01", "CLOSE", 80);

        scan(qrToken, "WC-EDG-01", "START", null);
        scan(qrToken, "WC-EDG-01", "CLOSE", 80);

        scan(qrToken, "WC-TMP-01", "START", null);
        scan(qrToken, "WC-TMP-01", "CLOSE", 80);

        scan(qrToken, "WC-IGU-01", "START", null);
        scan(qrToken, "WC-IGU-01", "CLOSE", 40);

        // 6. QC inspection: mismatched totals fail
        mockMvc.perform(post("/api/v1/qc/inspections")
                        .header("Authorization", "Bearer " + qcToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"checked_qty\":24,\"approved_qty\":20,\"hold_qty\":2,\"holds\":[]}"))
                .andExpect(status().isUnprocessableEntity());

        // Valid partial QC: 24 checked, 22 approved, 2 held
        mockMvc.perform(post("/api/v1/qc/inspections")
                        .header("Authorization", "Bearer " + qcToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"checked_qty\":24,\"approved_qty\":22,\"hold_qty\":2,"
                                + "\"holds\":[{\"reference_no\":\"RW-JUNIT-01\",\"quantity\":2,\"reason\":\"Sealant void\"}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.packable_balance").value(22));

        // Packing > 22 rejected
        mockMvc.perform(post("/api/v1/packing/batches")
                        .header("Authorization", "Bearer " + packingToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"station_code\":\"WC-PACK-01\",\"rack_no\":\"D-14\",\"packed_qty\":25}"))
                .andExpect(status().isUnprocessableEntity());

        // Pack 20 units -> balance = 2
        mockMvc.perform(post("/api/v1/packing/batches")
                        .header("Authorization", "Bearer " + packingToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"station_code\":\"WC-PACK-01\",\"rack_no\":\"D-14\",\"packed_qty\":20}"))
                .andExpect(status().isCreated());

        // Premature job card close rejected
        mockMvc.perform(post("/api/v1/job-cards/" + jobCardId + "/close")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isUnprocessableEntity());

        // Resolve rework as RELEASED
        MvcResult rwListRes = mockMvc.perform(get("/api/v1/qc/" + jobCardId + "/rework")
                        .header("Authorization", "Bearer " + qcToken))
                .andExpect(status().isOk())
                .andReturn();
        String reworkId = objectMapper.readTree(rwListRes.getResponse().getContentAsString()).get(0).get("id").asText();

        mockMvc.perform(post("/api/v1/qc/rework/" + reworkId + "/resolve")
                        .header("Authorization", "Bearer " + qcToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"corrective_action\":\"Seal repaired\",\"decision\":\"RELEASED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.disposition").value("RELEASED"));

        // Inspect remaining 16 units
        mockMvc.perform(post("/api/v1/qc/inspections")
                        .header("Authorization", "Bearer " + qcToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"checked_qty\":16,\"approved_qty\":16,\"hold_qty\":0,\"holds\":[]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.packable_balance").value(20));

        // Close QC step via scan
        scanWithToken(qcToken, qrToken, "WC-QC-01", "START", null);
        scanWithToken(qcToken, qrToken, "WC-QC-01", "CLOSE", 40);

        // Start & pack remaining 20 units (auto-completes PACKING step)
        scanWithToken(packingToken, qrToken, "WC-PACK-01", "START", null);
        mockMvc.perform(post("/api/v1/packing/batches")
                        .header("Authorization", "Bearer " + packingToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"job_card_id\":\"" + jobCardId + "\",\"station_code\":\"WC-PACK-01\",\"rack_no\":\"D-15\",\"packed_qty\":20}"))
                .andExpect(status().isCreated());

        // Final close succeeds
        mockMvc.perform(post("/api/v1/job-cards/" + jobCardId + "/close")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Audit trail contains both accepted & rejected scans
        MvcResult auditRes = mockMvc.perform(get("/api/v1/job-cards/" + jobCardId + "/audit-events")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode events = objectMapper.readTree(auditRes.getResponse().getContentAsString());
        assertThat(events.size()).isGreaterThanOrEqualTo(11);
    }

    private void scan(String qrToken, String station, String action, Integer qty) throws Exception {
        scanWithToken(operatorToken, qrToken, station, action, qty);
    }

    private void scanWithToken(String jwt, String qrToken, String station, String action, Integer qty) throws Exception {
        String body = qty == null
                ? "{\"qr_token\":\"" + qrToken + "\",\"station_code\":\"" + station + "\",\"action\":\"" + action + "\"}"
                : "{\"qr_token\":\"" + qrToken + "\",\"station_code\":\"" + station + "\",\"action\":\"" + action + "\",\"completed_qty\":" + qty + "}";
        mockMvc.perform(post("/api/v1/scans")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accepted").value(true));
    }
}
