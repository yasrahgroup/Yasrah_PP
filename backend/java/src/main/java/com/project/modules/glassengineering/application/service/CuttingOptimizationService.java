package com.project.modules.glassengineering.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glassengineering.application.dto.CuttingOptimizationDtos.*;
import com.project.modules.glassengineering.application.service.CuttingOptimizationEngine.OptimizationPlanInput;
import com.project.modules.glassengineering.application.service.CuttingOptimizationEngine.OptimizationPlanResult;
import com.project.modules.glassengineering.application.service.MachineExportAdapter.CuttingRunExportContext;
import com.project.modules.glassengineering.domain.model.CuttingMachineExportEntity;
import com.project.modules.glassengineering.domain.model.CuttingOptimizationRunEntity;
import com.project.modules.glassengineering.domain.model.RawMaterialConsumptionEntity;
import com.project.modules.glassengineering.infrastructure.repository.CuttingMachineExportRepository;
import com.project.modules.glassengineering.infrastructure.repository.CuttingOptimizationRunRepository;
import com.project.modules.glassengineering.infrastructure.repository.RawMaterialConsumptionRepository;
import com.project.modules.inventory.api.GlassRemnantPort;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantCreateCommand;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantMatchQuery;
import com.project.modules.inventory.api.GlassRemnantPort.RemnantView;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@Service
public class CuttingOptimizationService {

    private record StoredBatchPayload(
            List<OrderPartDemand> demands,
            List<OptimizedSheetPlanDto> sheets,
            List<OrderPartDemand> unplacedParts,
            List<UUID> createdRemnantIds,
            String glassType
    ) {}

    private final CuttingOptimizationRunRepository runRepository;
    private final RawMaterialConsumptionRepository consumptionRepository;
    private final CuttingMachineExportRepository exportRepository;
    private final GlassRemnantPort glassRemnantPort;
    private final Map<String, CuttingOptimizationEngine> enginesByCode;
    private final Map<String, MachineExportAdapter> exportAdaptersByFormat;
    private final ObjectMapper objectMapper;

    public CuttingOptimizationService(
            CuttingOptimizationRunRepository runRepository,
            RawMaterialConsumptionRepository consumptionRepository,
            CuttingMachineExportRepository exportRepository,
            GlassRemnantPort glassRemnantPort,
            List<CuttingOptimizationEngine> engines,
            List<MachineExportAdapter> exportAdapters,
            ObjectMapper objectMapper
    ) {
        this.runRepository = runRepository;
        this.consumptionRepository = consumptionRepository;
        this.exportRepository = exportRepository;
        this.glassRemnantPort = glassRemnantPort;
        this.enginesByCode = new LinkedHashMap<>();
        for (CuttingOptimizationEngine engine : engines) {
            this.enginesByCode.put(engine.engineCode().toUpperCase(Locale.ROOT), engine);
        }
        this.exportAdaptersByFormat = new LinkedHashMap<>();
        for (MachineExportAdapter adapter : exportAdapters) {
            this.exportAdaptersByFormat.put(adapter.format().toUpperCase(Locale.ROOT), adapter);
        }
        this.objectMapper = objectMapper;
    }

