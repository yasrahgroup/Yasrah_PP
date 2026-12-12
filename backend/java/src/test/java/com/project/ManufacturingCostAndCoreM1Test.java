package com.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.application.service.EstimationService.EstimationCreateRequest;
import com.project.modules.estimation.application.service.EstimationService.EstimationDetail;
import com.project.modules.estimation.application.service.EstimationService.EstimationItemInput;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.FeatureUpdateEntry;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.UpdateCompanyFeaturesRequest;
import com.project.modules.featuremanagement.application.service.FeatureAccessService;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.inventory.domain.model.MaterialType;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.domain.model.RawMaterialEntity;
import com.project.modules.inventory.domain.model.RawMaterialMovementEntity;
import com.project.modules.inventory.domain.model.UnitOfMeasure;
import com.project.modules.inventory.infrastructure.repository.RawMaterialMovementRepository;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.OperationRunEntity;
import com.project.modules.production.domain.model.OperationRunStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.OperationRunRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import com.project.modules.qualitymanagement.domain.model.ReworkItemEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.ReworkItemRepository;
import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxPublishRequest;
import com.project.modules.reporting.application.service.OutboxDispatcherScheduler;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;
import com.project.modules.sales.infrastructure.repository.SalesOrderRepository;
import com.project.modules.security.application.service.JwtService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService;
import com.project.modules.subscriptionmanagement.application.service.SubscriptionLifecycleService.CreateSubscriptionRequest;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ManufacturingCostAndCoreM1Test {

    private static final String TEST_DOC_DIR = System.getProperty("java.io.tmpdir")
            + "/yasrah-m1-docs-" + UUID.randomUUID();

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("app.document-storage-path", () -> TEST_DOC_DIR);
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private FeatureAccessService featureAccessService;
    @Autowired private SubscriptionLifecycleService lifecycleService;
    @Autowired private CustomerRepository customerRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private WorkCenterRepository workCenterRepository;
    @Autowired private EstimationService estimationService;
    @Autowired private ProductionOrderRepository productionOrderRepository;
    @Autowired private JobCardRepository jobCardRepository;
    @Autowired private RoutingStepRepository routingStepRepository;
    @Autowired private OperationRunRepository operationRunRepository;
    @Autowired private RawMaterialRepository rawMaterialRepository;
    @Autowired private RawMaterialMovementRepository movementRepository;
    @Autowired private QcInspectionRepository qcInspectionRepository;
    @Autowired private ReworkItemRepository reworkItemRepository;
    @Autowired private SalesOrderRepository salesOrderRepository;
    @Autowired private IntegrationOutboxService outboxService;
    @Autowired private IntegrationOutboxEventRepository outboxRepository;
    @Autowired private OutboxDispatcherScheduler outboxScheduler;

    @AfterEach
    void clearContext() {
        TenantContext.clear();
        outboxService.setCustomDispatchHandler(null);
    }

    @Test
    void manufacturingCostVarianceAndFeatureGateAndRbac() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        TenantEntity tenant = createTenant("cost-" + suffix, "Cost Glass " + suffix);
        UserEntity financeMgr = createUser(tenant.getId(), "finmgr_" + suffix, UserRole.FINANCE_MANAGER);
        UserEntity operator = createUser(tenant.getId(), "op_" + suffix, UserRole.OPERATOR);
        UserEntity platAdmin = createUser(null, "plat_" + suffix, UserRole.PLATFORM_SUPER_ADMIN);

        // Provision a STARTER subscription so entitlements resolve
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        String finToken = token(financeMgr);
        String opToken = token(operator);

        TenantContext.setTenantId(tenant.getId());
        CustomerEntity customer = new CustomerEntity();
        customer.setTenantId(tenant.getId());
        customer.setName("Cost Customer " + suffix);
        customer.setCode("CC-" + suffix);
        customer = customerRepository.saveAndFlush(customer);

        ProductEntity product = new ProductEntity();
        product.setTenantId(tenant.getId());
        product.setCode("PRD-" + suffix);
        product.setName("10mm Tempered");
        product.setProductType("TEMPERED_GLASS");
        product.setLitesPerUnit(1);
        product = productRepository.saveAndFlush(product);

        EstimationDetail est = estimationService.createEstimation(new EstimationCreateRequest(
                customer.getId(), null, null, "AED",
                new BigDecimal("3210"), new BigDecimal("2250"),
                new BigDecimal("8.00"), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("20.00"), BigDecimal.ZERO, "VAT_5", null, "M1 Cost test",
                List.of(new EstimationItemInput(
                        "10mm Clear Tempered", "CLEAR", new BigDecimal("10"),
                        new BigDecimal("1000"), new BigDecimal("2000"), 5,
                        new BigDecimal("100.00"), new BigDecimal("40.00"),
                        BigDecimal.ZERO, BigDecimal.ZERO,
                        new BigDecimal("20.00"), new BigDecimal("150.00")
                ))
        ));

        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setTenantId(tenant.getId());
        order.setOrderNo("PO-COST-" + suffix);
        order.setCustomerId(customer.getId());
        order.setProductId(product.getId());
        order.setGlassSpec("10mm Clear Tempered");
        order.setWidthMm(new BigDecimal("1000"));
        order.setHeightMm(new BigDecimal("2000"));
        order.setQuantity(5);
        order.setAreaM2(new BigDecimal("10.000"));
        order.setDeliveryDate(LocalDate.now().plusDays(7));
        order.setStatus(OrderStatus.IN_PRODUCTION);
        order = productionOrderRepository.saveAndFlush(order);

        // Actual material issue: 12 m2 @ 110.00 = 1320.00
        RawMaterialEntity mat = new RawMaterialEntity();
        mat.setTenantId(tenant.getId());
        mat.setCode("RM-" + suffix);
        mat.setName("10mm Clear Sheet");
        mat.setMaterialType(MaterialType.GLASS_SHEET);
        mat.setUnitOfMeasure(UnitOfMeasure.SHEET);
        mat.setUnitCost(new BigDecimal("110.00"));
        mat = rawMaterialRepository.saveAndFlush(mat);

        RawMaterialMovementEntity mov = new RawMaterialMovementEntity();
        mov.setMaterialId(mat.getId());
        mov.setMovementType(MovementType.ISSUE);
        mov.setQuantity(new BigDecimal("12.000"));
        mov.setUnitCost(new BigDecimal("110.0000"));
        mov.setReferenceType("PRODUCTION_ORDER");
        mov.setReferenceId(order.getId());
        movementRepository.saveAndFlush(mov);

        // Work centers, job card, routing steps, operation runs (2h furnace @ 120 = 240, 4h cutting @ 45 = 180, 1 breakage * 65 = 65)
        JobCardEntity jc = new JobCardEntity();
        jc.setJobCardNo("JC-COST-" + suffix);
        jc.setProductionOrderId(order.getId());
        jc.setStatus(JobCardStatus.OPEN);
        jc = jobCardRepository.saveAndFlush(jc);

        WorkCenterEntity wcCut = createWorkCenter(tenant.getId(), "WC-C-" + suffix, StageEnum.CUTTING);
        WorkCenterEntity wcTmp = createWorkCenter(tenant.getId(), "WC-T-" + suffix, StageEnum.TEMPERING);

        RoutingStepEntity cutStep = createStep(jc.getId(), wcCut.getId(), StageEnum.CUTTING, 1);
        RoutingStepEntity tmpStep = createStep(jc.getId(), wcTmp.getId(), StageEnum.TEMPERING, 2);

        Instant base = Instant.now().minus(6, ChronoUnit.HOURS);
        OperationRunEntity cutRun = new OperationRunEntity();
        cutRun.setRoutingStepId(cutStep.getId());
        cutRun.setOperatorId(operator.getId());
        cutRun.setStartAt(base);
        cutRun.setEndAt(base.plus(4, ChronoUnit.HOURS));
        cutRun.setCompletedQty(5);
        cutRun.setBreakageQty(1);
        cutRun.setStatus(OperationRunStatus.COMPLETED);
        operationRunRepository.saveAndFlush(cutRun);

        OperationRunEntity tmpRun = new OperationRunEntity();
        tmpRun.setRoutingStepId(tmpStep.getId());
        tmpRun.setOperatorId(operator.getId());
        tmpRun.setStartAt(base.plus(4, ChronoUnit.HOURS));
        tmpRun.setEndAt(base.plus(6, ChronoUnit.HOURS));
        tmpRun.setCompletedQty(4);
        tmpRun.setStatus(OperationRunStatus.COMPLETED);
        operationRunRepository.saveAndFlush(tmpRun);

        // Rework item (2 units * 35.00 = 70.00)
        QcInspectionEntity insp = new QcInspectionEntity();
        insp.setRoutingStepId(tmpStep.getId());
        insp.setInspectorId(financeMgr.getId());
        insp.setCheckedQty(5);
        insp.setApprovedQty(3);
        insp.setHoldQty(2);
        insp = qcInspectionRepository.saveAndFlush(insp);

        ReworkItemEntity rw = new ReworkItemEntity();
        rw.setQcInspectionId(insp.getId());
        rw.setReferenceNo("RW-COST-" + suffix);
        rw.setQuantity(2);
        rw.setReason("Edge chip");
        reworkItemRepository.saveAndFlush(rw);

        // 1. Fail-closed feature gate check: COST_INTELLIGENCE disabled initially -> 403
        mockMvc.perform(post("/api/v1/finance/manufacturing-costs/orders/" + order.getId() + "/recalculate")
                        .header("Authorization", "Bearer " + finToken)
                        .header("X-Correlation-Id", "corr-cost-1"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FEATURE_DISABLED"));

        // Upgrade to ENTERPRISE plan (which includes COST_INTELLIGENCE)
        lifecycleService.changePlan(tenant.getId(), "ENTERPRISE", platAdmin.getId(), platAdmin.getUsername(), "Upgrade for COST_INTELLIGENCE test");

        // Enable FINANCE + COST_INTELLIGENCE for tenant
        featureAccessService.updateCompanyFeatures(
                tenant.getId(),
                new UpdateCompanyFeaturesRequest(
                        List.of(
                                new FeatureUpdateEntry("FINANCE", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("COST_INTELLIGENCE", true, "ACTIVE", null, null, null)
                        ),
                        Map.of(),
                        "Enable cost intelligence for test"
                ),
                platAdmin.getId(),
                platAdmin.getUsername()
        );

        // 2. Operator lacks COST_INTELLIGENCE.VIEW permission -> 403 FORBIDDEN with error envelope correlation_id & tenant_id
        mockMvc.perform(get("/api/v1/finance/manufacturing-costs/orders/" + order.getId())
                        .header("Authorization", "Bearer " + opToken)
                        .header("X-Correlation-Id", "corr-rbac-403"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.correlation_id").value("corr-rbac-403"))
                .andExpect(jsonPath("$.tenant_id").value(tenant.getId().toString()));

        // 3. Finance Manager recalculates costs against linked estimation -> verifies planned vs actual variance
        String recalcBody = mockMvc.perform(post("/api/v1/finance/manufacturing-costs/orders/" + order.getId() + "/recalculate")
                        .header("Authorization", "Bearer " + finToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "estimation_id", est.estimation().getId().toString(),
                                "notes", "Recalculated after tempering"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.actual_material_cost").value(1320.0))
                .andExpect(jsonPath("$.actual_furnace_cost").value(240.0))
                .andExpect(jsonPath("$.actual_labor_cost").value(180.0))
                .andExpect(jsonPath("$.actual_rework_scrap_cost").value(135.0)) // 70 rework + 65 scrap
                .andExpect(jsonPath("$.actual_total").value(1875.0))
                .andReturn().getResponse().getContentAsString();

        JsonNode recalcJson = objectMapper.readTree(recalcBody);
        assertThat(recalcJson.get("planned_material_cost").decimalValue()).isEqualByComparingTo("1080.00");
        assertThat(recalcJson.get("planned_furnace_cost").decimalValue()).isEqualByComparingTo("400.00");
        assertThat(recalcJson.get("planned_labor_cost").decimalValue()).isEqualByComparingTo("170.00");
        assertThat(recalcJson.get("planned_total").decimalValue()).isEqualByComparingTo("1650.00");
        assertThat(recalcJson.get("variance_amount").decimalValue()).isEqualByComparingTo("225.00");
        assertThat(recalcJson.get("lines").size()).isGreaterThanOrEqualTo(5);

        // 4. GET ledger & GET variance summary
        mockMvc.perform(get("/api/v1/finance/manufacturing-costs/orders/" + order.getId())
                        .header("Authorization", "Bearer " + finToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.production_order_id").value(order.getId().toString()));

        mockMvc.perform(get("/api/v1/finance/manufacturing-costs/variance")
                        .header("Authorization", "Bearer " + finToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order_count").value(1))
                .andExpect(jsonPath("$.total_actual_cost").value(1875.0));
    }

    @Test
    void opportunityConversionToSalesOrderAndImpactRecalculation() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        TenantEntity tenant = createTenant("crm-" + suffix, "CRM Glass " + suffix);
        UserEntity salesMgr = createUser(tenant.getId(), "salesmgr_" + suffix, UserRole.SALES_MANAGER);
        UserEntity platAdmin = createUser(null, "plat_" + suffix, UserRole.PLATFORM_SUPER_ADMIN);
        String token = token(salesMgr);
        String adminToken = token(platAdmin);

        // Provision a STARTER subscription so entitlements resolve
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        // Enable CRM features
        featureAccessService.updateCompanyFeatures(
                tenant.getId(),
                new UpdateCompanyFeaturesRequest(
                        List.of(
                                new FeatureUpdateEntry("CRM", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("CRM.CUSTOMER_MANAGEMENT", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("CRM.LEAD_MANAGEMENT", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("SALES", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("SALES.ENQUIRY_MANAGEMENT", true, "ACTIVE", null, null, null),
                                new FeatureUpdateEntry("SALES.QUOTATION", true, "ACTIVE", null, null, null)
                        ),
                        Map.of(),
                        "Enable CRM for test"
                ),
                platAdmin.getId(),
                platAdmin.getUsername()
        );

        TenantContext.setTenantId(tenant.getId());
        CustomerEntity customer = new CustomerEntity();
        customer.setTenantId(tenant.getId());
        customer.setName("Skyline Facades " + suffix);
        customer.setCode("SKY-" + suffix);
        customer = customerRepository.saveAndFlush(customer);

        // Create opportunity
        String oppRes = mockMvc.perform(post("/api/v1/crm/opportunities")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "customer_id", customer.getId().toString(),
                                "name", "Tower A Curtain Wall",
                                "stage", "NEGOTIATION",
                                "probability", 80,
                                "expected_value", 50000.00,
                                "expected_close_date", LocalDate.now().plusDays(14).toString()
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String oppId = objectMapper.readTree(oppRes).get("id").asText();

        // Convert to SalesOrder
        String convRes = mockMvc.perform(post("/api/v1/crm/opportunities/" + oppId + "/convert-to-sales-order")
                        .header("Authorization", "Bearer " + token)
                        .header("X-Correlation-Id", "corr-opp-conv")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currency_code", "AED",
                                "tax_percent", 5.00
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.opportunity.stage").value("WON"))
                .andExpect(jsonPath("$.sales_order.subtotal").value(50000.0))
                .andExpect(jsonPath("$.sales_order.total_amount").value(52500.0))
                .andReturn().getResponse().getContentAsString();

        JsonNode convJson = objectMapper.readTree(convRes);
        UUID salesOrderId = UUID.fromString(convJson.get("sales_order").get("id").asText());
        assertThat(convJson.get("opportunity").get("converted_sales_order_id").asText()).isEqualTo(salesOrderId.toString());
        assertThat(salesOrderRepository.findByIdAndTenantId(salesOrderId, tenant.getId())).isPresent();

        // Verify outbox event crm.opportunity.converted was published
        TenantContext.setTenantId(tenant.getId());
        List<IntegrationOutboxEventEntity> outboxEvents = outboxRepository.findByTenantIdOrderByCreatedAtDesc(tenant.getId());
        assertThat(outboxEvents).anyMatch(e -> "crm.opportunity.converted".equals(e.getEventType())
                && e.getAggregateId().toString().equals(oppId));

        // Duplicate conversion rejected with 409 Conflict
        mockMvc.perform(post("/api/v1/crm/opportunities/" + oppId + "/convert-to-sales-order")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isConflict());

        // Recalculate SalesOrder impact
        mockMvc.perform(post("/api/v1/sales/sales-orders/" + salesOrderId + "/recalculate-impact")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "new_subtotal", 60000.00,
                                "discount_amount", 2000.00,
                                "tax_percent", 5.00,
                                "estimated_cost", 40000.00,
                                "reason", "Scope expansion for podium glass"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.previous_total").value(52500.0))
                .andExpect(jsonPath("$.new_total").value(60900.0))
                .andExpect(jsonPath("$.delta_amount").value(8400.0))
                .andExpect(jsonPath("$.estimated_margin_amount").value(18000.0))
                .andExpect(jsonPath("$.amendment_count").value(1));
    }

    @Test
    void multiStepApprovalWorkflowEnforcesMakerCheckerAndStepOrder() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        TenantEntity tenant = createTenant("app-" + suffix, "Approval Glass " + suffix);
        UserEntity admin = createUser(tenant.getId(), "ca_" + suffix, UserRole.COMPANY_ADMIN);
        UserEntity estimator = createUser(tenant.getId(), "est_" + suffix, UserRole.ESTIMATOR);
        UserEntity prodMgr = createUser(tenant.getId(), "pm_" + suffix, UserRole.PRODUCTION_MANAGER);
        UserEntity finMgr = createUser(tenant.getId(), "fm_" + suffix, UserRole.FINANCE_MANAGER);

        // Provision a STARTER subscription so entitlements resolve
        lifecycleService.createSubscription(tenant.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        String adminToken = token(admin);
        String estToken = token(estimator);
        String pmToken = token(prodMgr);
        String fmToken = token(finMgr);

        // Create 2-step workflow: Step 1 PRODUCTION_MANAGER, Step 2 FINANCE_MANAGER
        String wfCode = "EST_APP_" + suffix.toUpperCase();
        mockMvc.perform(post("/api/v1/approvals/workflows")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "workflow_code", wfCode,
                                "name", "High-Value Estimation Approval",
                                "module_key", "ESTIMATION",
                                "entity_type", "ESTIMATION",
                                "steps", List.of(
                                        Map.of("step_order", 1, "step_name", "Technical Review", "required_role", "PRODUCTION_MANAGER", "required_permission", "APPROVAL.DECIDE", "allow_self_approval", false),
                                        Map.of("step_order", 2, "step_name", "Finance Sign-Off", "required_role", "FINANCE_MANAGER", "required_permission", "APPROVAL.DECIDE", "allow_self_approval", false)
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.workflow_code").value(wfCode));

        UUID entityId = UUID.randomUUID();
        String reqRes = mockMvc.perform(post("/api/v1/approvals/requests")
                        .header("Authorization", "Bearer " + estToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "workflow_code", wfCode,
                                "entity_type", "ESTIMATION",
                                "entity_id", entityId.toString(),
                                "amount", 75000.00,
                                "payload_summary", "Tower facade estimation"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.current_step_order").value(1))
                .andReturn().getResponse().getContentAsString();
        String requestId = objectMapper.readTree(reqRes).get("id").asText();

        // Finance manager cannot approve step 1 (requires PRODUCTION_MANAGER) -> 403
        mockMvc.perform(post("/api/v1/approvals/requests/" + requestId + "/decide")
                        .header("Authorization", "Bearer " + fmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("decision", "APPROVED", "comment", "Out of turn"))))
                .andExpect(status().isForbidden());

        // Self-approval by requester (submitted by estimator; test a workflow submitted by prodMgr to verify 409)
        String reqRes2 = mockMvc.perform(post("/api/v1/approvals/requests")
                        .header("Authorization", "Bearer " + pmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "workflow_code", wfCode,
                                "entity_type", "ESTIMATION",
                                "entity_id", UUID.randomUUID().toString(),
                                "amount", 10000.00
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String req2Id = objectMapper.readTree(reqRes2).get("id").asText();

        mockMvc.perform(post("/api/v1/approvals/requests/" + req2Id + "/decide")
                        .header("Authorization", "Bearer " + pmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("decision", "APPROVED", "comment", "Self"))))
                .andExpect(status().isConflict());

        // Step 1 approved by PRODUCTION_MANAGER -> advances to step 2, still PENDING
        mockMvc.perform(post("/api/v1/approvals/requests/" + requestId + "/decide")
                        .header("Authorization", "Bearer " + pmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("decision", "APPROVED", "comment", "Tech OK"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.current_step_order").value(2));

        // Step 2 approved by FINANCE_MANAGER -> status becomes APPROVED
        mockMvc.perform(post("/api/v1/approvals/requests/" + requestId + "/decide")
                        .header("Authorization", "Bearer " + fmToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("decision", "APPROVED", "comment", "Margin OK"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.decided_at").isNotEmpty());
    }

    @Test
    void documentStorageBlocksTraversalAndEnforcesTenantIsolation() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        TenantEntity tenantA = createTenant("doc-a-" + suffix, "Doc Alpha " + suffix);
        TenantEntity tenantB = createTenant("doc-b-" + suffix, "Doc Beta " + suffix);
        UserEntity userA = createUser(tenantA.getId(), "doca_" + suffix, UserRole.COMPANY_ADMIN);
        UserEntity userB = createUser(tenantB.getId(), "docb_" + suffix, UserRole.COMPANY_ADMIN);

        // Provision STARTER subscriptions for both tenants
        lifecycleService.createSubscription(tenantA.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");
        lifecycleService.createSubscription(tenantB.getId(),
                new CreateSubscriptionRequest("STARTER", "ACTIVE", false, false, null, "test"),
                null, "tester");

        String tokenA = token(userA);
        String tokenB = token(userB);
        UUID entityId = UUID.randomUUID();

        // 1. Upload valid document
        MockMultipartFile file = new MockMultipartFile(
                "file", "spec-sheet.txt", "text/plain", "10mm Low-E DGU spec".getBytes(StandardCharsets.UTF_8));
        MvcResult uploadRes = mockMvc.perform(multipart("/api/v1/documents")
                        .file(file)
                        .param("entityType", "GLASS_SPEC")
                        .param("entityId", entityId.toString())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.file_name").value("spec-sheet.txt"))
                .andExpect(jsonPath("$.checksum_sha256").isNotEmpty())
                .andReturn();
        String docId = objectMapper.readTree(uploadRes.getResponse().getContentAsString()).get("id").asText();

        // 2. Download content matches
        byte[] downloaded = mockMvc.perform(get("/api/v1/documents/" + docId + "/download")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(downloaded, StandardCharsets.UTF_8)).isEqualTo("10mm Low-E DGU spec");

        // 3. Path traversal rejected
        MockMultipartFile evilFile = new MockMultipartFile(
                "file", "../../etc/passwd", "text/plain", "evil".getBytes(StandardCharsets.UTF_8));
        mockMvc.perform(multipart("/api/v1/documents")
                        .file(evilFile)
                        .param("entityType", "GLASS_SPEC")
                        .param("entityId", entityId.toString())
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isBadRequest());

        // 4. Tenant B cannot read or download Tenant A's document -> 404
        mockMvc.perform(get("/api/v1/documents/" + docId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/documents/" + docId + "/download")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isNotFound());
    }

    @Test
    void outboxDispatcherRetriesWithBackoffAndDeadLettersAfterMaxAttempts() {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        TenantEntity tenant = createTenant("outbox-" + suffix, "Outbox Glass " + suffix);
        TenantContext.setTenantId(tenant.getId());

        UUID failEventId = UUID.randomUUID();
        UUID okEventId = UUID.randomUUID();

        outboxService.publish(new OutboxPublishRequest(
                failEventId, "test.failing.event", "ORDER", UUID.randomUUID(), "corr-fail", "{\"ok\":false}"
        ));
        outboxService.publish(new OutboxPublishRequest(
                okEventId, "test.ok.event", "ORDER", UUID.randomUUID(), "corr-ok", "{\"ok\":true}"
        ));

        outboxService.setCustomDispatchHandler(event -> {
            if ("test.failing.event".equals(event.getEventType())) {
                throw new RuntimeException("Simulated downstream 503");
            }
        });

        // Attempt 1..4 -> FAILED with backoff; okEventId -> PUBLISHED on attempt 1
        for (int attempt = 1; attempt <= 4; attempt++) {
            outboxScheduler.dispatchDueOutboxEvents();
            TenantContext.setTenantId(tenant.getId());
            IntegrationOutboxEventEntity failing = outboxRepository.findByTenantIdAndEventId(tenant.getId(), failEventId).orElseThrow();
            assertThat(failing.getStatus()).isEqualTo("FAILED");
            assertThat(failing.getAttempts()).isEqualTo(attempt);
            assertThat(failing.getNextAttemptAt()).isAfter(Instant.now().minusSeconds(1));
            // Fast-forward nextAttemptAt so next scheduled tick picks it up
            failing.setNextAttemptAt(Instant.now().minusSeconds(1));
            outboxRepository.saveAndFlush(failing);
        }

        IntegrationOutboxEventEntity succeeded = outboxRepository.findByTenantIdAndEventId(tenant.getId(), okEventId).orElseThrow();
        assertThat(succeeded.getStatus()).isEqualTo("PUBLISHED");
        assertThat(succeeded.getPublishedAt()).isNotNull();

        // Attempt 5 -> DEAD_LETTER
        outboxScheduler.dispatchDueOutboxEvents();
        TenantContext.setTenantId(tenant.getId());
        IntegrationOutboxEventEntity dlq = outboxRepository.findByTenantIdAndEventId(tenant.getId(), failEventId).orElseThrow();
        assertThat(dlq.getStatus()).isEqualTo("DEAD_LETTER");
        assertThat(dlq.getAttempts()).isEqualTo(5);
        assertThat(dlq.getLastError()).contains("Simulated downstream 503");
    }

    private TenantEntity createTenant(String slug, String name) {
        TenantEntity t = new TenantEntity();
        t.setSlug(slug);
        t.setName(name);
        t.setStatus("ACTIVE");
        t.setSubscriptionTier("ENTERPRISE");
        return tenantRepository.saveAndFlush(t);
    }

    private UserEntity createUser(UUID tenantId, String username, UserRole role) {
        UserEntity u = new UserEntity();
        u.setTenantId(tenantId);
        u.setUsername(username);
        u.setFullName("Test " + username);
        u.setEmail(username + "@example.com");
        u.setPasswordHash(passwordEncoder.encode("Secret123!"));
        u.setRole(role);
        u.setActive(true);
        u.setAccountStatus("ACTIVE");
        return userRepository.saveAndFlush(u);
    }

    private String token(UserEntity user) {
        return jwtService.createAccessToken(user.getId(), user.getRole().name(), user.getUsername());
    }

    private WorkCenterEntity createWorkCenter(UUID tenantId, String code, StageEnum stage) {
        WorkCenterEntity wc = new WorkCenterEntity();
        wc.setCode(code);
        wc.setName("WC " + code);
        wc.setStage(stage);
        wc.setActive(true);
        return workCenterRepository.saveAndFlush(wc);
    }

    private RoutingStepEntity createStep(UUID jobCardId, UUID wcId, StageEnum stage, int seq) {
        RoutingStepEntity step = new RoutingStepEntity();
        step.setJobCardId(jobCardId);
        step.setWorkCenterId(wcId);
        step.setStage(stage);
        step.setSequence(seq);
        step.setPlannedQty(new BigDecimal("5"));
        step.setQtyUnit("PCS");
        return routingStepRepository.saveAndFlush(step);
    }
}
