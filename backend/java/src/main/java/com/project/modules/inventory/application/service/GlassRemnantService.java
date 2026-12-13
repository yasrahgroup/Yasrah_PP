package com.project.modules.inventory.application.service;

import com.project.modules.inventory.api.GlassRemnantPort;
import com.project.modules.inventory.application.dto.GlassRemnantDtos.*;
import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.domain.model.*;
import com.project.modules.inventory.infrastructure.repository.GlassRemnantEventRepository;
import com.project.modules.inventory.infrastructure.repository.GlassRemnantRepository;
import com.project.modules.inventory.infrastructure.repository.RawMaterialMovementRepository;
import com.project.modules.inventory.infrastructure.repository.WarehouseRackRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

@Service
public class GlassRemnantService implements GlassRemnantPort {

    private final GlassRemnantRepository remnantRepository;
    private final GlassRemnantEventRepository eventRepository;
    private final WarehouseRackRepository rackRepository;
    private final RawMaterialMovementRepository movementRepository;
    private final SyncChangePublisher syncChangePublisher;
    private final RawMaterialService rawMaterialService;

    public GlassRemnantService(
            GlassRemnantRepository remnantRepository,
            GlassRemnantEventRepository eventRepository,
            WarehouseRackRepository rackRepository,
            RawMaterialMovementRepository movementRepository,
            SyncChangePublisher syncChangePublisher
    ) {
        this(remnantRepository, eventRepository, rackRepository, movementRepository, syncChangePublisher,
                (RawMaterialService) null);
    }

    @Autowired
    public GlassRemnantService(
            GlassRemnantRepository remnantRepository,
            GlassRemnantEventRepository eventRepository,
            WarehouseRackRepository rackRepository,
            RawMaterialMovementRepository movementRepository,
            SyncChangePublisher syncChangePublisher,
            ObjectProvider<RawMaterialService> rawMaterialServiceProvider
    ) {
        this(remnantRepository, eventRepository, rackRepository, movementRepository, syncChangePublisher,
                rawMaterialServiceProvider != null ? rawMaterialServiceProvider.getIfAvailable() : null);
    }

    public GlassRemnantService(
            GlassRemnantRepository remnantRepository,
            GlassRemnantEventRepository eventRepository,
            WarehouseRackRepository rackRepository,
            RawMaterialMovementRepository movementRepository,
            SyncChangePublisher syncChangePublisher,
            RawMaterialService rawMaterialService
    ) {
        this.remnantRepository = remnantRepository;
        this.eventRepository = eventRepository;
        this.rackRepository = rackRepository;
        this.movementRepository = movementRepository;
        this.syncChangePublisher = syncChangePublisher;
        this.rawMaterialService = rawMaterialService;
    }

    // ---- GlassRemnantPort adapter (used by cutting optimization) ----
    // Maps the port contract onto this service's lifecycle. expectedVersion is
    // not enforced: the remnant entity carries no optimistic-locking column.

    @Override
    @Transactional
    public void deductRawMaterialForCuttingRun(
            UUID materialId, UUID runId, String runName, BigDecimal sheetsUsed, UUID actorId
    ) {
        if (rawMaterialService == null || materialId == null || sheetsUsed == null || sheetsUsed.signum() <= 0) {
            return;
        }
        var stockEntries = rawMaterialService.getMaterialStock(materialId, null);
        if (stockEntries.isEmpty()) {
            return;
        }
        String location = stockEntries.get(0).location();
        rawMaterialService.createMovement(new RawMaterialMovementCreate(
                materialId,
                stockEntries.get(0).id(),
                "ISSUE",
                sheetsUsed,
                null,
                "CUTTING_RUN",
                runId,
                runName,
                location,
                "CUTTING_FLOOR",
                stockEntries.get(0).batchNo(),
                "Auto-issued for cutting optimization run " + runName
        ), actorId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemnantView> findMatchingAvailable(RemnantMatchQuery query) {
        return matchAvailableRemnants(new MatchRemnantRequest(
                query.glassType(), query.thicknessMm(), query.minWidthMm(), query.minHeightMm(), true))
                .stream().map(r -> toView(r.remnant())).toList();
    }

    @Override
    @Transactional
    public RemnantView createRemnant(RemnantCreateCommand command) {
        RemnantResponse created = createRemnant(new CreateRemnantRequest(
                command.sourceMaterialId(), command.glassType(), command.thicknessMm(),
                command.widthMm(), command.heightMm(), null, command.sourceRunId(), null,
                null, null, command.location(), null, null, command.notes(), false));
        return toView(created);
    }

    @Override
    @Transactional
    public RemnantView reserveRemnant(UUID remnantId, UUID runId, Long expectedVersion) {
        return toView(reserve(remnantId, new ReserveRemnantRequest(null, runId, null)));
    }

    @Override
    @Transactional
    public RemnantView consumeRemnant(UUID remnantId, UUID runId, Long expectedVersion) {
        return toView(markReused(remnantId, new ReuseRemnantRequest(null, runId, null, null)));
    }

    private RemnantView toView(RemnantResponse r) {
        String status = r.status() == null ? "" : r.status();
        String portStatus = switch (status) {
            case "REUSED" -> "CONSUMED";
            case "SCRAPPED" -> "SCRAPPED";
            case "RESERVED" -> "RESERVED";
            default -> "AVAILABLE";
        };
        return new RemnantView(r.id(), r.remnantCode(), r.parentMaterialId(), r.sourceJobCardId(),
                r.glassType(), r.thicknessMm(), r.widthMm(), r.heightMm(), r.areaM2(),
                null, r.location(), portStatus, r.reservedForJobId(), null);
    }

    private String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getName() != null ? auth.getName() : "system";
    }

    private String generateRemnantCode(BigDecimal thicknessMm) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "REM-" + thicknessMm.stripTrailingZeros().toPlainString() + "MM-" + suffix;
    }

