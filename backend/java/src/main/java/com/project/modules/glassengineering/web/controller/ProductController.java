package com.project.modules.glassengineering.web.controller;

import com.project.modules.glassengineering.application.dto.MasterDataDtos.*;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.reporting.api.SyncChangePublisher;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductRepository productRepository;
    private final SyncChangePublisher syncChangePublisher;

    public ProductController(ProductRepository productRepository, SyncChangePublisher syncChangePublisher) {
        this.productRepository = productRepository;
        this.syncChangePublisher = syncChangePublisher;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    @Transactional
    public ProductResponse create(@Valid @RequestBody ProductCreate req) {
        if (productRepository.findByCode(req.code()).isPresent()) {
            throw new ConflictException("Product code already exists");
        }
        ProductEntity entity = new ProductEntity();
        entity.setCode(req.code());
        entity.setName(req.name());
        entity.setProductType(req.productType());
        entity.setLitesPerUnit(req.litesPerUnit() != null ? req.litesPerUnit() : 2);
        entity.setRoutingStages(req.routingStages() != null ? req.routingStages() : List.of());
        ProductEntity saved = productRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("product", saved.getId().toString(), saved.getVersion());
        return toResponse(saved);
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE') or @authz.hasPermission(authentication, 'INVENTORY.READ')")
    public List<ProductResponse> list(@RequestParam(required = false) String search) {
        List<ProductEntity> list = (search != null && !search.isBlank())
                ? productRepository.findByDeletedAtIsNullAndNameContainingIgnoreCaseOrDeletedAtIsNullAndCodeContainingIgnoreCaseOrderByNameAsc(
                        search.trim(), search.trim())
                : productRepository.findByDeletedAtIsNullOrderByNameAsc();
        return list.stream().map(this::toResponse).toList();
    }

    @GetMapping("/routing-templates")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE') or @authz.hasPermission(authentication, 'PRODUCTION.EXECUTE')")
    public java.util.Map<String, List<java.util.Map<String, Object>>> getRoutingTemplates() {
        return java.util.Map.of(
            "TEMPERED", List.of(
                java.util.Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 3, "stage", "TEMPERING", "work_center_code", "WC-TMP-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 4, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                java.util.Map.of("sequence", 5, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            ),
            "IGU", List.of(
                java.util.Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 3, "stage", "TEMPERING", "work_center_code", "WC-TMP-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 4, "stage", "ASSEMBLY", "work_center_code", "WC-IGU-01", "qty_type", "UNIT"),
                java.util.Map.of("sequence", 5, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                java.util.Map.of("sequence", 6, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            ),
            "LAMINATED", List.of(
                java.util.Map.of("sequence", 1, "stage", "CUTTING", "work_center_code", "WC-CUT-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 2, "stage", "GRINDING", "work_center_code", "WC-EDG-01", "qty_type", "LITE"),
                java.util.Map.of("sequence", 3, "stage", "ASSEMBLY", "work_center_code", "WC-IGU-01", "qty_type", "UNIT"),
                java.util.Map.of("sequence", 4, "stage", "QC", "work_center_code", "WC-QC-01", "qty_type", "UNIT"),
                java.util.Map.of("sequence", 5, "stage", "PACKING", "work_center_code", "WC-PACK-01", "qty_type", "UNIT")
            )
        );
    }

    @GetMapping("/{productId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE') or @authz.hasPermission(authentication, 'INVENTORY.READ')")
    public ProductResponse get(@PathVariable UUID productId) {
        ProductEntity entity = productRepository.findById(productId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found"));
        return toResponse(entity);
    }

    @DeleteMapping("/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'GLASS_ENGINEERING.MANAGE')")
    @Transactional
    public void delete(@PathVariable UUID productId) {
        ProductEntity entity = productRepository.findById(productId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found"));
        entity.setDeletedAt(Instant.now());
        ProductEntity saved = productRepository.saveAndFlush(entity);
        syncChangePublisher.publishDelete("product", saved.getId().toString(), saved.getVersion());
    }

    private ProductResponse toResponse(ProductEntity p) {
        return new ProductResponse(
                p.getId(), p.getCode(), p.getName(), p.getProductType(),
                p.getLitesPerUnit(), p.getRoutingStages(), p.getCreatedAt(), p.getVersion());
    }
}
