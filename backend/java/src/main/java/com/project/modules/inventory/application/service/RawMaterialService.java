package com.project.modules.inventory.application.service;

import com.project.modules.glassengineering.domain.model.GlassCuttingPatternEntity;
import com.project.modules.glassengineering.domain.model.GlassCuttingPatternPartEntity;
import com.project.modules.glassengineering.infrastructure.repository.GlassCuttingPatternRepository;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.inventory.domain.model.MaterialType;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.inventory.domain.model.RawMaterialEntity;
import com.project.modules.inventory.domain.model.RawMaterialMovementEntity;
import com.project.modules.inventory.domain.model.RawMaterialStockEntity;
import com.project.modules.inventory.domain.model.UnitOfMeasure;
import com.project.modules.inventory.infrastructure.repository.RawMaterialMovementRepository;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.inventory.infrastructure.repository.RawMaterialStockRepository;

import com.project.modules.inventory.application.dto.RawMaterialDtos.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.data.domain.PageRequest;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class RawMaterialService {

    private final RawMaterialRepository materialRepository;
    private final RawMaterialStockRepository stockRepository;
    private final RawMaterialMovementRepository movementRepository;
    private final GlassCuttingPatternRepository patternRepository;
    private final UserRepository userRepository;
    private final SyncChangePublisher syncChangePublisher;
    private final com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort;

    public RawMaterialService(
            RawMaterialRepository materialRepository,
            RawMaterialStockRepository stockRepository,
            RawMaterialMovementRepository movementRepository,
            GlassCuttingPatternRepository patternRepository,
            UserRepository userRepository,
            SyncChangePublisher syncChangePublisher,
            org.springframework.beans.factory.ObjectProvider<com.project.modules.subscriptionmanagement.api.EntitlementPort> entitlementPortProvider
    ) {
        this.materialRepository = materialRepository;
        this.stockRepository = stockRepository;
        this.movementRepository = movementRepository;
        this.patternRepository = patternRepository;
        this.userRepository = userRepository;
        this.syncChangePublisher = syncChangePublisher;
        this.entitlementPort = entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null;
    }

    @Transactional
    public RawMaterialResponse createMaterial(RawMaterialCreate req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (materialRepository.findByTenantIdAndCode(tenantId, req.code()).isPresent()) {
            throw new BusinessRuleException("Material code already exists");
        }
        if (entitlementPort != null) {
            entitlementPort.consumeQuota(tenantId, "INVENTORY_SKUS",
                    "inventory-sku:" + req.code(), "INVENTORY_SKU");
        }
        RawMaterialEntity entity = new RawMaterialEntity();
        entity.setTenantId(tenantId);
        entity.setCode(req.code());
        entity.setName(req.name());
        entity.setMaterialType(MaterialType.valueOf(req.materialType()));
        entity.setUnitOfMeasure(UnitOfMeasure.valueOf(req.unitOfMeasure()));
        entity.setThicknessMm(req.thicknessMm());
        entity.setWidthMm(req.widthMm());
        entity.setHeightMm(req.heightMm());
        entity.setColor(req.color());
        entity.setSpecification(req.specification());
        entity.setMinStockLevel(orZero(req.minStockLevel()));
        entity.setReorderLevel(orZero(req.reorderLevel()));
        entity.setReorderQuantity(orZero(req.reorderQuantity()));
        entity.setUnitCost(orZero(req.unitCost()));
        entity.setCurrency(req.currency() != null ? req.currency() : "AED");
        entity.setActive(req.active() == null || req.active());

        RawMaterialEntity saved = materialRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("raw_material", saved.getId().toString(), saved.getVersion());
        return toMaterialResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<RawMaterialResponse> listMaterials(String materialType, Boolean active, String search) {
        final MaterialType typeEnum = (materialType != null && !materialType.isBlank())
                ? MaterialType.valueOf(materialType.trim().toUpperCase())
                : null;
        final String cleanSearch = (search != null && !search.isBlank()) ? search.trim().toLowerCase() : null;
        final UUID tenantId = TenantContext.currentOrDefault();
        Specification<RawMaterialEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("tenantId"), tenantId));
            predicates.add(cb.isNull(root.get("deletedAt")));
            if (typeEnum != null) {
                predicates.add(cb.equal(root.get("materialType"), typeEnum));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (cleanSearch != null) {
                String pattern = "%" + cleanSearch + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("code")), pattern),
                        cb.like(cb.lower(root.get("name")), pattern)
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return materialRepository.findAll(spec, Sort.by(Sort.Direction.ASC, "code")).stream()
                .map(this::toMaterialResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public RawMaterialResponse getMaterial(UUID id) {
        RawMaterialEntity entity = materialRepository.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .filter(m -> m.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        return toMaterialResponse(entity);
    }

    @Transactional
    public RawMaterialResponse updateMaterial(UUID id, RawMaterialUpdate req) {
        RawMaterialEntity entity = materialRepository.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .filter(m -> m.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        if (req.name() != null) entity.setName(req.name());
        if (req.thicknessMm() != null) entity.setThicknessMm(req.thicknessMm());
        if (req.widthMm() != null) entity.setWidthMm(req.widthMm());
        if (req.heightMm() != null) entity.setHeightMm(req.heightMm());
        if (req.color() != null) entity.setColor(req.color());
        if (req.specification() != null) entity.setSpecification(req.specification());
        if (req.minStockLevel() != null) entity.setMinStockLevel(req.minStockLevel());
        if (req.reorderLevel() != null) entity.setReorderLevel(req.reorderLevel());
        if (req.reorderQuantity() != null) entity.setReorderQuantity(req.reorderQuantity());
        if (req.unitCost() != null) entity.setUnitCost(req.unitCost());
        if (req.currency() != null) entity.setCurrency(req.currency());
        if (req.active() != null) entity.setActive(req.active());

        RawMaterialEntity saved = materialRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("raw_material", saved.getId().toString(), saved.getVersion());
        return toMaterialResponse(saved);
    }

    @Transactional
    public void deleteMaterial(UUID id) {
        RawMaterialEntity entity = materialRepository.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .filter(m -> m.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        if (stockRepository.countByMaterialId(id) > 0 || movementRepository.countByMaterialId(id) > 0) {
            throw new BusinessRuleException("Cannot delete material with existing stock or movements. Deactivate instead.");
        }
        entity.setDeletedAt(Instant.now());
        entity.setActive(false);
        RawMaterialEntity saved = materialRepository.saveAndFlush(entity);
        syncChangePublisher.publishDelete("raw_material", saved.getId().toString(), saved.getVersion());
    }

    @Transactional(readOnly = true)
    public List<RawMaterialStockResponse> getMaterialStock(UUID materialId, String location) {
        RawMaterialEntity material = materialRepository.findByIdAndTenantId(materialId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        List<RawMaterialStockEntity> entries = (location != null && !location.isBlank())
                ? stockRepository.findByMaterialIdAndLocation(materialId, location)
                : stockRepository.findByMaterialId(materialId);
        return entries.stream().map(e -> toStockResponse(e, material)).toList();
    }

    @Transactional
    public RawMaterialStockResponse createStockEntry(UUID materialId, RawMaterialStockCreate req) {
        RawMaterialEntity material = materialRepository.findByIdAndTenantId(materialId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        String loc = req.location() != null && !req.location().isBlank() ? req.location() : "MAIN";
        if (stockRepository.findByMaterialIdAndLocationAndBatchNo(materialId, loc, req.batchNo()).isPresent()) {
            throw new BusinessRuleException("Stock entry for this material, location, and batch already exists");
        }
        BigDecimal onHand = orZero(req.quantityOnHand());
        BigDecimal reserved = orZero(req.quantityReserved());
        RawMaterialStockEntity stock = new RawMaterialStockEntity();
        stock.setMaterialId(materialId);
        stock.setLocation(loc);
        stock.setBatchNo(req.batchNo());
        stock.setQuantityOnHand(onHand);
        stock.setQuantityReserved(reserved);
        stock.setQuantityAvailable(onHand.subtract(reserved));
        stock.setUnitCost(orZero(req.unitCost()));
        stock.setExpiryDate(req.expiryDate());

        RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
        syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
        return toStockResponse(saved, material);
    }

    @Transactional
    public RawMaterialStockResponse updateStockEntry(UUID stockId, RawMaterialStockUpdate req) {
        RawMaterialStockEntity stock = stockRepository.findById(stockId)
                .orElseThrow(() -> new ResourceNotFoundException("Stock entry not found"));
        RawMaterialEntity material = materialRepository.findByIdAndTenantId(stock.getMaterialId(), TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Stock entry not found"));
        if (req.expectedVersion() != null && !req.expectedVersion().equals(stock.getVersion())) {
            throw new com.project.modules.platformsettings.domain.exception.ConflictException(
                    "Stock entry version conflict (expected " + req.expectedVersion() + ", current " + stock.getVersion() + ")");
        }
        if (req.quantityOnHand() != null) stock.setQuantityOnHand(req.quantityOnHand());
        if (req.quantityReserved() != null) stock.setQuantityReserved(req.quantityReserved());
        if (req.unitCost() != null) stock.setUnitCost(req.unitCost());
        if (req.expiryDate() != null) stock.setExpiryDate(req.expiryDate());
        stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));

        RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
        syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
        return toStockResponse(saved, material);
    }

    @Transactional
    public RawMaterialMovementResponse createMovement(RawMaterialMovementCreate req, UUID userId) {
        RawMaterialEntity material = materialRepository.findByIdAndTenantId(req.materialId(), TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        if (req.stockEntryId() != null) {
            RawMaterialStockEntity se = stockRepository.findById(req.stockEntryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Stock entry not found"));
            if (!se.getMaterialId().equals(req.materialId())) {
                throw new BusinessRuleException("Stock entry does not belong to this material");
            }
        }

        MovementType type = MovementType.valueOf(req.movementType().toUpperCase());
        applyStockMovement(type, req);

        RawMaterialMovementEntity movement = new RawMaterialMovementEntity();
        movement.setMaterialId(req.materialId());
        movement.setStockEntryId(req.stockEntryId());
        movement.setMovementType(type);
        movement.setQuantity(req.quantity());
        movement.setUnitCost(req.unitCost());
        movement.setReferenceType(req.referenceType());
        movement.setReferenceId(req.referenceId());
        movement.setReferenceNo(req.referenceNo());
        movement.setFromLocation(req.fromLocation());
        movement.setToLocation(req.toLocation());
        movement.setPerformedBy(userId);
        movement.setNotes(req.notes());
        RawMaterialMovementEntity saved = movementRepository.saveAndFlush(movement);

        UserEntity performer = userId != null ? userRepository.findById(userId).orElse(null) : null;
        return new RawMaterialMovementResponse(
                saved.getId(),
                saved.getMaterialId(),
                saved.getStockEntryId(),
                saved.getMovementType().name(),
                saved.getQuantity(),
                saved.getUnitCost(),
                saved.getReferenceType(),
                saved.getReferenceId(),
                saved.getReferenceNo(),
                saved.getFromLocation(),
                saved.getToLocation(),
                saved.getPerformedBy(),
                performer != null ? performer.getFullName() : null,
                saved.getCreatedAt(),
                material.getCode(),
                saved.getNotes()
        );
    }

    private void applyStockMovement(MovementType type, RawMaterialMovementCreate req) {
        String toLoc = req.toLocation() != null && !req.toLocation().isBlank() ? req.toLocation() : "MAIN";
        String fromLoc = req.fromLocation() != null && !req.fromLocation().isBlank() ? req.fromLocation() : "MAIN";

        switch (type) {
            case RECEIPT, RETURN -> {
                RawMaterialStockEntity stock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), toLoc, req.batchNo())
                        .orElseGet(() -> {
                            RawMaterialStockEntity s = new RawMaterialStockEntity();
                            s.setMaterialId(req.materialId());
                            s.setLocation(toLoc);
                            s.setBatchNo(req.batchNo());
                            s.setUnitCost(orZero(req.unitCost()));
                            return s;
                        });
                stock.setQuantityOnHand(stock.getQuantityOnHand().add(req.quantity()));
                stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
                if (req.unitCost() != null) stock.setUnitCost(req.unitCost());
                RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
                syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
            }
            case ISSUE, SCRAP -> {
                RawMaterialStockEntity stock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), fromLoc, req.batchNo())
                        .orElseThrow(() -> new BusinessRuleException("No stock available for this material at specified location"));
                if (stock.getQuantityAvailable().compareTo(req.quantity()) < 0) {
                    throw new BusinessRuleException("Insufficient stock. Available: " + stock.getQuantityAvailable());
                }
                stock.setQuantityOnHand(stock.getQuantityOnHand().subtract(req.quantity()));
                stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
                RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
                syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
            }
            case RESERVE -> {
                RawMaterialStockEntity stock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), fromLoc, req.batchNo())
                        .orElseThrow(() -> new BusinessRuleException("No stock available to reserve"));
                if (stock.getQuantityAvailable().compareTo(req.quantity()) < 0) {
                    throw new BusinessRuleException("Insufficient available stock. Available: " + stock.getQuantityAvailable());
                }
                stock.setQuantityReserved(stock.getQuantityReserved().add(req.quantity()));
                stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
                RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
                syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
            }
            case RELEASE -> {
                RawMaterialStockEntity stock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), fromLoc, req.batchNo())
                        .orElseThrow(() -> new BusinessRuleException("No stock reservation found"));
                if (stock.getQuantityReserved().compareTo(req.quantity()) < 0) {
                    throw new BusinessRuleException("Cannot release more than reserved. Reserved: " + stock.getQuantityReserved());
                }
                stock.setQuantityReserved(stock.getQuantityReserved().subtract(req.quantity()));
                stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
                RawMaterialStockEntity saved = stockRepository.saveAndFlush(stock);
                syncChangePublisher.publishUpsert("raw_material_stock", saved.getId().toString(), saved.getVersion());
            }
            case TRANSFER -> {
                RawMaterialStockEntity fromStock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), fromLoc, req.batchNo())
                        .orElseThrow(() -> new BusinessRuleException("No stock at source location"));
                if (fromStock.getQuantityAvailable().compareTo(req.quantity()) < 0) {
                    throw new BusinessRuleException("Insufficient stock at source. Available: " + fromStock.getQuantityAvailable());
                }
                fromStock.setQuantityOnHand(fromStock.getQuantityOnHand().subtract(req.quantity()));
                fromStock.setQuantityAvailable(fromStock.getQuantityOnHand().subtract(fromStock.getQuantityReserved()));
                stockRepository.saveAndFlush(fromStock);

                RawMaterialStockEntity toStock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), toLoc, req.batchNo())
                        .orElseGet(() -> {
                            RawMaterialStockEntity s = new RawMaterialStockEntity();
                            s.setMaterialId(req.materialId());
                            s.setLocation(toLoc);
                            s.setBatchNo(req.batchNo());
                            s.setUnitCost(fromStock.getUnitCost());
                            return s;
                        });
                toStock.setQuantityOnHand(toStock.getQuantityOnHand().add(req.quantity()));
                toStock.setQuantityAvailable(toStock.getQuantityOnHand().subtract(toStock.getQuantityReserved()));
                stockRepository.saveAndFlush(toStock);
            }
            case ADJUSTMENT -> {
                RawMaterialStockEntity stock = stockRepository
                        .findByMaterialIdAndLocationAndBatchNo(req.materialId(), fromLoc, req.batchNo())
                        .orElseThrow(() -> new BusinessRuleException("No stock entry found for adjustment"));
                stock.setQuantityOnHand(req.quantity());
                stock.setQuantityAvailable(stock.getQuantityOnHand().subtract(stock.getQuantityReserved()));
                stockRepository.saveAndFlush(stock);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<RawMaterialMovementResponse> getMovements(UUID materialId, String movementType, int limit) {
        RawMaterialEntity material = materialRepository.findByIdAndTenantId(materialId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Material not found"));
        int safeLimit = Math.min(Math.max(1, limit), 1000);
        List<RawMaterialMovementEntity> rows = (movementType != null && !movementType.isBlank())
                ? movementRepository.findByMaterialIdAndMovementTypeOrderByCreatedAtDesc(
                        materialId, MovementType.valueOf(movementType.trim().toUpperCase()), PageRequest.of(0, safeLimit))
                : movementRepository.findByMaterialIdOrderByCreatedAtDesc(materialId, PageRequest.of(0, safeLimit));

        return rows.stream().map(m -> {
            UserEntity performer = m.getPerformedBy() != null ? userRepository.findById(m.getPerformedBy()).orElse(null) : null;
            return new RawMaterialMovementResponse(
                    m.getId(), m.getMaterialId(), m.getStockEntryId(), m.getMovementType().name(),
                    m.getQuantity(), m.getUnitCost(), m.getReferenceType(), m.getReferenceId(),
                    m.getReferenceNo(), m.getFromLocation(), m.getToLocation(), m.getPerformedBy(),
                    performer != null ? performer.getFullName() : null,
                    m.getCreatedAt(), material != null ? material.getCode() : null, m.getNotes()
            );
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<StockAvailabilityResponse> getAvailability(String materialType, boolean lowStockOnly) {
        List<RawMaterialEntity> materials = materialRepository.findByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByCodeAsc(TenantContext.currentOrDefault());
        if (materialType != null && !materialType.isBlank()) {
            MaterialType filter = MaterialType.valueOf(materialType.trim().toUpperCase());
            materials = materials.stream().filter(m -> m.getMaterialType() == filter).toList();
        }
        List<StockAvailabilityResponse> result = new ArrayList<>();
        for (RawMaterialEntity m : materials) {
            List<RawMaterialStockEntity> entries = stockRepository.findByMaterialId(m.getId());
            BigDecimal totalOnHand = entries.stream().map(RawMaterialStockEntity::getQuantityOnHand).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal totalReserved = entries.stream().map(RawMaterialStockEntity::getQuantityReserved).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal totalAvailable = totalOnHand.subtract(totalReserved);
            boolean lowStock = totalAvailable.compareTo(m.getReorderLevel()) <= 0;
            boolean reorderNeeded = totalAvailable.compareTo(m.getMinStockLevel()) <= 0;
            if (lowStockOnly && !lowStock && !reorderNeeded) continue;

            result.add(new StockAvailabilityResponse(
                    m.getId(), m.getCode(), m.getName(), totalOnHand, totalReserved, totalAvailable,
                    m.getUnitOfMeasure().name(), lowStock, reorderNeeded,
                    entries.stream().map(s -> toStockResponse(s, m)).toList()
            ));
        }
        return result;
    }

    @Transactional
    public CuttingPatternResponse createPattern(CuttingPatternCreate req, UUID userId) {
        GlassCuttingPatternEntity pattern = new GlassCuttingPatternEntity();
        pattern.setName(req.name());
        pattern.setDescription(req.description());
        pattern.setSheetWidthMm(req.sheetWidthMm());
        pattern.setSheetHeightMm(req.sheetHeightMm());
        pattern.setSheetThicknessMm(req.sheetThicknessMm());
        pattern.setGlassSpec(req.glassSpec());
        pattern.setCreatedBy(userId);
        if (req.parts() != null) {
            for (CuttingPatternPartCreate partReq : req.parts()) {
                GlassCuttingPatternPartEntity part = new GlassCuttingPatternPartEntity();
                part.setPattern(pattern);
                part.setPartName(partReq.partName());
                part.setWidthMm(partReq.widthMm());
                part.setHeightMm(partReq.heightMm());
                part.setQuantityPerPattern(partReq.quantityPerPattern() != null ? partReq.quantityPerPattern() : 1);
                part.setMaterialId(partReq.materialId());
                part.setSequence(partReq.sequence() != null ? partReq.sequence() : 0);
                pattern.getParts().add(part);
            }
        }
        return toPatternResponse(patternRepository.saveAndFlush(pattern));
    }

    @Transactional(readOnly = true)
    public List<CuttingPatternResponse> listPatterns(String search) {
        List<GlassCuttingPatternEntity> list = (search != null && !search.isBlank())
                ? patternRepository.findByNameContainingIgnoreCaseOrGlassSpecContainingIgnoreCaseOrderByNameAsc(search.trim(), search.trim())
                : patternRepository.findAllByOrderByNameAsc();
        return list.stream().map(this::toPatternResponse).toList();
    }

    @Transactional(readOnly = true)
    public CuttingPatternResponse getPattern(UUID id) {
        return toPatternResponse(patternRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cutting pattern not found")));
    }

    @Transactional
    public CuttingPatternResponse updatePattern(UUID id, CuttingPatternUpdate req) {
        GlassCuttingPatternEntity pattern = patternRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cutting pattern not found"));
        if (req.name() != null) pattern.setName(req.name());
        if (req.description() != null) pattern.setDescription(req.description());
        if (req.sheetWidthMm() != null) pattern.setSheetWidthMm(req.sheetWidthMm());
        if (req.sheetHeightMm() != null) pattern.setSheetHeightMm(req.sheetHeightMm());
        if (req.sheetThicknessMm() != null) pattern.setSheetThicknessMm(req.sheetThicknessMm());
        if (req.glassSpec() != null) pattern.setGlassSpec(req.glassSpec());
        return toPatternResponse(patternRepository.saveAndFlush(pattern));
    }

    @Transactional
    public void deletePattern(UUID id) {
        GlassCuttingPatternEntity pattern = patternRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cutting pattern not found"));
        patternRepository.delete(pattern);
    }

    private BigDecimal orZero(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private RawMaterialResponse toMaterialResponse(RawMaterialEntity e) {
        return new RawMaterialResponse(
                e.getId(), e.getCode(), e.getName(), e.getMaterialType().name(), e.getUnitOfMeasure().name(),
                e.getThicknessMm(), e.getWidthMm(), e.getHeightMm(), e.getColor(), e.getSpecification(),
                e.getMinStockLevel(), e.getReorderLevel(), e.getReorderQuantity(), e.getUnitCost(),
                e.getCurrency(), e.isActive(), e.getCreatedAt(), e.getUpdatedAt()
        );
    }

    private RawMaterialStockResponse toStockResponse(RawMaterialStockEntity e, RawMaterialEntity m) {
        return new RawMaterialStockResponse(
                e.getId(), e.getMaterialId(), e.getLocation(), e.getBatchNo(),
                e.getQuantityOnHand(), e.getQuantityReserved(), e.getQuantityAvailable(),
                e.getUnitCost(), e.getReceivedAt(), e.getExpiryDate(),
                m != null ? m.getCode() : null, m != null ? m.getName() : null
        );
    }

    private CuttingPatternResponse toPatternResponse(GlassCuttingPatternEntity p) {
        List<CuttingPatternPartResponse> parts = p.getParts().stream()
                .map(pt -> new CuttingPatternPartResponse(
                        pt.getId(), p.getId(), pt.getPartName(), pt.getWidthMm(),
                        pt.getHeightMm(), pt.getQuantityPerPattern(), pt.getMaterialId(), pt.getSequence()))
                .toList();
        return new CuttingPatternResponse(
                p.getId(), p.getName(), p.getDescription(), p.getSheetWidthMm(), p.getSheetHeightMm(),
                p.getSheetThicknessMm(), p.getGlassSpec(), p.getCreatedBy(), p.getCreatedAt(), p.getUpdatedAt(), parts
        );
    }
}
