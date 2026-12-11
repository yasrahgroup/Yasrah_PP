package com.project.modules.estimation.application.service;

import com.project.modules.estimation.application.dto.EstimationDtos.*;
import com.project.modules.estimation.domain.model.BoqItemEntity;
import com.project.modules.estimation.domain.model.BoqRecordEntity;
import com.project.modules.estimation.infrastructure.repository.BoqItemRepository;
import com.project.modules.estimation.infrastructure.repository.BoqRecordRepository;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class BoqService {
    public record BoqItemInput(
            Integer lineNo, String itemCode, String description, String glassType,
            BigDecimal thicknessMm, BigDecimal widthMm, BigDecimal heightMm,
            BigDecimal quantity, BigDecimal areaM2, BigDecimal wastagePercent,
            BigDecimal unitCost
    ) {}

    public record BoqCreateRequest(
            UUID projectId, UUID customerId, UUID estimationId, UUID quotationId,
            UUID designId, UUID designVersionId, String notes, List<BoqItemInput> items
    ) {}

    public record BoqApprovalRequest(String approvedBy) {}

    public record BoqDetail(BoqRecordEntity boq, List<BoqItemEntity> items) {}

    private final BoqRecordRepository boqRepository;
    private final BoqItemRepository itemRepository;

    public BoqService(BoqRecordRepository boqRepository, BoqItemRepository itemRepository) {
        this.boqRepository = boqRepository;
        this.itemRepository = itemRepository;
    }

    private String actor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null ? authentication.getName() : "system";
    }

    private String nextNo() {
        return "BOQ-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase();
    }

    public List<BoqRecordEntity> list(UUID projectId) {
        UUID tenantId = TenantContext.currentOrDefault();
        return projectId != null
                ? boqRepository.findByTenantIdAndProjectIdOrderByRevisionNoDesc(tenantId, projectId)
                : boqRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    public BoqDetail get(UUID boqId) {
        UUID tenantId = TenantContext.currentOrDefault();
        BoqRecordEntity boq = boqRepository.findByIdAndTenantId(boqId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("BOQ not found"));
        return new BoqDetail(boq, itemRepository.findByTenantIdAndBoqIdOrderByLineNoAsc(tenantId, boqId));
    }

    @Transactional
    public BoqDetail create(BoqCreateRequest request) {
        if (request.customerId() == null) {
            throw new IllegalArgumentException("customerId is required");
        }
        if (request.items() == null || request.items().isEmpty()) {
            throw new IllegalArgumentException("At least one BOQ item is required");
        }

        UUID tenantId = TenantContext.currentOrDefault();
        BoqRecordEntity boq = new BoqRecordEntity();
        boq.setTenantId(tenantId);
        boq.setBoqNo(nextNo());
        boq.setProjectId(request.projectId());
        boq.setCustomerId(request.customerId());
        boq.setEstimationId(request.estimationId());
        boq.setQuotationId(request.quotationId());
        boq.setDesignId(request.designId());
        boq.setDesignVersionId(request.designVersionId());
        boq.setRevisionNo(1);
        boq.setStatus("DRAFT");
        boq.setNotes(request.notes());
        boq.setCreatedBy(actor());

        BigDecimal totalArea = BigDecimal.ZERO;
        BigDecimal totalAmount = BigDecimal.ZERO;
        BoqRecordEntity saved = boqRepository.saveAndFlush(boq);
        int lineNo = 1;
        for (BoqItemInput input : request.items()) {
            BoqItemEntity item = new BoqItemEntity();
            item.setTenantId(tenantId);
            item.setBoqId(saved.getId());
            item.setLineNo(input.lineNo() != null ? input.lineNo() : lineNo++);
            item.setItemCode(input.itemCode());
            item.setDescription(input.description());
            item.setGlassType(input.glassType());
            item.setThicknessMm(input.thicknessMm());
            item.setWidthMm(input.widthMm());
            item.setHeightMm(input.heightMm());
            item.setQuantity(input.quantity() != null ? input.quantity() : BigDecimal.ONE);
            item.setAreaM2(input.areaM2() != null ? input.areaM2() : BigDecimal.ZERO);
            item.setWastagePercent(input.wastagePercent() != null ? input.wastagePercent() : BigDecimal.ZERO);
            item.setUnitCost(input.unitCost() != null ? input.unitCost() : BigDecimal.ZERO);
            item.setLineTotal(item.getQuantity().multiply(item.getUnitCost()));
            itemRepository.save(item);
            totalArea = totalArea.add(item.getAreaM2());
            totalAmount = totalAmount.add(item.getLineTotal());
        }
        saved.setTotalAreaM2(totalArea);
        saved.setTotalAmount(totalAmount);
        saved = boqRepository.save(saved);
        return new BoqDetail(saved, itemRepository.findByTenantIdAndBoqIdOrderByLineNoAsc(tenantId, saved.getId()));
    }

    @Transactional
    public BoqRecordEntity approve(UUID boqId, BoqApprovalRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        BoqRecordEntity boq = boqRepository.findByIdAndTenantId(boqId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("BOQ not found"));
        if (!"DRAFT".equals(boq.getStatus()) && !"SUBMITTED".equals(boq.getStatus())) {
            throw new IllegalArgumentException("Only draft or submitted BOQs can be approved");
        }
        boq.setStatus("APPROVED");
        boq.setApprovedBy(request.approvedBy() != null ? request.approvedBy() : actor());
        boq.setApprovedAt(Instant.now());
        return boqRepository.save(boq);
    }

    @Transactional
    public BoqDetail supersede(UUID boqId, String notes) {
        UUID tenantId = TenantContext.currentOrDefault();
        BoqDetail previousDetail = get(boqId);
        BoqRecordEntity previous = previousDetail.boq();
        if (!"APPROVED".equals(previous.getStatus())) {
            throw new IllegalArgumentException("Only approved BOQs can be superseded");
        }

        BoqRecordEntity replacement = new BoqRecordEntity();
        replacement.setTenantId(tenantId);
        replacement.setBoqNo(nextNo());
        replacement.setProjectId(previous.getProjectId());
        replacement.setCustomerId(previous.getCustomerId());
        replacement.setEstimationId(previous.getEstimationId());
        replacement.setQuotationId(previous.getQuotationId());
        replacement.setDesignId(previous.getDesignId());
        replacement.setDesignVersionId(previous.getDesignVersionId());
        replacement.setRevisionNo(previous.getRevisionNo() + 1);
        replacement.setStatus("DRAFT");
        replacement.setNotes(notes);
        replacement.setCreatedBy(actor());
        BoqRecordEntity saved = boqRepository.saveAndFlush(replacement);

        for (BoqItemEntity previousItem : previousDetail.items()) {
            BoqItemEntity item = new BoqItemEntity();
            item.setTenantId(tenantId);
            item.setBoqId(saved.getId());
            item.setLineNo(previousItem.getLineNo());
            item.setItemCode(previousItem.getItemCode());
            item.setDescription(previousItem.getDescription());
            item.setGlassType(previousItem.getGlassType());
            item.setThicknessMm(previousItem.getThicknessMm());
            item.setWidthMm(previousItem.getWidthMm());
            item.setHeightMm(previousItem.getHeightMm());
            item.setQuantity(previousItem.getQuantity());
            item.setAreaM2(previousItem.getAreaM2());
            item.setWastagePercent(previousItem.getWastagePercent());
            item.setUnitCost(previousItem.getUnitCost());
            item.setLineTotal(previousItem.getLineTotal());
            itemRepository.save(item);
        }
        previous.setStatus("SUPERSEDED");
        previous.setSupersededBy(saved.getId());
        boqRepository.save(previous);
        saved.setTotalAreaM2(previous.getTotalAreaM2());
        saved.setTotalAmount(previous.getTotalAmount());
        saved = boqRepository.save(saved);
        return new BoqDetail(saved, itemRepository.findByTenantIdAndBoqIdOrderByLineNoAsc(tenantId, saved.getId()));
    }

    public List<BoqRecordResponse> listDtos(UUID projectId) {
        return list(projectId).stream().map(this::toBoqDto).toList();
    }

    public BoqDetailResponse getDto(UUID boqId) {
        return toBoqDetailDto(get(boqId));
    }

    @Transactional
    public BoqDetailResponse createDto(BoqCreateRequest request) {
        return toBoqDetailDto(create(request));
    }

    @Transactional
    public BoqRecordResponse approveDto(UUID boqId, BoqApprovalRequest request) {
        return toBoqDto(approve(boqId, request));
    }

    @Transactional
    public BoqDetailResponse supersedeDto(UUID boqId, String notes) {
        return toBoqDetailDto(supersede(boqId, notes));
    }

    private BoqRecordResponse toBoqDto(BoqRecordEntity b) {
        return new BoqRecordResponse(
                b.getId(), b.getTenantId(), b.getBoqNo(), b.getProjectId(), b.getCustomerId(),
                b.getEstimationId(), b.getQuotationId(), b.getDesignId(), b.getDesignVersionId(),
                b.getRevisionNo(), b.getStatus(), b.getTotalAreaM2(), b.getTotalAmount(),
                b.getApprovedBy(), b.getApprovedAt(), b.getSupersededBy(), b.getNotes(),
                b.getCreatedBy(), b.getCreatedAt(), b.getUpdatedAt()
        );
    }

    private BoqItemResponse toBoqItemDto(BoqItemEntity i) {
        return new BoqItemResponse(
                i.getId(), i.getTenantId(), i.getBoqId(), i.getLineNo(), i.getItemCode(),
                i.getDescription(), i.getGlassType(), i.getThicknessMm(), i.getWidthMm(),
                i.getHeightMm(), i.getQuantity(), i.getAreaM2(), i.getWastagePercent(),
                i.getUnitCost(), i.getLineTotal(), i.getCreatedAt()
        );
    }

    private BoqDetailResponse toBoqDetailDto(BoqDetail detail) {
        return new BoqDetailResponse(
                toBoqDto(detail.boq()),
                detail.items().stream().map(this::toBoqItemDto).toList()
        );
    }
}
