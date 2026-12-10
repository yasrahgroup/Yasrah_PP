package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.dto.GlassRemnantDtos.*;
import com.project.modules.inventory.application.service.GlassRemnantService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/inventory/remnants")
public class GlassRemnantController {

    private final GlassRemnantService remnantService;

    public GlassRemnantController(GlassRemnantService remnantService) {
        this.remnantService = remnantService;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<GlassRemnantResponse> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) BigDecimal thicknessMm,
            @RequestParam(required = false) String glassType
    ) {
        return remnantService.list(status, thicknessMm, glassType);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public GlassRemnantResponse get(@PathVariable UUID id) {
        return remnantService.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public GlassRemnantResponse create(@Valid @RequestBody GlassRemnantCreateRequest req) {
        return remnantService.create(req);
    }

    @PostMapping("/{id}/reserve")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public GlassRemnantResponse reserve(
            @PathVariable UUID id,
            @RequestBody(required = false) GlassRemnantActionRequest req
    ) {
        return remnantService.reserve(id, req);
    }

    @PostMapping("/{id}/consume")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public GlassRemnantResponse consume(
            @PathVariable UUID id,
            @RequestBody(required = false) GlassRemnantActionRequest req
    ) {
        return remnantService.consume(id, req);
    }
}
