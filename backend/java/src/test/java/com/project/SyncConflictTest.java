package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.identity.domain.model.UserRole;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SyncConflictTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;

    private String managerToken;
    private CustomerEntity customer;
    private ProductEntity product;

    @BeforeEach
    void setup() throws Exception {
        helper.ensureUser("sync_mgr", "Sync Manager", "Pass123456!", UserRole.MANAGER);
        customer = helper.ensureCustomer("CUST-SYNC-1", "Sync Customer");
        product = helper.ensureDguProduct();
        helper.ensureStandardWorkCenters();

        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"sync_mgr\",\"password\":\"Pass123456!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        managerToken = objectMapper.readTree(res.getResponse().getContentAsString()).get("access_token").asText();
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
