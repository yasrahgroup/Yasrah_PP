package com.project.modules.glassengineering.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "glass_cutting_pattern_parts")
public class GlassCuttingPatternPartEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pattern_id", nullable = false)
    private GlassCuttingPatternEntity pattern;

    @Column(name = "part_name", nullable = false, length = 80)
    private String partName;

    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm;

    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm;

    @Column(name = "quantity_per_pattern", nullable = false)
    private Integer quantityPerPattern = 1;

    @Column(name = "material_id", columnDefinition = "uuid")
    private UUID materialId;

    @Column(nullable = false)
    private Integer sequence = 0;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public GlassCuttingPatternEntity getPattern() { return pattern; }
    public void setPattern(GlassCuttingPatternEntity pattern) { this.pattern = pattern; }
    public String getPartName() { return partName; }
    public void setPartName(String partName) { this.partName = partName; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public Integer getQuantityPerPattern() { return quantityPerPattern; }
    public void setQuantityPerPattern(Integer quantityPerPattern) { this.quantityPerPattern = quantityPerPattern; }
    public UUID getMaterialId() { return materialId; }
    public void setMaterialId(UUID materialId) { this.materialId = materialId; }
    public Integer getSequence() { return sequence; }
    public void setSequence(Integer sequence) { this.sequence = sequence; }
}
