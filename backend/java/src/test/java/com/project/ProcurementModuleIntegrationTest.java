package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.procurement.domain.model.PurchaseOrderStatus;
import com.project.modules.procurement.infrastructure.repository.PurchaseOrderRepository;
import com.project.modules.procurement.infrastructure.repository.SupplierRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.infrastructure.TenantFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProcurementModuleIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TestDataHelper helper;
    @Autowired private SupplierRepository supplierRepository;
    @Autowired private PurchaseOrderRepository purchaseOrderRepository;
    @Autowired private FeatureAccessService featureAccessService;
    @Autowired private UserRepository userRepository;

    private UUID tenantA;
    private UUID tenantB;
    private String managerToken;
    private String managerBToken;
    private String operatorToken;
    private String auditorToken;

    @BeforeEach
    void setup() throws Exception {
        tenantA = TenantContext.DEFAULT_TENANT_ID;
        tenantB = UUID.fromString("22222222-2222-2222-2222-222222222222");

        helper.ensureUser("proc_manager", "Procurement Manager", "TestPass123456", UserRole.MANAGER);
        helper.ensureUser("proc_operator", "Shop Operator", "TestPass123456", UserRole.OPERATOR);
        helper.ensureUser("proc_auditor", "Finance Auditor", "TestPass123456", UserRole.AUDITOR);
        UserEntity managerB = helper.ensureUser("proc_manager_b", "Tenant B Manager", "TestPass123456", UserRole.MANAGER);
        if (!tenantB.equals(managerB.getTenantId())) {
            managerB.setTenantId(tenantB);
            userRepository.saveAndFlush(managerB);
        }

        managerToken = login("proc_manager");
        managerBToken = login("proc_manager_b");
        operatorToken = login("proc_operator");
        auditorToken = login("proc_auditor");
        featureAccessService.setGlobalFeature("PROCUREMENT", true);
    }

    private String login(String username) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"TestPass123456\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("access_token").asText();
    }

    @Test
    void fullProcurementWorkflowWithTenantIsolationAndPermissions() throws Exception {

        // 1. Unauthenticated & RBAC checks
        mockMvc.perform(get("/api/v1/procurement/summary"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/procurement/summary")
                        .header("Authorization", "Bearer " + operatorToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/procurement/suppliers")
                        .header("Authorization", "Bearer " + auditorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"SUP-AUD\",\"name\":\"Blocked\"}"))
                .andExpect(status().isForbidden());

        // 2. Bean validation failure (422)
        mockMvc.perform(post("/api/v1/procurement/suppliers")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"\",\"name\":\"\"}"))
                .andExpect(status().isUnprocessableEntity());

        // 3. Create supplier in Tenant A
        MvcResult supplierRes = mockMvc.perform(post("/api/v1/procurement/suppliers")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"SUP-GLS-01\",\"name\":\"Guardian Glass Supply\",\"contact_email\":\"orders@guardian.test\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("SUP-GLS-01"))
                .andReturn();

        UUID supplierId = UUID.fromString(
                objectMapper.readTree(supplierRes.getResponse().getContentAsString()).get("id").asText()
        );

        // 4. Cross-tenant header spoofing is blocked (403) and Tenant B user cannot see Tenant A's supplier or create a PO against it
        mockMvc.perform(get("/api/v1/procurement/suppliers")
                        .header("Authorization", "Bearer " + auditorToken)
                        .header(TenantFilter.TENANT_HEADER, tenantB.toString()))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/procurement/suppliers")
                        .header("Authorization", "Bearer " + managerBToken)
                        .header(TenantFilter.TENANT_HEADER, tenantB.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        String poPayload = """
                {
                  "supplier_id": "%s",
                  "branch_code": "PLANT-DXB",
                  "currency_code": "USD",
                  "items": [
                    {
                      "material_code": "FLOAT-6MM",
                      "description": "6mm Clear Float Glass Sheet",
                      "unit_of_measure": "SQM",
                      "ordered_qty": 120.000,
                      "unit_price": 18.50
                    }
                  ]
                }
                """.formatted(supplierId);

        mockMvc.perform(post("/api/v1/procurement/purchase-orders")
                        .header("Authorization", "Bearer " + managerBToken)
                        .header(TenantFilter.TENANT_HEADER, tenantB.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(poPayload))
                .andExpect(status().isNotFound());

        // 5. Create, submit, approve, and receive PO in Tenant A
        MvcResult poRes = mockMvc.perform(post("/api/v1/procurement/purchase-orders")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(poPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.total_amount").value(2220.0))
                .andReturn();

        JsonNode poJson = objectMapper.readTree(poRes.getResponse().getContentAsString());
        UUID poId = UUID.fromString(poJson.get("id").asText());

        mockMvc.perform(post("/api/v1/procurement/purchase-orders/" + poId + "/submit")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUBMITTED"));

        mockMvc.perform(post("/api/v1/procurement/purchase-orders/" + poId + "/approve")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        mockMvc.perform(post("/api/v1/procurement/purchase-orders/" + poId + "/receive")
                        .header("Authorization", "Bearer " + managerToken)
                        .header(TenantFilter.TENANT_HEADER, tenantA.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECEIVED"));

        assertThat(supplierRepository.countByTenantIdAndActiveTrueAndDeletedAtIsNull(tenantA)).isEqualTo(1L);
        assertThat(purchaseOrderRepository.findByIdAndTenantId(poId, tenantA))
                .isPresent()
                .get()
                .satisfies(po -> assertThat(po.getStatus()).isEqualTo(PurchaseOrderStatus.RECEIVED));

        // 6. Feature toggle enforcement
        featureAccessService.setGlobalFeature("PROCUREMENT", false);
        try {
            mockMvc.perform(get("/api/v1/procurement/summary")
                            .header("Authorization", "Bearer " + managerToken)
                            .header(TenantFilter.TENANT_HEADER, tenantA.toString()))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FEATURE_DISABLED"));
        } finally {
            featureAccessService.setGlobalFeature("PROCUREMENT", true);
        }
    }
}
