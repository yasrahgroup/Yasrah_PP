package com.project.modules.production.application.dto;

import com.project.modules.inventory.application.dto.PackingDtos;
import com.project.modules.qualitymanagement.application.dto.QcDtos;
import com.project.modules.sales.application.dto.OrderDtos;

import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public class WorkflowDtos {

    public record WorkflowActionRequest(
            @NotBlank String actionType,
            String comment,
            Integer expectedVersion,
            Map<String, Object> payload
    ) {}

    public record WorkflowSummaryItem(
            UUID jobCardId,
            UUID id,
            String jobCardNo,
            UUID productionOrderId,
            String orderNo,
            String customerName,
            String productName,
            Integer quantity,
            String status,
            String currentStage,
            double progressPct,
            long pendingReworkCount,
            int packableBalance,
            Instant createdAt,
            Integer version
    ) {}

    public record WorkflowDetailResponse(
            JobCardDtos.JobCardDetailResponse jobCard,
            List<QcDtos.QcInspectionResponse> inspections,
            List<QcDtos.ReworkItemResponse> reworkItems,
            List<PackingDtos.PackingBatchResponse> packingBatches,
            PackingDtos.PackingBalanceResponse packingBalance,
            List<ScanDtos.ScanEventResponse> history
    ) {}

    public record DashboardResponse(
            int totalOrders,
            int inProduction,
            int completed,
            int overdue,
            long openJobCards,
            long pendingApprovals,
            long unreadNotifications,
            List<OrderDtos.ProductionOrderResponse> recentRecords,
            List<WorkflowSummaryItem> activeWorkflows
    ) {}
}
