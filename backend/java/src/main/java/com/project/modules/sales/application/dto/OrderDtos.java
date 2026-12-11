package com.project.modules.sales.application.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public class OrderDtos {

    public record ProductionOrderCreate(
            @NotNull(message = "Customer ID is required") UUID customerId,
            UUID projectId,
            @NotNull(message = "Product ID is required") UUID productId,
            @NotBlank(message = "Glass specification is required") String glassSpec,
            @NotNull @DecimalMin(value = "0.01", message = "Width must be greater than zero") BigDecimal widthMm,
            @NotNull @DecimalMin(value = "0.01", message = "Height must be greater than zero") BigDecimal heightMm,
            @NotNull @Min(value = 1, message = "Quantity must be greater than zero") Integer quantity,
            @NotNull(message = "Delivery date is required") LocalDate deliveryDate,
            String drawingRef,
            String instructions,
            @Min(1) Integer litesPerUnit,
            UUID designRevisionId
    ) {
        public ProductionOrderCreate(
                UUID customerId, UUID projectId, UUID productId, String glassSpec,
                BigDecimal widthMm, BigDecimal heightMm, Integer quantity,
                LocalDate deliveryDate, String drawingRef, String instructions, Integer litesPerUnit
        ) {
            this(customerId, projectId, productId, glassSpec, widthMm, heightMm, quantity,
                    deliveryDate, drawingRef, instructions, litesPerUnit, null);
        }
    }

    public record ProductionOrderUpdate(
            String glassSpec,
            @DecimalMin(value = "0.01") BigDecimal widthMm,
            @DecimalMin(value = "0.01") BigDecimal heightMm,
            @Min(1) Integer quantity,
            LocalDate deliveryDate,
            String drawingRef,
            String instructions,
            String status,
            Integer expectedVersion,
            UUID designRevisionId
    ) {
        public ProductionOrderUpdate(
                String glassSpec, BigDecimal widthMm, BigDecimal heightMm, Integer quantity,
                LocalDate deliveryDate, String drawingRef, String instructions, String status,
                Integer expectedVersion
        ) {
            this(glassSpec, widthMm, heightMm, quantity, deliveryDate, drawingRef, instructions,
                    status, expectedVersion, null);
        }
    }

    public record ProductionOrderResponse(
            UUID id,
            String orderNo,
            UUID customerId,
            UUID projectId,
            UUID productId,
            String glassSpec,
            BigDecimal widthMm,
            BigDecimal heightMm,
            Integer quantity,
            BigDecimal areaM2,
            LocalDate deliveryDate,
            String drawingRef,
            String instructions,
            String status,
            UUID createdBy,
            Instant createdAt,
            Integer version,
            String customerName,
            String projectName,
            String productName,
            String productCode,
            Integer litesPerUnit,
            String jobCardNo,
            UUID jobCardId,
            UUID designRevisionId
    ) {}

    public record ProductionOrderListResponse(
            List<ProductionOrderResponse> items,
            long total,
            int page,
            int pageSize,
            int totalPages
    ) {}
}