    @Transactional
    public CuttingOptimizationRunResponse createAndRun(CuttingOptimizationRunCreateRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String requestedCode = req.engineCode() != null && !req.engineCode().isBlank()
                ? req.engineCode().trim().toUpperCase(Locale.ROOT)
                : MaxRectsOptimizationEngine.ENGINE_CODE;
        CuttingOptimizationEngine engine = enginesByCode.get(requestedCode);
        if (engine == null) {
            throw new BadRequestException("Unsupported cutting optimization engine: " + requestedCode
                    + ". Available: " + enginesByCode.keySet());
        }

        String glassType = req.glassType() != null && !req.glassType().isBlank()
                ? req.glassType().trim()
                : req.glassSpec().trim();
        boolean useRemnants = req.useRemnants() == null || req.useRemnants();
        boolean applyRemnants = req.applyRemnants() == null || req.applyRemnants();
        boolean createOffcuts = req.createOffcutRemnants() == null || req.createOffcutRemnants();

        List<RemnantView> availableRemnants = useRemnants
                ? glassRemnantPort.findMatchingAvailable(new RemnantMatchQuery(glassType, req.sheetThicknessMm(), null, null))
                : List.of();

        OptimizationPlanResult plan = engine.optimize(new OptimizationPlanInput(
                req.sheetWidthMm(),
                req.sheetHeightMm(),
                req.kerfMm() != null ? req.kerfMm() : BigDecimal.valueOf(5),
                req.trimMarginMm() != null ? req.trimMarginMm() : BigDecimal.valueOf(15),
                req.allowRotation() == null || req.allowRotation(),
                req.minRemnantWidthMm() != null ? req.minRemnantWidthMm() : BigDecimal.valueOf(300),
                req.minRemnantHeightMm() != null ? req.minRemnantHeightMm() : BigDecimal.valueOf(300),
                req.parts(),
                availableRemnants
        ));

        CuttingOptimizationRunEntity run = new CuttingOptimizationRunEntity();
        run.setTenantId(tenantId);
        run.setEstimationId(req.estimationId());
        run.setName(req.name().trim());
        run.setDescription(req.description());
        run.setSheetWidthMm(req.sheetWidthMm());
        run.setSheetHeightMm(req.sheetHeightMm());
        run.setSheetThicknessMm(req.sheetThicknessMm());
        run.setGlassSpec(req.glassSpec().trim());
        run.setEngineCode(plan.engineCode());
        run.setAlgorithmVersion(plan.algorithmVersion());
        run.setPatternCount(plan.sheets().size());
        run.setTotalSheetsUsed(plan.sheets().size());
        run.setTotalWasteQty(plan.totalWasteAreaSqm());
        run.setWastePercent(plan.wastePercent());
        run.setOptimizationScore(plan.optimizationScore());
        run.setStatus("COMPLETED");
        Instant now = Instant.now();
        run.setGeneratedAt(now);
        run.setCompletedAt(now);
        run.setGeneratedBy(currentUserId());
        run = runRepository.saveAndFlush(run);

        int remnantsUsed = 0;
        int fullSheetsUsed = 0;
        List<UUID> createdRemnantIds = new ArrayList<>();
        int offcutSeq = 1;

        for (OptimizedSheetPlanDto sheet : plan.sheets()) {
            if ("REMNANT".equals(sheet.sourceType()) && sheet.remnantId() != null) {
                if (applyRemnants) {
                    glassRemnantPort.consumeRemnant(sheet.remnantId(), run.getId(), null);
                    remnantsUsed++;
                }
                if (req.materialId() != null) {
                    recordConsumption(tenantId, run.getId(), req.materialId(), sheet.remnantId(),
                            sheet.usedAreaSqm(), sheet.wasteAreaSqm());
                }
            } else if (req.materialId() != null) {
                fullSheetsUsed++;
                recordConsumption(tenantId, run.getId(), req.materialId(), null,
                        BigDecimal.ONE, sheet.wasteAreaSqm());
            }

            if (createOffcuts && sheet.offcuts() != null) {
                for (CandidateOffcutDto offcut : sheet.offcuts()) {
                    String remCode = "REM-" + run.getId().toString().substring(0, 6).toUpperCase(Locale.ROOT)
                            + "-S" + sheet.sheetIndex() + "-" + (offcutSeq++);
                    RemnantView created = glassRemnantPort.createRemnant(new RemnantCreateCommand(
                            req.materialId(),
                            run.getId(),
                            remCode,
                            glassType,
                            req.sheetThicknessMm(),
                            offcut.widthMm(),
                            offcut.heightMm(),
                            null,
                            "REMNANT_RACK",
                            "Auto-created from cutting run " + run.getName()
                    ));
                    createdRemnantIds.add(created.id());
                }
            }
        }

        if (req.materialId() != null && fullSheetsUsed > 0) {
            glassRemnantPort.deductRawMaterialForCuttingRun(
                    req.materialId(),
                    run.getId(),
                    run.getName(),
                    BigDecimal.valueOf(fullSheetsUsed),
                    currentUserId()
            );
        }

        run.setRemnantsUsedCount(remnantsUsed);
        run.setRemnantsCreatedCount(createdRemnantIds.size());
        run.setMultiOrderBatchJson(writeBatchJson(new StoredBatchPayload(
                req.parts(), plan.sheets(), plan.unplacedParts(), createdRemnantIds, glassType
        )));
        run = runRepository.saveAndFlush(run);

        return toResponse(run, plan.sheets(), plan.unplacedParts(), createdRemnantIds);
    }

