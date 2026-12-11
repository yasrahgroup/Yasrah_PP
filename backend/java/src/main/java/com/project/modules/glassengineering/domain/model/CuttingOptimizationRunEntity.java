package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "cutting_optimization_runs")
public class CuttingOptimizationRunEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "estimation_id", columnDefinition = "uuid")
    private UUID estimationId;

    @Column(nullable = false, length = 180)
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

    @Column(name = "pattern_count", nullable = false)
    private Integer patternCount = 0;

    @Column(name = "total_sheets_used", nullable = false)
    private Integer totalSheetsUsed = 0;

    @Column(name = "total_waste_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal totalWasteQty = BigDecimal.ZERO;

    @Column(name = "waste_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal wastePercent = BigDecimal.ZERO;

    @Column(name = "optimization_score", precision = 5, scale = 2)
    private BigDecimal optimizationScore;

    @Column(nullable = false, length = 20)
    private String status = "PENDING";

    @Column(name = "generated_at")
    private Instant generatedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "generated_by", columnDefinition = "uuid")
    private UUID generatedBy;

    @Column(name = "engine_code", length = 60)
    private String engineCode;

    @Column(name = "algorithm_version", length = 40)
    private String algorithmVersion;

    @Column(name = "multi_order_batch_json", columnDefinition = "TEXT")
    private String multiOrderBatchJson;

    @Column(name = "remnants_used_count", nullable = false)
    private Integer remnantsUsedCount = 0;

    @Column(name = "remnants_created_count", nullable = false)
    private Integer remnantsCreatedCount = 0;

    @Version
    @Column(nullable = false)
    private Integer version = 1;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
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
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getEstimationId() { return estimationId; }
    public void setEstimationId(UUID estimationId) { this.estimationId = estimationId; }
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
    public Integer getPatternCount() { return patternCount; }
    public void setPatternCount(Integer patternCount) { this.patternCount = patternCount; }
    public Integer getTotalSheetsUsed() { return totalSheetsUsed; }
    public void setTotalSheetsUsed(Integer totalSheetsUsed) { this.totalSheetsUsed = totalSheetsUsed; }
    public BigDecimal getTotalWasteQty() { return totalWasteQty; }
    public void setTotalWasteQty(BigDecimal totalWasteQty) { this.totalWasteQty = totalWasteQty; }
    public BigDecimal getWastePercent() { return wastePercent; }
    public void setWastePercent(BigDecimal wastePercent) { this.wastePercent = wastePercent; }
    public BigDecimal getOptimizationScore() { return optimizationScore; }
    public void setOptimizationScore(BigDecimal optimizationScore) { this.optimizationScore = optimizationScore; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getGeneratedAt() { return generatedAt; }
    public void setGeneratedAt(Instant generatedAt) { this.generatedAt = generatedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public UUID getGeneratedBy() { return generatedBy; }
    public void setGeneratedBy(UUID generatedBy) { this.generatedBy = generatedBy; }
    public String getEngineCode() { return engineCode; }
    public void setEngineCode(String engineCode) { this.engineCode = engineCode; }
    public String getAlgorithmVersion() { return algorithmVersion; }
    public void setAlgorithmVersion(String algorithmVersion) { this.algorithmVersion = algorithmVersion; }
    public String getMultiOrderBatchJson() { return multiOrderBatchJson; }
    public void setMultiOrderBatchJson(String multiOrderBatchJson) { this.multiOrderBatchJson = multiOrderBatchJson; }
    public Integer getRemnantsUsedCount() { return remnantsUsedCount; }
    public void setRemnantsUsedCount(Integer remnantsUsedCount) { this.remnantsUsedCount = remnantsUsedCount; }
    public Integer getRemnantsCreatedCount() { return remnantsCreatedCount; }
    public void setRemnantsCreatedCount(Integer remnantsCreatedCount) { this.remnantsCreatedCount = remnantsCreatedCount; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant deletedAt) { this.deletedAt = deletedAt; }
}
