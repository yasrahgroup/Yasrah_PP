package com.project.modules.glassengineering.application.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class MasterDataDtos {

    public record CustomerCreate(
            @NotBlank(message = "Customer name is required") String name,
            String code
    ) {}

    public record CustomerResponse(
            UUID id,
            String name,
            String code,
            Instant createdAt,
            Integer version
    ) {}

    public record ProjectCreate(
            @NotNull(message = "Customer ID is required") UUID customerId,
            @NotBlank(message = "Project name is required") String name,
            String code
    ) {}

    public record ProjectResponse(
            UUID id,
            UUID customerId,
            String name,
            String code,
            Instant createdAt,
            Integer version
    ) {}

    public record ProductCreate(
            @NotBlank(message = "Product code is required") String code,
            @NotBlank(message = "Product name is required") String name,
            @NotBlank(message = "Product type is required") String productType,
            @Min(1) Integer litesPerUnit,
            List<Map<String, Object>> routingStages
    ) {}

    public record ProductResponse(
            UUID id,
            String code,
            String name,
            String productType,
            Integer litesPerUnit,
            List<Map<String, Object>> routingStages,
            Instant createdAt,
            Integer version
    ) {}

    public record WorkCenterCreate(
            @NotBlank(message = "Work center code is required") String code,
            @NotBlank(message = "Work center name is required") String name,
            @NotBlank(message = "Stage is required") String stage,
            Boolean active
    ) {}

    public record WorkCenterResponse(
            UUID id,
            String code,
            String name,
            String stage,
            boolean active,
            Instant createdAt,
            Integer version
    ) {}
}
