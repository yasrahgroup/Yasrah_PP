package com.project.modules.sitesurvey.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "site_survey_openings")
public class SiteSurveyOpeningEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "survey_id", nullable = false, columnDefinition = "uuid")
    private UUID surveyId;
    @Column(nullable = false)
    private Integer revision = 1;
    @Column(name = "opening_code", nullable = false, length = 60)
    private String openingCode;
    @Column(name = "floor_location", length = 120)
    private String floorLocation;
    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal width;
    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal height;
    @Column(nullable = false, length = 10)
    private String unit = "MM";
    @Column(name = "thickness_mm", nullable = false, precision = 6, scale = 2)
    private BigDecimal thicknessMm = BigDecimal.TEN;
    @Column(name = "glass_type", nullable = false, length = 80)
    private String glassType = "TEMPERED_CLEAR";
    @Column(name = "glass_spec", columnDefinition = "TEXT")
    private String glassSpec;
    @Column(nullable = false)
    private Integer quantity = 1;
    @Column(name = "area_m2", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaM2 = BigDecimal.ZERO;
    @Column(name = "area_sqft", nullable = false, precision = 12, scale = 4)
    private BigDecimal areaSqft = BigDecimal.ZERO;
    @Column(name = "drawing_url", columnDefinition = "TEXT")
    private String drawingUrl;
    @Column(columnDefinition = "TEXT")
    private String notes;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (createdAt == null) createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getSurveyId() { return surveyId; }
    public void setSurveyId(UUID surveyId) { this.surveyId = surveyId; }
    public Integer getRevision() { return revision; }
    public void setRevision(Integer revision) { this.revision = revision; }
    public String getOpeningCode() { return openingCode; }
    public void setOpeningCode(String openingCode) { this.openingCode = openingCode; }
    public String getFloorLocation() { return floorLocation; }
    public void setFloorLocation(String floorLocation) { this.floorLocation = floorLocation; }
    public BigDecimal getWidth() { return width; }
    public void setWidth(BigDecimal width) { this.width = width; }
    public BigDecimal getHeight() { return height; }
    public void setHeight(BigDecimal height) { this.height = height; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public BigDecimal getThicknessMm() { return thicknessMm; }
    public void setThicknessMm(BigDecimal thicknessMm) { this.thicknessMm = thicknessMm; }
    public String getGlassType() { return glassType; }
    public void setGlassType(String glassType) { this.glassType = glassType; }
    public String getGlassSpec() { return glassSpec; }
    public void setGlassSpec(String glassSpec) { this.glassSpec = glassSpec; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public BigDecimal getAreaM2() { return areaM2; }
    public void setAreaM2(BigDecimal areaM2) { this.areaM2 = areaM2; }
    public BigDecimal getAreaSqft() { return areaSqft; }
    public void setAreaSqft(BigDecimal areaSqft) { this.areaSqft = areaSqft; }
    public String getDrawingUrl() { return drawingUrl; }
    public void setDrawingUrl(String drawingUrl) { this.drawingUrl = drawingUrl; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
}
