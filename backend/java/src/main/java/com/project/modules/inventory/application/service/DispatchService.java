package com.project.modules.inventory.application.service;

import com.project.modules.inventory.domain.model.DispatchNoteEntity;
import com.project.modules.inventory.domain.model.DispatchNoteItemEntity;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteItemRepository;
import com.project.modules.inventory.infrastructure.repository.DispatchNoteRepository;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.Year;
import java.util.List;
import java.util.UUID;

@Service
public class DispatchService {

    public record DispatchItemRequest(
            UUID packingBatchId,
            UUID jobCardId,
            String rackNo,
            String description,
            Integer quantity,
            BigDecimal areaM2
    ) {}

    public record CreateDispatchNoteRequest(
            UUID customerId,
            UUID projectId,
            UUID salesOrderId,
            UUID jobCardId,
            String vehicleNo,
            String driverName,
            String driverPhone,
            String deliveryAddress,
            List<DispatchItemRequest> items
    ) {}

    public record UpdateDispatchStatusRequest(
            String status,
            String vehicleNo,
            String driverName,
            String driverPhone,
            String receivedBy,
            String podNotes
    ) {}

    public record DispatchNoteItemView(
            UUID id,
            UUID packingBatchId,
            UUID jobCardId,
            String rackNo,
            String description,
            int quantity,
            BigDecimal areaM2
    ) {}

    public record DispatchNoteView(
            UUID id,
            String dispatchNo,
            UUID customerId,
            UUID projectId,
            UUID salesOrderId,
            UUID jobCardId,
            String vehicleNo,
            String driverName,
            String driverPhone,
            String deliveryAddress,
            String status,
            int totalQty,
            BigDecimal totalAreaM2,
            Instant dispatchedAt,
            Instant deliveredAt,
            String receivedBy,
            String podNotes,
            Instant createdAt,
            List<DispatchNoteItemView> items
    ) {}

    private final DispatchNoteRepository dispatchNoteRepository;
    private final DispatchNoteItemRepository dispatchNoteItemRepository;

    public DispatchService(
            DispatchNoteRepository dispatchNoteRepository,
            DispatchNoteItemRepository dispatchNoteItemRepository
    ) {
        this.dispatchNoteRepository = dispatchNoteRepository;
        this.dispatchNoteItemRepository = dispatchNoteItemRepository;
    }

    @Transactional(readOnly = true)
    public List<DispatchNoteView> list(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<DispatchNoteEntity> notes = (status != null && !status.isBlank())
                ? dispatchNoteRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status.trim().toUpperCase())
                : dispatchNoteRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return notes.stream().map(this::toView).toList();
    }

    @Transactional(readOnly = true)
    public DispatchNoteView get(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        DispatchNoteEntity note = dispatchNoteRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch note not found"));
        return toView(note);
    }

    @Transactional
    public DispatchNoteView create(CreateDispatchNoteRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.items() == null || req.items().isEmpty()) {
            throw new BusinessRuleException("Dispatch note must contain at least one item");
        }

        DispatchNoteEntity note = new DispatchNoteEntity();
        note.setTenantId(tenantId);
        note.setDispatchNo("DN-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        note.setCustomerId(req.customerId());
        note.setProjectId(req.projectId());
        note.setSalesOrderId(req.salesOrderId());
        note.setJobCardId(req.jobCardId());
        note.setVehicleNo(req.vehicleNo());
        note.setDriverName(req.driverName());
        note.setDriverPhone(req.driverPhone());
        note.setDeliveryAddress(req.deliveryAddress());
        note.setStatus("DRAFT");
        note.setCreatedBy(actorId);

        int totalQty = 0;
        BigDecimal totalArea = BigDecimal.ZERO;
        for (DispatchItemRequest item : req.items()) {
            int qty = item.quantity() != null && item.quantity() > 0 ? item.quantity() : 1;
            BigDecimal area = item.areaM2() != null ? item.areaM2() : BigDecimal.ZERO;
            totalQty += qty;
            totalArea = totalArea.add(area);
        }
        note.setTotalQty(totalQty);
        note.setTotalAreaM2(totalArea);

        DispatchNoteEntity saved = dispatchNoteRepository.saveAndFlush(note);

        for (DispatchItemRequest item : req.items()) {
            DispatchNoteItemEntity line = new DispatchNoteItemEntity();
            line.setTenantId(tenantId);
            line.setDispatchNoteId(saved.getId());
            line.setPackingBatchId(item.packingBatchId());
            line.setJobCardId(item.jobCardId());
            line.setRackNo(item.rackNo());
            line.setDescription(item.description() != null ? item.description() : "Packed Glass Units");
            line.setQuantity(item.quantity() != null && item.quantity() > 0 ? item.quantity() : 1);
            line.setAreaM2(item.areaM2() != null ? item.areaM2() : BigDecimal.ZERO);
            dispatchNoteItemRepository.save(line);
        }
        dispatchNoteItemRepository.flush();
        return toView(saved);
    }

    @Transactional
    public DispatchNoteView updateStatus(UUID id, UpdateDispatchStatusRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        DispatchNoteEntity note = dispatchNoteRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch note not found"));

        String next = req.status() != null ? req.status().trim().toUpperCase() : note.getStatus();
        if (req.vehicleNo() != null) note.setVehicleNo(req.vehicleNo());
        if (req.driverName() != null) note.setDriverName(req.driverName());
        if (req.driverPhone() != null) note.setDriverPhone(req.driverPhone());
        if (req.receivedBy() != null) note.setReceivedBy(req.receivedBy());
        if (req.podNotes() != null) note.setPodNotes(req.podNotes());

        if ("DISPATCHED".equals(next) && note.getDispatchedAt() == null) {
            note.setDispatchedAt(Instant.now());
        }
        if ("DELIVERED".equals(next)) {
            if (note.getDispatchedAt() == null) note.setDispatchedAt(Instant.now());
            if (note.getDeliveredAt() == null) note.setDeliveredAt(Instant.now());
        }
        note.setStatus(next);

        return toView(dispatchNoteRepository.saveAndFlush(note));
    }

    private DispatchNoteView toView(DispatchNoteEntity e) {
        List<DispatchNoteItemView> items = dispatchNoteItemRepository.findByDispatchNoteIdOrderByCreatedAtAsc(e.getId())
                .stream()
                .map(i -> new DispatchNoteItemView(
                        i.getId(),
                        i.getPackingBatchId(),
                        i.getJobCardId(),
                        i.getRackNo(),
                        i.getDescription(),
                        i.getQuantity(),
                        i.getAreaM2()
                ))
                .toList();
        return new DispatchNoteView(
                e.getId(),
                e.getDispatchNo(),
                e.getCustomerId(),
                e.getProjectId(),
                e.getSalesOrderId(),
                e.getJobCardId(),
                e.getVehicleNo(),
                e.getDriverName(),
                e.getDriverPhone(),
                e.getDeliveryAddress(),
                e.getStatus(),
                e.getTotalQty(),
                e.getTotalAreaM2(),
                e.getDispatchedAt(),
                e.getDeliveredAt(),
                e.getReceivedBy(),
                e.getPodNotes(),
                e.getCreatedAt(),
                items
        );
    }
}
