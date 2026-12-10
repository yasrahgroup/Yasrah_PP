package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.tenancy.api.TenantContext;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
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

import javax.sql.DataSource;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureMockMvc
class SyncConflictTest {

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
    @Autowired @Qualifier("hikariDataSource") private DataSource rawDataSource;
    private JdbcTemplate rawJdbcTemplate;

    private String managerToken;
    private CustomerEntity customer;
    private ProductEntity product;
    private UUID tenantId = UUID.fromString("00000000-0000-0000-0000-000000000001");

    @BeforeEach
    void setup() throws Exception {
        // Ensure the restricted RLS role exists (V36 creates it NOLOGIN; keep idempotent).
        // Use the raw Flyway pool: the proxied DataSource drops to rls_test_user and cannot
        // execute role administration statements.
        rawJdbcTemplate = new JdbcTemplate(rawDataSource);
        rawJdbcTemplate.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN CREATE ROLE rls_test_user NOLOGIN; END IF; END $$;");
        rawJdbcTemplate.execute("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user");

        TenantContext.setTenantId(tenantId);

        helper.ensureUser("sync_mgr", "Sync Manager", "Pass123456!", UserRole.MANAGER);

        // Create customer within tenant context - ensure it gets tenant_id set
        TenantContext.setTenantId(tenantId);
        customer = helper.ensureCustomer("CUST-SYNC-1", "Sync Customer");
        // Verify customer has tenant_id
        assert customer.getTenantId() != null : "Customer must have tenant_id";
        assert customer.getTenantId().equals(tenantId) : "Customer tenant_id must match test tenant";

        product = helper.ensureDguProduct();
        helper.ensureStandardWorkCenters();

        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"sync_mgr\",\"password\":\"Pass123456!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        managerToken = objectMapper.readTree(res.getResponse().getContentAsString()).get("access_token").asText();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void idempotentPushCursorPullAndVersionConflictDetection() throws Exception {
        String opId = "op-create-" + System.nanoTime();
        String pushBody = """
                {
                  "device_id": "mobile-test-1",
                  "operations": [
                    {
                      "operation_id": "%s",
                      "operation_type": "CREATE",
                      "entity_type": "production_order",
                      "payload": {
                        "customer_id": "%s",
                        "product_id": "%s",
                        "glass_spec": "8mm Clear",
                        "width_mm": 1000,
                        "height_mm": 1500,
                        "quantity": 10,
                        "delivery_date": "2026-12-20"
                      }
                    }
                  ]
                }
                """.formatted(opId, customer.getId(), product.getId());

        MvcResult firstPush = mockMvc.perform(post("/api/v1/sync/push")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(pushBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results[0].status").value("accepted"))
                .andReturn();

        String orderId = objectMapper.readTree(firstPush.getResponse().getContentAsString())
                .get("results").get(0).get("entity_id").asText();

        // Duplicate push with same operation_id must be idempotent (already_processed)
        mockMvc.perform(post("/api/v1/sync/push")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(pushBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results[0].status").value("already_processed"))
                .andExpect(jsonPath("$.results[0].entity_id").value(orderId));

        // Web updates order from version 0/1 to next version
        MvcResult webUpdate = mockMvc.perform(put("/api/v1/records/" + orderId)
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantity\": 15}"))
                .andExpect(status().isOk())
                .andReturn();
        int currentVersion = objectMapper.readTree(webUpdate.getResponse().getContentAsString()).get("version").asInt();

        // Mobile submits stale expected_version -> conflict detected
        String staleOpId = "op-stale-" + System.nanoTime();
        String stalePush = """
                {
                  "device_id": "mobile-test-1",
                  "operations": [
                    {
                      "operation_id": "%s",
                      "operation_type": "UPDATE",
                      "entity_type": "production_order",
                      "entity_id": "%s",
                      "expected_version": %d,
                      "payload": { "quantity": 12 }
                    }
                  ]
                }
                """.formatted(staleOpId, orderId, currentVersion - 1);

        mockMvc.perform(post("/api/v1/sync/push")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(stalePush))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results[0].status").value("conflict"))
                .andExpect(jsonPath("$.results[0].conflict.current_version").value(currentVersion));

        // Resolve conflict via KEEP_SERVER
        mockMvc.perform(post("/api/v1/sync/resolve")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"operation_id\":\"" + staleOpId + "\",\"resolution\":\"KEEP_SERVER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("accepted"));

        // Pull changes with cursor=0 returns records
        mockMvc.perform(get("/api/v1/sync/pull?cursor=0&limit=50")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes").isArray())
                .andExpect(jsonPath("$.next_cursor").isNumber());

        mockMvc.perform(get("/api/v1/sync/status")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latest_cursor").isNumber());
    }
}