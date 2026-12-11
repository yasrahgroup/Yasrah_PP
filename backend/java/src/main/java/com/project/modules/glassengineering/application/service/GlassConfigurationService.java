package com.project.modules.glassengineering.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.*;
import com.project.modules.glassengineering.domain.model.GlassBomRoutingRuleEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationLayerEntity;
import com.project.modules.glassengineering.domain.model.GlassOperationCatalogEntity;
import com.project.modules.glassengineering.infrastructure.repository.GlassBomRoutingRuleRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationLayerRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassOperationCatalogRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class GlassConfigurationService {

    private final GlassConfigurationRepository configRepository;
    private final GlassConfigurationLayerRepository layerRepository;
    private final GlassOperationCatalogRepository operationCatalogRepository;
    private final GlassBomRoutingRuleRepository ruleRepository;
    private final GlassConfigurationEngine configurationEngine;
    private final BomAndRoutingGenerator bomAndRoutingGenerator;
    private final ObjectMapper objectMapper;

    public GlassConfigurationService(
            GlassConfigurationRepository configRepository,
            GlassConfigurationLayerRepository layerRepository,
            GlassOperationCatalogRepository operationCatalogRepository,
            GlassBomRoutingRuleRepository ruleRepository,
            GlassConfigurationEngine configurationEngine,
            BomAndRoutingGenerator bomAndRoutingGenerator,
            ObjectMapper objectMapper
    ) {
        this.configRepository = configRepository;
        this.layerRepository = layerRepository;
        this.operationCatalogRepository = operationCatalogRepository;
        this.ruleRepository = ruleRepository;
        this.configurationEngine = configurationEngine;
        this.bomAndRoutingGenerator = bomAndRoutingGenerator;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public GlassConfigurationResponse create(GlassConfigurationCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = req.code().trim();
        if (configRepository.findByTenantIdAndCodeAndDeletedAtIsNull(tenantId, code).isPresent()) {
            throw new ConflictException("Glass configuration code already exists: " + code);
        }

        GlassConfigurationEntity entity = new GlassConfigurationEntity();
        entity.setTenantId(tenantId);
        entity.setCode(code);
        entity.setName(req.name().trim());
        entity.setDescription(req.description());
        entity.setGlazingType(req.glazingType().trim().toUpperCase(Locale.ROOT));
        entity.setShape(req.shape() != null && !req.shape().isBlank() ? req.shape().trim().toUpperCase(Locale.ROOT) : "RECTANGULAR");
        entity.setWidthMm(req.widthMm());
        entity.setHeightMm(req.heightMm());
        entity.setTemperingRequired(Boolean.TRUE.equals(req.temperingRequired()));
        entity.setHeatSoakRequired(Boolean.TRUE.equals(req.heatSoakRequired()));
        entity.setEdgeProcessType(req.edgeProcessType() != null && !req.edgeProcessType().isBlank()
                ? req.edgeProcessType().trim().toUpperCase(Locale.ROOT) : "ARRIS");
        entity.setDrillingCount(req.drillingCount() != null ? req.drillingCount() : 0);
        entity.setCutoutCount(req.cutoutCount() != null ? req.cutoutCount() : 0);
        entity.setCustomPropertiesJson(req.customPropertiesJson());
        entity.setStatus("DRAFT");
        entity.setValidationStatus("PENDING");

        GlassConfigurationEntity saved = configRepository.saveAndFlush(entity);
        List<GlassConfigurationLayerEntity> savedLayers = replaceLayers(tenantId, saved.getId(), req.layers());

        // Compute preliminary validation & metrics on create
        GlassValidationResult validation = configurationEngine.validateAndCompute(saved, savedLayers);
        applyValidationResult(saved, validation);
        saved = configRepository.saveAndFlush(saved);
        return toResponse(saved, savedLayers);
    }

    @Transactional(readOnly = true)
    public List<GlassConfigurationResponse> list() {
        UUID tenantId = TenantContext.currentOrDefault();
        return configRepository.findByTenantIdAndDeletedAtIsNullOrderByUpdatedAtDesc(tenantId)
                .stream()
                .map(cfg -> toResponse(cfg, layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, cfg.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public GlassConfigurationResponse get(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassConfigurationEntity cfg = findActiveConfig(id, tenantId);
        List<GlassConfigurationLayerEntity> layers =
                layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, id);
        return toResponse(cfg, layers);
    }

    @Transactional
    public GlassConfigurationResponse update(UUID id, GlassConfigurationUpdateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassConfigurationEntity cfg = findActiveConfig(id, tenantId);
        assertExpectedVersion(cfg, req.expectedVersion());
        if ("APPROVED".equals(cfg.getStatus())) {
            throw new BusinessRuleException("Approved glass configurations are immutable");
        }

        if (req.name() != null && !req.name().isBlank()) cfg.setName(req.name().trim());
        if (req.description() != null) cfg.setDescription(req.description());
        if (req.glazingType() != null && !req.glazingType().isBlank()) {
            cfg.setGlazingType(req.glazingType().trim().toUpperCase(Locale.ROOT));
        }
        if (req.shape() != null && !req.shape().isBlank()) cfg.setShape(req.shape().trim().toUpperCase(Locale.ROOT));
        if (req.widthMm() != null) cfg.setWidthMm(req.widthMm());
        if (req.heightMm() != null) cfg.setHeightMm(req.heightMm());
        if (req.temperingRequired() != null) cfg.setTemperingRequired(req.temperingRequired());
        if (req.heatSoakRequired() != null) cfg.setHeatSoakRequired(req.heatSoakRequired());
        if (req.edgeProcessType() != null && !req.edgeProcessType().isBlank()) {
            cfg.setEdgeProcessType(req.edgeProcessType().trim().toUpperCase(Locale.ROOT));
        }
        if (req.drillingCount() != null) cfg.setDrillingCount(req.drillingCount());
        if (req.cutoutCount() != null) cfg.setCutoutCount(req.cutoutCount());
        if (req.customPropertiesJson() != null) cfg.setCustomPropertiesJson(req.customPropertiesJson());

        List<GlassConfigurationLayerEntity> layers = req.layers() != null
                ? replaceLayers(tenantId, id, req.layers())
                : layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, id);

        GlassValidationResult validation = configurationEngine.validateAndCompute(cfg, layers);
        applyValidationResult(cfg, validation);
        cfg.setStatus("DRAFT");
        GlassConfigurationEntity saved = configRepository.saveAndFlush(cfg);
        return toResponse(saved, layers);
    }

    @Transactional
    public GlassValidationResult validate(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassConfigurationEntity cfg = findActiveConfig(id, tenantId);
        List<GlassConfigurationLayerEntity> layers =
                layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, id);

        GlassValidationResult result = configurationEngine.validateAndCompute(cfg, layers);
        applyValidationResult(cfg, result);
        if (result.valid() && "DRAFT".equals(cfg.getStatus())) {
            cfg.setStatus("VALIDATED");
        }
        configRepository.saveAndFlush(cfg);
        return result;
    }

    @Transactional
    public BomAndRoutingResult generateBomAndRouting(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassConfigurationEntity cfg = findActiveConfig(id, tenantId);
        List<GlassConfigurationLayerEntity> layers =
                layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, id);

        GlassValidationResult validation = configurationEngine.validateAndCompute(cfg, layers);
        applyValidationResult(cfg, validation);
        if (!validation.valid()) {
            configRepository.saveAndFlush(cfg);
            throw new BusinessRuleException("Cannot generate BOM & routing for invalid glass configuration: "
                    + validation.issues().stream().filter(i -> "ERROR".equals(i.severity()))
                    .map(ValidationIssue::message).findFirst().orElse("Validation failed"));
        }

        BomAndRoutingResult generated = bomAndRoutingGenerator.generate(tenantId, cfg, layers);
        cfg.setBomJson(writeJson(generated.bom()));
        cfg.setRoutingJson(writeJson(generated.routing()));
        if ("DRAFT".equals(cfg.getStatus())) {
            cfg.setStatus("VALIDATED");
        }
        configRepository.saveAndFlush(cfg);
        return generated;
    }

    @Transactional
    public GlassConfigurationResponse approve(UUID id, GlassConfigurationApproveRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassConfigurationEntity cfg = findActiveConfig(id, tenantId);
        assertExpectedVersion(cfg, req != null ? req.expectedVersion() : null);

        if ("APPROVED".equals(cfg.getStatus())) {
            throw new BusinessRuleException("Glass configuration is already approved");
        }

        List<GlassConfigurationLayerEntity> layers =
                layerRepository.findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(tenantId, id);
        GlassValidationResult validation = configurationEngine.validateAndCompute(cfg, layers);
        applyValidationResult(cfg, validation);
        if (!validation.valid()) {
            throw new BusinessRuleException("Cannot approve invalid glass configuration");
        }
        if (cfg.getBomJson() == null || cfg.getRoutingJson() == null) {
            BomAndRoutingResult generated = bomAndRoutingGenerator.generate(tenantId, cfg, layers);
            cfg.setBomJson(writeJson(generated.bom()));
            cfg.setRoutingJson(writeJson(generated.routing()));
        }

        cfg.setStatus("APPROVED");
        cfg.setApprovedBy(req != null && req.approvedBy() != null && !req.approvedBy().isBlank()
                ? req.approvedBy().trim() : currentActor());
        cfg.setApprovedAt(Instant.now());
        return toResponse(configRepository.saveAndFlush(cfg), layers);
    }

    @Transactional(readOnly = true)
    public List<OperationCatalogResponse> listOperations() {
        return operationCatalogRepository.findByTenantIdOrderByStageAscOperationCodeAsc(TenantContext.currentOrDefault())
                .stream().map(this::toOpResponse).toList();
    }

    @Transactional
    public OperationCatalogResponse createOperation(OperationCatalogCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String opCode = req.operationCode().trim().toUpperCase(Locale.ROOT);
        if (operationCatalogRepository.findByTenantIdAndOperationCode(tenantId, opCode).isPresent()) {
            throw new ConflictException("Operation code already exists: " + opCode);
        }
        StageEnum stage;
        try {
            stage = StageEnum.valueOf(req.stage().trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid StageEnum stage: " + req.stage());
        }

        GlassOperationCatalogEntity entity = new GlassOperationCatalogEntity();
        entity.setTenantId(tenantId);
        entity.setOperationCode(opCode);
        entity.setOperationName(req.operationName().trim());
        entity.setStage(stage.name());
        entity.setDefaultWorkCenterCode(req.defaultWorkCenterCode());
        entity.setQtyType(req.qtyType() != null && !req.qtyType().isBlank() ? req.qtyType().trim().toUpperCase(Locale.ROOT) : "LITE");
        entity.setSetupMinutes(req.setupMinutes() != null ? req.setupMinutes() : 10);
        entity.setRunMinutesPerUnit(req.runMinutesPerUnit() != null ? req.runMinutesPerUnit() : BigDecimal.valueOf(5));
        entity.setRatePerUnit(req.ratePerUnit() != null ? req.ratePerUnit() : BigDecimal.ZERO);
        entity.setApplicableGlazingTypes(req.applicableGlazingTypes() != null ? req.applicableGlazingTypes() : "ALL");
        entity.setActive(req.active() == null || req.active());
        return toOpResponse(operationCatalogRepository.saveAndFlush(entity));
    }

    @Transactional(readOnly = true)
    public List<BomRoutingRuleResponse> listRules() {
        return ruleRepository.findByTenantIdOrderBySequenceOrderAscRuleCodeAsc(TenantContext.currentOrDefault())
                .stream().map(this::toRuleResponse).toList();
    }

    @Transactional
    public BomRoutingRuleResponse createRule(BomRoutingRuleCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = req.ruleCode().trim().toUpperCase(Locale.ROOT);
        if (ruleRepository.findByTenantIdAndRuleCode(tenantId, code).isPresent()) {
            throw new ConflictException("Rule code already exists: " + code);
        }
        if (req.targetStage() != null && !req.targetStage().isBlank()) {
            try {
                StageEnum.valueOf(req.targetStage().trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new BadRequestException("Invalid StageEnum targetStage: " + req.targetStage());
            }
        }

        GlassBomRoutingRuleEntity entity = new GlassBomRoutingRuleEntity();
        entity.setTenantId(tenantId);
        entity.setRuleCode(code);
        entity.setRuleName(req.ruleName().trim());
        entity.setGlazingType(req.glazingType() != null && !req.glazingType().isBlank()
                ? req.glazingType().trim().toUpperCase(Locale.ROOT) : "ALL");
        entity.setConditionAttribute(req.conditionAttribute().trim());
        entity.setConditionOperator(req.conditionOperator().trim().toUpperCase(Locale.ROOT));
        entity.setConditionValue(req.conditionValue());
        entity.setTargetStage(req.targetStage() != null && !req.targetStage().isBlank()
                ? req.targetStage().trim().toUpperCase(Locale.ROOT) : null);
        entity.setOperationCode(req.operationCode());
        entity.setBomComponentType(req.bomComponentType());
        entity.setBomMaterialCode(req.bomMaterialCode());
        entity.setSequenceOrder(req.sequenceOrder() != null ? req.sequenceOrder() : 10);
        entity.setQtyFormula(req.qtyFormula().trim());
        entity.setActive(req.active() == null || req.active());
        return toRuleResponse(ruleRepository.saveAndFlush(entity));
    }

    private List<GlassConfigurationLayerEntity> replaceLayers(
            UUID tenantId,
            UUID configId,
            List<GlassLayerRequest> requests
    ) {
        layerRepository.deleteByConfigurationId(configId);
        layerRepository.flush();
        if (requests == null || requests.isEmpty()) {
            return List.of();
        }
        List<GlassConfigurationLayerEntity> saved = new ArrayList<>();
        int seq = 1;
        for (GlassLayerRequest req : requests) {
            GlassConfigurationLayerEntity layer = new GlassConfigurationLayerEntity();
            layer.setTenantId(tenantId);
            layer.setConfigurationId(configId);
            layer.setLayerSequence(req.layerSequence() != null ? req.layerSequence() : seq);
            layer.setLayerType(req.layerType().trim().toUpperCase(Locale.ROOT));
            layer.setMaterialId(req.materialId());
            layer.setGlassType(req.glassType());
            layer.setThicknessMm(req.thicknessMm());
            layer.setTint(req.tint());
            layer.setCoating(req.coating());
            layer.setSpacerMaterial(req.spacerMaterial());
            layer.setGasFill(req.gasFill());
            layer.setInterlayerType(req.interlayerType());
            layer.setPropertiesJson(req.propertiesJson());
            saved.add(layerRepository.save(layer));
            seq++;
        }
        layerRepository.flush();
        return saved;
    }

    private void applyValidationResult(GlassConfigurationEntity cfg, GlassValidationResult result) {
        cfg.setTotalThicknessMm(result.totalThicknessMm());
        cfg.setUValueWm2k(result.estimatedUValueWm2k());
        cfg.setAcousticDb(result.estimatedAcousticDb());
        cfg.setLightTransmissionPct(result.lightTransmissionPct());
        cfg.setShgc(result.shgc());
        cfg.setTemperingRequired(result.temperingRequired());
        cfg.setHeatSoakRequired(result.heatSoakRequired());
        cfg.setValidationStatus(result.validationStatus());
        cfg.setValidationMessagesJson(writeJson(result.issues()));
    }

    private GlassConfigurationEntity findActiveConfig(UUID id, UUID tenantId) {
        return configRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass configuration not found: " + id));
    }

    private void assertExpectedVersion(GlassConfigurationEntity cfg, Long expectedVersion) {
        if (expectedVersion != null && !expectedVersion.equals(cfg.getVersion())) {
            throw new ConflictException("Glass configuration version conflict (expected "
                    + expectedVersion + ", current " + cfg.getVersion() + ")");
        }
    }

    private String currentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new BadRequestException("Failed to serialize configuration JSON: " + ex.getMessage());
        }
    }

    private <T> List<T> readJsonList(String json, TypeReference<List<T>> typeRef) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, typeRef);
        } catch (Exception ex) {
            return List.of();
        }
    }

    private GlassConfigurationResponse toResponse(
            GlassConfigurationEntity c,
            List<GlassConfigurationLayerEntity> layers
    ) {
        return new GlassConfigurationResponse(
                c.getId(),
                c.getTenantId(),
                c.getCode(),
                c.getName(),
                c.getDescription(),
                c.getGlazingType(),
                c.getShape(),
                c.getWidthMm(),
                c.getHeightMm(),
                c.getTotalThicknessMm(),
                c.getUValueWm2k(),
                c.getAcousticDb(),
                c.getLightTransmissionPct(),
                c.getShgc(),
                c.isTemperingRequired(),
                c.isHeatSoakRequired(),
                c.getEdgeProcessType(),
                c.getDrillingCount(),
                c.getCutoutCount(),
                c.getCustomPropertiesJson(),
                c.getValidationStatus(),
                readJsonList(c.getValidationMessagesJson(), new TypeReference<List<ValidationIssue>>() {}),
                readJsonList(c.getBomJson(), new TypeReference<List<BomComponentDto>>() {}),
                readJsonList(c.getRoutingJson(), new TypeReference<List<RoutingStepDto>>() {}),
                c.getStatus(),
                c.getApprovedBy(),
                c.getApprovedAt(),
                c.getVersion(),
                c.getCreatedAt(),
                c.getUpdatedAt(),
                layers.stream().map(this::toLayerResponse).toList()
        );
    }

    private GlassLayerResponse toLayerResponse(GlassConfigurationLayerEntity l) {
        return new GlassLayerResponse(
                l.getId(),
                l.getLayerSequence(),
                l.getLayerType(),
                l.getMaterialId(),
                l.getGlassType(),
                l.getThicknessMm(),
                l.getTint(),
                l.getCoating(),
                l.getSpacerMaterial(),
                l.getGasFill(),
                l.getInterlayerType(),
                l.getPropertiesJson()
        );
    }

    private OperationCatalogResponse toOpResponse(GlassOperationCatalogEntity e) {
        return new OperationCatalogResponse(
                e.getId(), e.getOperationCode(), e.getOperationName(), e.getStage(),
                e.getDefaultWorkCenterCode(), e.getQtyType(), e.getSetupMinutes(),
                e.getRunMinutesPerUnit(), e.getRatePerUnit(), e.getApplicableGlazingTypes(), e.isActive()
        );
    }

    private BomRoutingRuleResponse toRuleResponse(GlassBomRoutingRuleEntity e) {
        return new BomRoutingRuleResponse(
                e.getId(), e.getRuleCode(), e.getRuleName(), e.getGlazingType(),
                e.getConditionAttribute(), e.getConditionOperator(), e.getConditionValue(),
                e.getTargetStage(), e.getOperationCode(), e.getBomComponentType(),
                e.getBomMaterialCode(), e.getSequenceOrder(), e.getQtyFormula(), e.isActive()
        );
    }
}
