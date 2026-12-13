package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class RbacSecurityIntegrationTest {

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
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;

    @Test
    void enforcesAuthenticationAndRoleBasedAuthorization() throws Exception {
        mockMvc.perform(get("/api/v1/records"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/orders/" + UUID.randomUUID() + "/certificate.pdf"))
                .andExpect(status().isUnauthorized());

        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        UserEntity operator = new UserEntity();
        operator.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        operator.setUsername("op_" + UUID.randomUUID().toString().substring(0, 8));
        operator.setFullName("Floor Operator");
        operator.setPasswordHash(passwordEncoder.encode("Secret123!"));
        operator.setRole(UserRole.OPERATOR);
        operator.setActive(true);
        operator = userRepository.saveAndFlush(operator);

        String operatorToken = jwtService.createAccessToken(
                operator.getId(),
                operator.getUsername(),
                operator.getRole().name()
        );

        mockMvc.perform(get("/api/v1/records")
                        .header("Authorization", "Bearer " + operatorToken))
                .andExpect(status().isOk());

        // Operator has PRODUCTION_ORDER_VIEW permission, so should be allowed if order exists
        // Use random UUID -> 404 (not found) rather than 403
        mockMvc.perform(get("/api/v1/orders/" + UUID.randomUUID() + "/certificate.pdf")
                        .header("Authorization", "Bearer " + operatorToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/v1/integrations/webhooks")
                        .header("Authorization", "Bearer " + operatorToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/records")
                        .header("Authorization", "Bearer " + operatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "customer_id", UUID.randomUUID().toString(),
                                "product_id", UUID.randomUUID().toString(),
                                "glass_spec", "6mm Clear",
                                "width_mm", 1000,
                                "height_mm", 2000,
                                "quantity", 5,
                                "delivery_date", "2026-12-31"
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/qc/inspections")
                        .header("Authorization", "Bearer " + operatorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "job_card_id", UUID.randomUUID().toString(),
                                "checked_qty", 5,
                                "approved_qty", 5,
                                "hold_qty", 0
                        ))))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCanPublishRetrySafeIntegrationEvents() throws Exception {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        UserEntity admin = new UserEntity();
        admin.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        admin.setUsername("admin_" + UUID.randomUUID().toString().substring(0, 8));
        admin.setFullName("Integration Admin");
        admin.setPasswordHash(passwordEncoder.encode("Secret123!"));
        admin.setRole(UserRole.ADMIN);
        admin.setActive(true);
        admin = userRepository.saveAndFlush(admin);
        String adminToken = jwtService.createAccessToken(
                admin.getId(), admin.getUsername(), admin.getRole().name());

        String idempotencyKey = "order-event-" + UUID.randomUUID();
        String requestBody = """
                {"event_type":"production_order.completed",
                 "payload":{"order_id":"123","status":"COMPLETED"}}
                """;
        String first = mockMvc.perform(post("/api/v1/integrations/events")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString();
        com.fasterxml.jackson.databind.JsonNode response = objectMapper.readTree(first);
        String eventId = response.get("event_id").asText();

        String replay = mockMvc.perform(post("/api/v1/integrations/events")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertEquals(eventId, objectMapper.readTree(replay).get("event_id").asText());

        mockMvc.perform(post("/api/v1/integrations/events")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"event_type":"production_order.completed",
                                 "payload":{"order_id":"456","status":"COMPLETED"}}
                                """))
                .andExpect(status().isConflict());
    }
}