    @Transactional(readOnly = true)
    public List<CuttingOptimizationRunResponse> listRuns() {
        UUID tenantId = TenantContext.currentOrDefault();
        return runRepository.findByTenantIdAndDeletedAtIsNullOrderByCreatedAtDesc(tenantId).stream()
                .map(run -> {
                    StoredBatchPayload batch = readBatchJson(run.getMultiOrderBatchJson());
                    return toResponse(run, batch.sheets(), batch.unplacedParts(), batch.createdRemnantIds());
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public CuttingOptimizationRunResponse getRun(UUID id) {
        CuttingOptimizationRunEntity run = findRun(id);
        StoredBatchPayload batch = readBatchJson(run.getMultiOrderBatchJson());
        return toResponse(run, batch.sheets(), batch.unplacedParts(), batch.createdRemnantIds());
    }

    @Transactional
    public RemnantMatchResponse matchRemnants(UUID runId, RemnantMatchRequest req) {
        CuttingOptimizationRunEntity run = findRun(runId);
        StoredBatchPayload batch = readBatchJson(run.getMultiOrderBatchJson());
        String glassType = req != null && req.glassType() != null && !req.glassType().isBlank()
                ? req.glassType().trim()
                : (batch.glassType() != null ? batch.glassType() : run.getGlassSpec());
        boolean apply = req != null && Boolean.TRUE.equals(req.apply());

        BigDecimal minW = batch.demands().stream()
                .map(OrderPartDemand::widthMm)
                .min(BigDecimal::compareTo)
                .orElse(null);
        BigDecimal minH = batch.demands().stream()
                .map(OrderPartDemand::heightMm)
                .min(BigDecimal::compareTo)
                .orElse(null);

        List<RemnantView> available = glassRemnantPort.findMatchingAvailable(
                new RemnantMatchQuery(glassType, run.getSheetThicknessMm(), minW, minH));

        List<MatchedRemnantDto> matched = new ArrayList<>();
        BigDecimal totalArea = BigDecimal.ZERO;
        for (RemnantView r : available) {
            RemnantView current = apply ? glassRemnantPort.reserveRemnant(r.id(), runId, r.version()) : r;
            matched.add(new MatchedRemnantDto(
                    current.id(), current.remnantCode(), current.widthMm(), current.heightMm(),
                    current.areaSqm(), current.status(), current.version()
            ));
            totalArea = totalArea.add(current.areaSqm());
        }

        return new RemnantMatchResponse(runId, apply, matched, totalArea.setScale(4, RoundingMode.HALF_UP));
    }

    @Transactional
    public MachineExportResponse exportRun(UUID runId, String format) {
        CuttingOptimizationRunEntity run = findRun(runId);
        String normalizedFormat = format != null && !format.isBlank()
                ? format.trim().toUpperCase(Locale.ROOT)
                : "DXF";
        MachineExportAdapter adapter = exportAdaptersByFormat.get(normalizedFormat);
        if (adapter == null) {
            throw new BadRequestException("Unsupported cutting export format: " + normalizedFormat
                    + ". Supported: " + exportAdaptersByFormat.keySet());
        }

        StoredBatchPayload batch = readBatchJson(run.getMultiOrderBatchJson());
        String payload = adapter.render(new CuttingRunExportContext(run, batch.sheets()));
        String checksum = sha256Hex(payload);
        String fileName = "cutting-run-" + run.getId().toString().substring(0, 8) + "." + adapter.fileExtension();

        CuttingMachineExportEntity export = new CuttingMachineExportEntity();
        export.setTenantId(run.getTenantId());
        export.setRunId(run.getId());
        export.setFormat(adapter.format());
        export.setFileName(fileName);
        export.setContentType(adapter.contentType());
        export.setPayloadText(payload);
        export.setChecksumSha256(checksum);
        export.setExportedBy(currentActorName());
        CuttingMachineExportEntity saved = exportRepository.saveAndFlush(export);

        return new MachineExportResponse(
                saved.getId(),
                saved.getRunId(),
                saved.getFormat(),
                saved.getFileName(),
                saved.getContentType(),
                saved.getChecksumSha256(),
                saved.getPayloadText(),
                saved.getExportedAt()
        );
    }

    private void recordConsumption(
            UUID tenantId,
            UUID runId,
            UUID materialId,
            UUID remnantId,
            BigDecimal qtyUsed,
            BigDecimal wasteQty
    ) {
        RawMaterialConsumptionEntity consumption = new RawMaterialConsumptionEntity();
        consumption.setTenantId(tenantId);
        consumption.setCuttingOptimizationRunId(runId);
        consumption.setMaterialId(materialId);
        consumption.setRemnantId(remnantId);
        consumption.setQuantityUsed(qtyUsed != null ? qtyUsed.setScale(3, RoundingMode.HALF_UP) : BigDecimal.ONE);
        consumption.setSheetWaste(wasteQty != null ? wasteQty.setScale(3, RoundingMode.HALF_UP) : BigDecimal.ZERO);
        consumption.setUnitCost(BigDecimal.ZERO);
        consumption.setCost(BigDecimal.ZERO);
        consumptionRepository.save(consumption);
    }

    private CuttingOptimizationRunEntity findRun(UUID id) {
        return runRepository.findByIdAndTenantIdAndDeletedAtIsNull(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Cutting optimization run not found: " + id));
    }

    private String writeBatchJson(StoredBatchPayload payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (Exception ex) {
            throw new BadRequestException("Failed to serialize optimization batch: " + ex.getMessage());
        }
    }

    private StoredBatchPayload readBatchJson(String json) {
        if (json == null || json.isBlank()) {
            return new StoredBatchPayload(List.of(), List.of(), List.of(), List.of(), null);
        }
        try {
            JsonNode root = objectMapper.readTree(json);
            List<OrderPartDemand> demands = readListNode(root.get("demands"), OrderPartDemand.class);
            List<OptimizedSheetPlanDto> sheets = readListNode(root.get("sheets"), OptimizedSheetPlanDto.class);
            List<OrderPartDemand> unplaced = readListNode(root.get("unplaced_parts"), OrderPartDemand.class);
            if (unplaced.isEmpty()) {
                unplaced = readListNode(root.get("unplacedParts"), OrderPartDemand.class);
            }
            List<UUID> createdRemnants = readListNode(root.get("created_remnant_ids"), UUID.class);
            if (createdRemnants.isEmpty()) {
                createdRemnants = readListNode(root.get("createdRemnantIds"), UUID.class);
            }
            String glassType = root.hasNonNull("glass_type")
                    ? root.get("glass_type").asText()
                    : (root.hasNonNull("glassType") ? root.get("glassType").asText() : null);
            return new StoredBatchPayload(demands, sheets, unplaced, createdRemnants, glassType);
        } catch (Exception ex) {
            return new StoredBatchPayload(List.of(), List.of(), List.of(), List.of(), null);
        }
    }

    private <T> List<T> readListNode(JsonNode node, Class<T> clazz) throws Exception {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        List<T> result = new ArrayList<>();
        for (JsonNode item : node) {
            result.add(objectMapper.treeToValue(item, clazz));
        }
        return result;
    }

    private UUID currentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getId();
        }
        return null;
    }

    private String currentActorName() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private CuttingOptimizationRunResponse toResponse(
            CuttingOptimizationRunEntity r,
            List<OptimizedSheetPlanDto> sheets,
            List<OrderPartDemand> unplaced,
            List<UUID> createdRemnantIds
    ) {
        return new CuttingOptimizationRunResponse(
                r.getId(),
                r.getTenantId(),
                r.getEstimationId(),
                r.getName(),
                r.getDescription(),
                r.getEngineCode(),
                r.getAlgorithmVersion(),
                r.getSheetWidthMm(),
                r.getSheetHeightMm(),
                r.getSheetThicknessMm(),
                r.getGlassSpec(),
                r.getPatternCount(),
                r.getTotalSheetsUsed(),
                r.getTotalWasteQty(),
                r.getWastePercent(),
                r.getOptimizationScore(),
                r.getRemnantsUsedCount(),
                r.getRemnantsCreatedCount(),
                r.getStatus(),
                r.getGeneratedAt(),
                r.getCompletedAt(),
                r.getNotes(),
                sheets,
                unplaced,
                createdRemnantIds,
                r.getVersion(),
                r.getCreatedAt(),
                r.getUpdatedAt()
        );
    }
}