    @Transactional(readOnly = true)
    public List<RemnantResponse> listRemnants(String status, String glassType, String rackCode) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<GlassRemnantEntity> rows = (status != null && !status.isBlank())
                ? remnantRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(
                        tenantId, GlassRemnantStatus.valueOf(status.trim().toUpperCase()))
                : remnantRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);

        return rows.stream()
                .filter(r -> glassType == null || glassType.isBlank()
                        || r.getGlassType().toLowerCase().contains(glassType.trim().toLowerCase()))
                .filter(r -> rackCode == null || rackCode.isBlank()
                        || (r.getRackCode() != null && r.getRackCode().equalsIgnoreCase(rackCode.trim())))
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public RemnantResponse getByCodeOrId(String identifier) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity;
        try {
            UUID id = UUID.fromString(identifier);
            entity = remnantRepository.findByIdAndTenantId(id, tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        } catch (IllegalArgumentException ex) {
            entity = remnantRepository.findByTenantIdAndRemnantCode(tenantId, identifier.trim().toUpperCase())
                    .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found for code: " + identifier));
        }
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public List<GlassRemnantEventEntity> getEvents(UUID remnantId) {
        UUID tenantId = TenantContext.currentOrDefault();
        remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        return eventRepository.findByTenantIdAndRemnantIdOrderByCreatedAtDesc(tenantId, remnantId);
    }

    @Transactional
    public RemnantResponse createRemnant(CreateRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = generateRemnantCode(req.thicknessMm());

        GlassRemnantEntity entity = new GlassRemnantEntity();
        entity.setTenantId(tenantId);
        entity.setRemnantCode(code);
        entity.setQrPayload("YASRAH:REMNANT:" + code + ":" + req.widthMm().intValue() + "x" + req.heightMm().intValue() + "x" + req.thicknessMm().stripTrailingZeros().toPlainString());
        entity.setParentMaterialId(req.parentMaterialId());
        entity.setGlassType(req.glassType().trim());
        entity.setThicknessMm(req.thicknessMm());
        entity.setWidthMm(req.widthMm());
        entity.setHeightMm(req.heightMm());
        entity.setSourcePatternId(req.sourcePatternId());
        entity.setSourceJobCardId(req.sourceJobCardId());
        entity.setSourceSheetIndex(req.sourceSheetIndex());
        entity.setWarehouseId(req.warehouseId());
        entity.setRackCode(req.rackCode() != null && !req.rackCode().isBlank() ? req.rackCode().trim().toUpperCase() : null);
        entity.setLocation(req.location() != null && !req.location().isBlank() ? req.location().trim() : "REMNANT-ZONE");
        entity.setBatchNo(req.batchNo());
        entity.setUnitCostPerM2(req.unitCostPerM2() != null ? req.unitCostPerM2() : BigDecimal.valueOf(85));
        entity.setNotes(req.notes());
        entity.setCreatedBy(actor());
        entity.setStatus(req.autoRegister() && entity.getRackCode() != null
                ? GlassRemnantStatus.REGISTERED
                : GlassRemnantStatus.IDENTIFIED);
        entity.recalculateAreaAndValue();

        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);
        recordEvent(saved, "CREATED", null, saved.getStatus().name(), saved.getRemnantCode(),
                req.notes() != null ? req.notes() : "Identified from glass cutting");

        if (saved.getStatus() == GlassRemnantStatus.REGISTERED) {
            recordEvent(saved, "REGISTERED", GlassRemnantStatus.IDENTIFIED.name(), GlassRemnantStatus.REGISTERED.name(),
                    saved.getRackCode(), "Auto-registered to remnant rack " + saved.getRackCode());
            recordLedgerMovement(saved, MovementType.RETURN, "Remnant stock registration " + saved.getRemnantCode());
        }

        syncChangePublisher.publishUpsert("glass_remnant", saved.getId().toString(), 1);
        return toResponse(saved);
    }

    @Transactional
    public List<RemnantResponse> batchCreateFromCutting(BatchCreateRemnantsRequest req) {
        if (req.offcuts() == null || req.offcuts().isEmpty()) {
            throw new BusinessRuleException("At least one usable offcut dimension is required");
        }
        List<RemnantResponse> created = new ArrayList<>();
        for (RemnantDimensionInput offcut : req.offcuts()) {
            CreateRemnantRequest single = new CreateRemnantRequest(
                    req.parentMaterialId(),
                    req.glassType(),
                    req.thicknessMm(),
                    offcut.widthMm(),
                    offcut.heightMm(),
                    req.sourcePatternId(),
                    req.sourceJobCardId(),
                    offcut.sourceSheetIndex(),
                    null,
                    req.rackCode(),
                    req.location(),
                    null,
                    req.unitCostPerM2(),
                    offcut.notes(),
                    req.autoRegister()
            );
            created.add(createRemnant(single));
        }
        return created;
    }

    @Transactional
    public RemnantResponse registerToStock(UUID remnantId, RegisterRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity = remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        if (entity.getStatus() != GlassRemnantStatus.IDENTIFIED && entity.getStatus() != GlassRemnantStatus.REGISTERED) {
            throw new BusinessRuleException("Only IDENTIFIED or REGISTERED remnants can be placed into rack stock");
        }
        String prev = entity.getStatus().name();
        entity.setWarehouseId(req.warehouseId());
        entity.setRackCode(req.rackCode().trim().toUpperCase());
        if (req.location() != null && !req.location().isBlank()) {
            entity.setLocation(req.location().trim());
        }
        if (req.batchNo() != null && !req.batchNo().isBlank()) {
            entity.setBatchNo(req.batchNo().trim());
        }
        entity.setStatus(GlassRemnantStatus.REGISTERED);
        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);

        incrementRackOccupancy(tenantId, saved.getRackCode(), BigDecimal.ONE);
        if (!GlassRemnantStatus.REGISTERED.name().equals(prev)) {
            recordLedgerMovement(saved, MovementType.RETURN, "Registered glass remnant " + saved.getRemnantCode());
        }
        recordEvent(saved, "REGISTERED", prev, saved.getStatus().name(), saved.getRackCode(), req.notes());
        return toResponse(saved);
    }

    @Transactional
    public RemnantResponse reserve(UUID remnantId, ReserveRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity = remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        if (entity.getStatus() != GlassRemnantStatus.REGISTERED) {
            throw new BusinessRuleException("Remnant must be REGISTERED in stock before reservation (current: " + entity.getStatus() + ")");
        }
        entity.setStatus(GlassRemnantStatus.RESERVED);
        entity.setReservedForOrderId(req.orderId());
        entity.setReservedForJobId(req.jobCardId());
        entity.setReservedBy(actor());
        entity.setReservedAt(Instant.now());
        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);

        String ref = req.jobCardId() != null ? req.jobCardId().toString() : (req.orderId() != null ? req.orderId().toString() : null);
        recordEvent(saved, "RESERVED", GlassRemnantStatus.REGISTERED.name(), GlassRemnantStatus.RESERVED.name(), ref, req.notes());
        return toResponse(saved);
    }

    @Transactional
    public RemnantResponse releaseReservation(UUID remnantId, String notes) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity = remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        if (entity.getStatus() != GlassRemnantStatus.RESERVED) {
            throw new BusinessRuleException("Only RESERVED remnants can be released back to stock");
        }
        entity.setStatus(GlassRemnantStatus.REGISTERED);
        entity.setReservedForOrderId(null);
        entity.setReservedForJobId(null);
        entity.setReservedBy(null);
        entity.setReservedAt(null);
        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);

        recordEvent(saved, "RELEASED", GlassRemnantStatus.RESERVED.name(), GlassRemnantStatus.REGISTERED.name(), saved.getRackCode(), notes);
        return toResponse(saved);
    }

    @Transactional
    public RemnantResponse markReused(UUID remnantId, ReuseRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity = remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        if (entity.getStatus() != GlassRemnantStatus.REGISTERED && entity.getStatus() != GlassRemnantStatus.RESERVED) {
            throw new BusinessRuleException("Only REGISTERED or RESERVED remnants can be reused (current: " + entity.getStatus() + ")");
        }
        String prev = entity.getStatus().name();
        BigDecimal usedArea = req.usedAreaM2() != null && req.usedAreaM2().compareTo(BigDecimal.ZERO) > 0
                ? req.usedAreaM2().min(entity.getAreaM2())
                : entity.getAreaM2();

        entity.setStatus(GlassRemnantStatus.REUSED);
        entity.setReusedInOrderId(req.orderId() != null ? req.orderId() : entity.getReservedForOrderId());
        entity.setReusedInJobId(req.jobCardId() != null ? req.jobCardId() : entity.getReservedForJobId());
        entity.setReusedAreaM2(usedArea);
        entity.setReusedAt(Instant.now());
        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);

        incrementRackOccupancy(tenantId, saved.getRackCode(), BigDecimal.ONE.negate());
        recordLedgerMovement(saved, MovementType.ISSUE, "Reused glass remnant " + saved.getRemnantCode());
        recordEvent(saved, "REUSED", prev, GlassRemnantStatus.REUSED.name(),
                saved.getReusedInJobId() != null ? saved.getReusedInJobId().toString() : saved.getRemnantCode(), req.notes());
        return toResponse(saved);
    }

    @Transactional
    public RemnantResponse scrap(UUID remnantId, ScrapRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        GlassRemnantEntity entity = remnantRepository.findByIdAndTenantId(remnantId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Glass remnant not found"));
        if (entity.getStatus() == GlassRemnantStatus.REUSED || entity.getStatus() == GlassRemnantStatus.SCRAPPED) {
            throw new BusinessRuleException("Remnant is already finalized (" + entity.getStatus() + ")");
        }
        String prev = entity.getStatus().name();
        entity.setStatus(GlassRemnantStatus.SCRAPPED);
        entity.setScrappedReason(req.reason().trim());
        GlassRemnantEntity saved = remnantRepository.saveAndFlush(entity);

        if (GlassRemnantStatus.REGISTERED.name().equals(prev) || GlassRemnantStatus.RESERVED.name().equals(prev)) {
            incrementRackOccupancy(tenantId, saved.getRackCode(), BigDecimal.ONE.negate());
            recordLedgerMovement(saved, MovementType.SCRAP, "Scrapped remnant " + saved.getRemnantCode() + ": " + req.reason());
        }
        recordEvent(saved, "SCRAPPED", prev, GlassRemnantStatus.SCRAPPED.name(), saved.getRemnantCode(), req.reason());
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<RemnantMatchResult> matchAvailableRemnants(MatchRemnantRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<GlassRemnantEntity> candidates = req.thicknessMm() != null
                ? remnantRepository.findByTenantIdAndStatusAndThicknessMmOrderByAreaM2Asc(
                        tenantId, GlassRemnantStatus.REGISTERED, req.thicknessMm())
                : remnantRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, GlassRemnantStatus.REGISTERED);

        BigDecimal reqWidth = req.requiredWidthMm() != null ? req.requiredWidthMm() : BigDecimal.ZERO;
        BigDecimal reqHeight = req.requiredHeightMm() != null ? req.requiredHeightMm() : BigDecimal.ZERO;
        BigDecimal reqArea = reqWidth.multiply(reqHeight)
                .divide(BigDecimal.valueOf(1_000_000L), 4, RoundingMode.HALF_UP);

        List<RemnantMatchResult> matches = new ArrayList<>();
        for (GlassRemnantEntity r : candidates) {
            if (req.glassType() != null && !req.glassType().isBlank()
                    && !r.getGlassType().toLowerCase().contains(req.glassType().trim().toLowerCase())) {
                continue;
            }
            boolean fitsDirect = r.getWidthMm().compareTo(reqWidth) >= 0
                    && r.getHeightMm().compareTo(reqHeight) >= 0;
            boolean fitsRotated = req.allowRotation()
                    && r.getWidthMm().compareTo(reqHeight) >= 0
                    && r.getHeightMm().compareTo(reqWidth) >= 0;
            if (!fitsDirect && !fitsRotated) continue;

            BigDecimal waste = r.getAreaM2().subtract(reqArea).max(BigDecimal.ZERO).setScale(4, RoundingMode.HALF_UP);
            BigDecimal utilPct = r.getAreaM2().compareTo(BigDecimal.ZERO) > 0
                    ? reqArea.multiply(BigDecimal.valueOf(100)).divide(r.getAreaM2(), 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            matches.add(new RemnantMatchResult(toResponse(r), !fitsDirect && fitsRotated, waste, utilPct));
        }

        matches.sort(Comparator.comparing(RemnantMatchResult::wasteAreaM2));
        return matches;
    }

    @Transactional(readOnly = true)
    public RemnantYieldReport getYieldReport() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<GlassRemnantEntity> all = remnantRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);

        long identified = 0, registered = 0, reserved = 0, reused = 0, scrapped = 0;
        BigDecimal totalArea = BigDecimal.ZERO;
        BigDecimal availableArea = BigDecimal.ZERO;
        BigDecimal reservedArea = BigDecimal.ZERO;
        BigDecimal reusedArea = BigDecimal.ZERO;
        BigDecimal scrappedArea = BigDecimal.ZERO;
        BigDecimal availableValue = BigDecimal.ZERO;
        BigDecimal recoveredValue = BigDecimal.ZERO;

        Map<String, List<GlassRemnantEntity>> grouped = new LinkedHashMap<>();

        for (GlassRemnantEntity r : all) {
            BigDecimal area = r.getAreaM2() != null ? r.getAreaM2() : BigDecimal.ZERO;
            BigDecimal val = r.getEstimatedValue() != null ? r.getEstimatedValue() : BigDecimal.ZERO;
            totalArea = totalArea.add(area);
            switch (r.getStatus()) {
                case IDENTIFIED -> identified++;
                case REGISTERED -> {
                    registered++;
                    availableArea = availableArea.add(area);
                    availableValue = availableValue.add(val);
                }
                case RESERVED -> {
                    reserved++;
                    reservedArea = reservedArea.add(area);
                    availableValue = availableValue.add(val);
                }
                case REUSED -> {
                    reused++;
                    BigDecimal actualReused = r.getReusedAreaM2() != null ? r.getReusedAreaM2() : area;
                    reusedArea = reusedArea.add(actualReused);
                    recoveredValue = recoveredValue.add(actualReused.multiply(r.getUnitCostPerM2()).setScale(2, RoundingMode.HALF_UP));
                }
                case SCRAPPED -> {
                    scrapped++;
                    scrappedArea = scrappedArea.add(area);
                }
            }
            String key = r.getGlassType() + "|" + r.getThicknessMm().stripTrailingZeros().toPlainString();
            grouped.computeIfAbsent(key, k -> new ArrayList<>()).add(r);
        }

        BigDecimal reuseYieldPct = totalArea.compareTo(BigDecimal.ZERO) > 0
                ? reusedArea.multiply(BigDecimal.valueOf(100)).divide(totalArea, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        List<SpecYieldBreakdown> breakdowns = new ArrayList<>();
        for (List<GlassRemnantEntity> list : grouped.values()) {
            GlassRemnantEntity sample = list.get(0);
            long av = list.stream().filter(x -> x.getStatus() == GlassRemnantStatus.REGISTERED).count();
            long rs = list.stream().filter(x -> x.getStatus() == GlassRemnantStatus.RESERVED).count();
            long ru = list.stream().filter(x -> x.getStatus() == GlassRemnantStatus.REUSED).count();
            long sc = list.stream().filter(x -> x.getStatus() == GlassRemnantStatus.SCRAPPED).count();
            BigDecimal specTotal = list.stream().map(GlassRemnantEntity::getAreaM2).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal specReused = list.stream()
                    .filter(x -> x.getStatus() == GlassRemnantStatus.REUSED)
                    .map(x -> x.getReusedAreaM2() != null ? x.getReusedAreaM2() : x.getAreaM2())
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal specAvail = list.stream()
                    .filter(x -> x.getStatus() == GlassRemnantStatus.REGISTERED)
                    .map(GlassRemnantEntity::getAreaM2)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal specRate = specTotal.compareTo(BigDecimal.ZERO) > 0
                    ? specReused.multiply(BigDecimal.valueOf(100)).divide(specTotal, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            BigDecimal specRecovered = list.stream()
                    .filter(x -> x.getStatus() == GlassRemnantStatus.REUSED)
                    .map(x -> (x.getReusedAreaM2() != null ? x.getReusedAreaM2() : x.getAreaM2())
                            .multiply(x.getUnitCostPerM2()).setScale(2, RoundingMode.HALF_UP))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            breakdowns.add(new SpecYieldBreakdown(
                    sample.getGlassType(),
                    sample.getThicknessMm(),
                    list.size(),
                    av,
                    rs,
                    ru,
                    sc,
                    specTotal,
                    specReused,
                    specAvail,
                    specRate,
                    specRecovered
            ));
        }

        return new RemnantYieldReport(
                all.size(),
                identified,
                registered,
                reserved,
                reused,
                scrapped,
                totalArea,
                availableArea,
                reservedArea,
                reusedArea,
                scrappedArea,
                reuseYieldPct,
                availableValue,
                recoveredValue,
                breakdowns
        );
    }

    private void incrementRackOccupancy(UUID tenantId, String rackCode, BigDecimal delta) {
        if (rackCode == null || rackCode.isBlank()) return;
        rackRepository.findByTenantIdOrderByRackCodeAsc(tenantId).stream()
                .filter(r -> rackCode.equalsIgnoreCase(r.getRackCode()))
                .findFirst()
                .ifPresent(rack -> {
                    BigDecimal next = rack.getCurrentQty().add(delta).max(BigDecimal.ZERO);
                    rack.setCurrentQty(next);
                    rackRepository.save(rack);
                });
    }

    private void recordLedgerMovement(GlassRemnantEntity remnant, MovementType type, String notes) {
        if (remnant.getParentMaterialId() == null) return;
        RawMaterialMovementEntity mv = new RawMaterialMovementEntity();
        mv.setMaterialId(remnant.getParentMaterialId());
        mv.setMovementType(type);
        mv.setQuantity(remnant.getAreaM2());
        mv.setUnitCost(remnant.getUnitCostPerM2());
        mv.setReferenceType("GLASS_REMNANT");
        mv.setReferenceId(remnant.getId());
        mv.setReferenceNo(remnant.getRemnantCode());
        mv.setToLocation(type == MovementType.RETURN ? remnant.getLocation() : null);
        mv.setFromLocation(type != MovementType.RETURN ? remnant.getLocation() : null);
        mv.setNotes(notes);
        movementRepository.save(mv);
    }

    private void recordEvent(GlassRemnantEntity remnant, String eventType, String fromStatus, String toStatus, String refNo, String notes) {
        GlassRemnantEventEntity ev = new GlassRemnantEventEntity();
        ev.setTenantId(remnant.getTenantId());
        ev.setRemnantId(remnant.getId());
        ev.setEventType(eventType);
        ev.setFromStatus(fromStatus);
        ev.setToStatus(toStatus);
        ev.setActorUsername(actor());
        ev.setReferenceNo(refNo);
        ev.setNotes(notes);
        eventRepository.save(ev);
    }

    private RemnantResponse toResponse(GlassRemnantEntity e) {
        return new RemnantResponse(
                e.getId(),
                e.getRemnantCode(),
                e.getQrPayload(),
                e.getParentMaterialId(),
                e.getGlassType(),
                e.getThicknessMm(),
                e.getWidthMm(),
                e.getHeightMm(),
                e.getAreaM2(),
                e.getStatus().name(),
                e.getSourcePatternId(),
                e.getSourceJobCardId(),
                e.getSourceSheetIndex(),
                e.getWarehouseId(),
                e.getRackCode(),
                e.getLocation(),
                e.getBatchNo(),
                e.getReservedForOrderId(),
                e.getReservedForJobId(),
                e.getReservedBy(),
                e.getReservedAt(),
                e.getReusedInOrderId(),
                e.getReusedInJobId(),
                e.getReusedAreaM2(),
                e.getReusedAt(),
                e.getScrappedReason(),
                e.getUnitCostPerM2(),
                e.getEstimatedValue(),
                e.getNotes(),
                e.getCreatedBy(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
