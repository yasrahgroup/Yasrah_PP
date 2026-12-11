package com.project.modules.inventory.web.controller;

import com.project.modules.inventory.application.dto.RawMaterialDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.inventory.application.service.RawMaterialService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/raw-materials")
@PreAuthorize("isAuthenticated()")
public class RawMaterialController {

    private final RawMaterialService rawMaterialService;

    public RawMaterialController(RawMaterialService rawMaterialService) {
        this.rawMaterialService = rawMaterialService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public RawMaterialResponse createMaterial(@Valid @RequestBody RawMaterialCreate req) {
        return rawMaterialService.createMaterial(req);
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<RawMaterialResponse> listMaterials(
            @RequestParam(name = "material_type", required = false) String materialType,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String search
    ) {
        return rawMaterialService.listMaterials(materialType, active, search);
    }

    @GetMapping("/availability")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<StockAvailabilityResponse> getAvailability(
            @RequestParam(name = "material_type", required = false) String materialType,
            @RequestParam(name = "low_stock_only", defaultValue = "false") boolean lowStockOnly
    ) {
        return rawMaterialService.getAvailability(materialType, lowStockOnly);
    }

    @PostMapping("/movements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE') or @authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public RawMaterialMovementResponse createMovement(
            @Valid @RequestBody RawMaterialMovementCreate req,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return rawMaterialService.createMovement(req, user.getId());
    }

    @PostMapping("/stock-move")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE') or @authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public RawMaterialMovementResponse simpleStockMove(
            @Valid @RequestBody RawMaterialMovementCreate req,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return rawMaterialService.createMovement(req, user.getId());
    }

    @PostMapping("/cutting-patterns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public CuttingPatternResponse createPattern(
            @Valid @RequestBody CuttingPatternCreate req,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return rawMaterialService.createPattern(req, user.getId());
    }

    @GetMapping("/cutting-patterns")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<CuttingPatternResponse> listPatterns(@RequestParam(required = false) String search) {
        return rawMaterialService.listPatterns(search);
    }

    @GetMapping("/cutting-patterns/{patternId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public CuttingPatternResponse getPattern(@PathVariable UUID patternId) {
        return rawMaterialService.getPattern(patternId);
    }

    @PatchMapping("/cutting-patterns/{patternId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public CuttingPatternResponse updatePattern(
            @PathVariable UUID patternId,
            @Valid @RequestBody CuttingPatternUpdate req
    ) {
        return rawMaterialService.updatePattern(patternId, req);
    }

    @DeleteMapping("/cutting-patterns/{patternId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public void deletePattern(@PathVariable UUID patternId) {
        rawMaterialService.deletePattern(patternId);
    }

    @GetMapping("/{materialId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public RawMaterialResponse getMaterial(@PathVariable UUID materialId) {
        return rawMaterialService.getMaterial(materialId);
    }

    @PatchMapping("/{materialId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public RawMaterialResponse updateMaterial(
            @PathVariable UUID materialId,
            @Valid @RequestBody RawMaterialUpdate req
    ) {
        return rawMaterialService.updateMaterial(materialId, req);
    }

    @DeleteMapping("/{materialId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE')")
    public void deleteMaterial(@PathVariable UUID materialId) {
        rawMaterialService.deleteMaterial(materialId);
    }

    @GetMapping("/{materialId}/stock")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<RawMaterialStockResponse> getMaterialStock(
            @PathVariable UUID materialId,
            @RequestParam(required = false) String location
    ) {
        return rawMaterialService.getMaterialStock(materialId, location);
    }

    @PostMapping("/{materialId}/stock")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE') or @authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public RawMaterialStockResponse createStockEntry(
            @PathVariable UUID materialId,
            @Valid @RequestBody RawMaterialStockCreate req
    ) {
        return rawMaterialService.createStockEntry(materialId, req);
    }

    @PatchMapping("/stock/{stockId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.WRITE') or @authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public RawMaterialStockResponse updateStockEntry(
            @PathVariable UUID stockId,
            @Valid @RequestBody RawMaterialStockUpdate req
    ) {
        return rawMaterialService.updateStockEntry(stockId, req);
    }

    @GetMapping("/{materialId}/movements")
    @PreAuthorize("@authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<RawMaterialMovementResponse> getMovements(
            @PathVariable UUID materialId,
            @RequestParam(name = "movement_type", required = false) String movementType,
            @RequestParam(defaultValue = "100") int limit
    ) {
        return rawMaterialService.getMovements(materialId, movementType, limit);
    }
}
