package com.project.modules.reporting.web.controller;

import com.project.modules.inventory.application.dto.PackingDtos.ProductionSummaryResponse;
import com.project.modules.production.application.dto.ScanDtos.ScanEventResponse;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.production.application.service.WorkflowService;
import com.project.modules.reporting.application.service.AnalyticsService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {

    private final WorkflowService workflowService;
    private final JobCardService jobCardService;
    private final AnalyticsService analyticsService;

    public ReportController(
            WorkflowService workflowService,
            JobCardService jobCardService,
            AnalyticsService analyticsService
    ) {
        this.workflowService = workflowService;
        this.jobCardService = jobCardService;
        this.analyticsService = analyticsService;
    }

    @GetMapping("/production-summary")
    @PreAuthorize("@authz.hasPermission(authentication, 'REPORTING.VIEW')")
    public ProductionSummaryResponse getProductionSummary(
            @RequestParam(name = "customer_id", required = false) UUID customerId,
            @RequestParam(required = false) String status,
            @RequestParam(name = "date_from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
            @RequestParam(name = "date_to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo
    ) {
        return workflowService.getProductionSummary(customerId, status, dateFrom, dateTo);
    }

    @GetMapping("/job-card/{jobCardId}/audit")
    @PreAuthorize("@authz.hasPermission(authentication, 'REPORTING.VIEW')")
    public List<ScanEventResponse> getAuditEvents(@PathVariable UUID jobCardId) {
        return jobCardService.getAuditEvents(jobCardId);
    }

    @GetMapping("/executive-analytics")
    @PreAuthorize("@authz.hasPermission(authentication, 'REPORTING.VIEW')")
    public Map<String, Object> getExecutiveAnalytics() {
        return analyticsService.getExecutiveAnalytics();
    }

    @GetMapping("/export/invoices.csv")
    @PreAuthorize("@authz.hasPermission(authentication, 'REPORTING.VIEW')")
    public ResponseEntity<String> exportInvoicesCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=invoices-vat.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(analyticsService.exportInvoicesCsv());
    }
}
