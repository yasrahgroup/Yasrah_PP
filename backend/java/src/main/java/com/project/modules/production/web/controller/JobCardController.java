package com.project.modules.production.web.controller;

import com.project.modules.production.application.dto.JobCardDtos.*;
import com.project.modules.production.application.dto.ScanDtos.ScanEventResponse;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.JobCardService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/job-cards")
public class JobCardController {

    private final JobCardService jobCardService;

    public JobCardController(JobCardService jobCardService) {
        this.jobCardService = jobCardService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public List<JobCardResponse> list(@RequestParam(required = false) String status) {
        return jobCardService.listJobCards(status);
    }

    @GetMapping("/{jobCardId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public JobCardDetailResponse get(@PathVariable UUID jobCardId) {
        return jobCardService.getJobCardDetail(jobCardId);
    }

    @GetMapping("/{jobCardId}/qr")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public QrResponse getQr(@PathVariable UUID jobCardId) {
        return jobCardService.getQrForJobCard(jobCardId);
    }

    @PostMapping("/{jobCardId}/qr/rotate")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public QrResponse rotateQr(@PathVariable UUID jobCardId) {
        return jobCardService.rotateQrToken(jobCardId);
    }

    @PostMapping("/{jobCardId}/close")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public JobCardCloseResponse close(
            @PathVariable UUID jobCardId,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        JobCardCloseResponse res = jobCardService.attemptFinalClose(jobCardId, user.getId());
        if (!res.success()) {
            throw new BusinessRuleException(res.message());
        }
        return res;
    }

    @GetMapping("/{jobCardId}/audit-events")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','QC','PACKING','OPERATOR')")
    public List<ScanEventResponse> auditEvents(@PathVariable UUID jobCardId) {
        return jobCardService.getAuditEvents(jobCardId);
    }
}
