package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.dto.PackingDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.inventory.application.service.PackingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/packing")
public class PackingController {

    private final PackingService packingService;

    public PackingController(PackingService packingService) {
        this.packingService = packingService;
    }

    @PostMapping("/batches")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public PackingBatchResponse createBatch(
            @Valid @RequestBody PackingBatchCreate request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return packingService.createBatch(request, user.getId());
    }

    @GetMapping("/{jobCardId}/batches")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ') or @authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public List<PackingBatchResponse> listBatches(@PathVariable UUID jobCardId) {
        return packingService.getBatches(jobCardId);
    }

    @GetMapping("/{jobCardId}/balance")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ') or @authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public PackingBalanceResponse getBalance(@PathVariable UUID jobCardId) {
        return packingService.getPackingBalance(jobCardId);
    }
}
