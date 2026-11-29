package com.project.modules.glassengineering.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "glass_cutting_patterns")
public class GlassCuttingPatternEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "sheet_width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal sheetWidthMm;

    @Column(name = "sheet_height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal sheetHeightMm;

    @Column(name = "sheet_thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal sheetThicknessMm;

    @Column(name = "glass_spec", nullable = false, columnDefinition = "TEXT")
    private String glassSpec;

    @Column(name = "created_by", columnDefinition = "uuid")
    private UUID createdBy;

    @Column(name = "created_at")
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @OneToMany(mappedBy = "pattern", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<GlassCuttingPatternPartEntity> parts = new ArrayList<>();

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getSheetWidthMm() { return sheetWidthMm; }
    public void setSheetWidthMm(BigDecimal sheetWidthMm) { this.sheetWidthMm = sheetWidthMm; }
    public BigDecimal getSheetHeightMm() { return sheetHeightMm; }
    public void setSheetHeightMm(BigDecimal sheetHeightMm) { this.sheetHeightMm = sheetHeightMm; }
    public BigDecimal getSheetThicknessMm() { return sheetThicknessMm; }
    public void setSheetThicknessMm(BigDecimal sheetThicknessMm) { this.sheetThicknessMm = sheetThicknessMm; }
    public String getGlassSpec() { return glassSpec; }
    public void setGlassSpec(String glassSpec) { this.glassSpec = glassSpec; }
    public UUID getCreatedBy() { return createdBy; }
    public void setCreatedBy(UUID createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public List<GlassCuttingPatternPartEntity> getParts() { return parts; }
    public void setParts(List<GlassCuttingPatternPartEntity> parts) { this.parts = parts; }
}
