package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.dto.GlassRemnantDtos.*;
import com.project.modules.inventory.application.service.GlassRemnantService;
import com.project.modules.inventory.domain.model.GlassRemnantEventEntity;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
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
    public List<RemnantResponse> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String glassType,
            @RequestParam(required = false) String rackCode
    ) {
        return remnantService.listRemnants(status, glassType, rackCode);
    }

    @GetMapping("/yield-report")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantYieldReport yieldReport() {
        return remnantService.getYieldReport();
    }

    @GetMapping("/{identifier}")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse getByCodeOrId(@PathVariable String identifier) {
        return remnantService.getByCodeOrId(identifier);
    }

    @GetMapping("/{id}/events")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<GlassRemnantEventEntity> events(@PathVariable UUID id) {
        return remnantService.getEvents(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse create(@Valid @RequestBody CreateRemnantRequest req) {
        return remnantService.createRemnant(req);
    }

    @PostMapping("/from-cutting")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<RemnantResponse> batchFromCutting(@Valid @RequestBody BatchCreateRemnantsRequest req) {
        return remnantService.batchCreateFromCutting(req);
    }

    @PostMapping("/{id}/register")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse register(@PathVariable UUID id, @Valid @RequestBody RegisterRemnantRequest req) {
        return remnantService.registerToStock(id, req);
    }

    @PostMapping("/{id}/reserve")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse reserve(@PathVariable UUID id, @Valid @RequestBody ReserveRemnantRequest req) {
        return remnantService.reserve(id, req);
    }

    @PostMapping("/{id}/release")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse release(@PathVariable UUID id, @RequestBody(required = false) Map<String, String> body) {
        return remnantService.releaseReservation(id, body != null ? body.get("notes") : null);
    }

    @PostMapping("/{id}/reuse")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse reuse(@PathVariable UUID id, @Valid @RequestBody ReuseRemnantRequest req) {
        return remnantService.markReused(id, req);
    }

    @PostMapping("/{id}/scrap")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.WRITE', 'INVENTORY.STOCK_MANAGEMENT')")
    public RemnantResponse scrap(@PathVariable UUID id, @Valid @RequestBody ScrapRemnantRequest req) {
        return remnantService.scrap(id, req);
    }

    @PostMapping("/match")
    @PreAuthorize("@authz.allow(authentication, 'INVENTORY.READ', 'INVENTORY.STOCK_MANAGEMENT')")
    public List<RemnantMatchResult> match(@Valid @RequestBody MatchRemnantRequest req) {
        return remnantService.matchAvailableRemnants(req);
    }
}
