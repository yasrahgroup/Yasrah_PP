package com.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.RegisterFeatureRequest;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.reporting.application.service.NotificationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionValidationService.UpsertSubscriptionRequest;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NotificationAndRawMaterialTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;
    @Autowired private NotificationService notificationService;
    @Autowired private SubscriptionValidationService subscriptionValidationService;
    @Autowired private FeatureAccessService featureAccessService;

    private String managerToken;
    private UUID managerId;

    @BeforeEach
    void setUp() throws Exception {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);

        subscriptionValidationService.upsertSubscription(
                TenantContext.DEFAULT_TENANT_ID,
                new UpsertSubscriptionRequest(
                        "ENTERPRISE", "ACTIVE", 50,
                        Instant.now().plus(30, ChronoUnit.DAYS),
                        "MONTHLY", BigDecimal.ZERO, "AED", true, "Test subscription"
                )
        );
        featureAccessService.registerFeature(new RegisterFeatureRequest(
                "INVENTORY.STOCK_MANAGEMENT", "Stock Management", "Inventory & Raw Materials",
                "INVENTORY", null, "SUPPLY_CHAIN", false, true,
                List.of(), List.of("INVENTORY.READ", "INVENTORY.WRITE"), List.of("/inventory"),
                "ACTIVE", Map.of(), 51
        ));
        featureAccessService.setGlobalFeature("INVENTORY.STOCK_MANAGEMENT", true);

        var mgr = helper.ensureUser("rm_manager", "RM Manager", "Pass123456!", UserRole.MANAGER);
        managerId = mgr.getId();
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"rm_manager\",\"password\":\"Pass123456!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        managerToken = objectMapper.readTree(res.getResponse().getContentAsString()).get("access_token").asText();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void deviceRegistrationAndNotificationReadFlow() throws Exception {
        MvcResult devRes = mockMvc.perform(post("/api/v1/devices/register")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"device_id\":\"iphone-15-pro\",\"platform\":\"ios\",\"push_token\":\"ExponentPushToken[test123]\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.platform").value("ios"))
                .andReturn();

        String regId = objectMapper.readTree(devRes.getResponse().getContentAsString()).get("id").asText();

        var notif = notificationService.notifyUser(
                managerId, "Order Ready", "Order status updated", "ORDER", "production_order", "123", "/records/123");

        mockMvc.perform(get("/api/v1/notifications")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unread_count").value(1));

        mockMvc.perform(post("/api/v1/notifications/" + notif.id() + "/read")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.is_read").value(true));

        mockMvc.perform(delete("/api/v1/devices/" + regId)
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("deactivated"));
    }

    @Test
    void rawMaterialReceiptAndInsufficientIssueCheck() throws Exception {
        MvcResult matRes = mockMvc.perform(post("/api/v1/raw-materials")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"GLS-TEST-6MM\",\"name\":\"6mm Clear Float\",\"material_type\":\"GLASS_SHEET\",\"unit_of_measure\":\"SHEET\",\"min_stock_level\":10,\"reorder_level\":20}"))
                .andExpect(status().isCreated())
                .andReturn();
        String materialId = objectMapper.readTree(matRes.getResponse().getContentAsString()).get("id").asText();

        // Receipt 50 sheets
        mockMvc.perform(post("/api/v1/raw-materials/movements")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"material_id\":\"" + materialId + "\",\"movement_type\":\"RECEIPT\",\"quantity\":50,\"to_location\":\"MAIN\"}"))
                .andExpect(status().isCreated());

        // Issuing 60 sheets exceeds available stock -> 422
        mockMvc.perform(post("/api/v1/raw-materials/movements")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"material_id\":\"" + materialId + "\",\"movement_type\":\"ISSUE\",\"quantity\":60,\"from_location\":\"MAIN\"}"))
                .andExpect(status().isUnprocessableEntity());

        // Check availability
        mockMvc.perform(get("/api/v1/raw-materials/availability")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].total_available").value(50));
    }
}
