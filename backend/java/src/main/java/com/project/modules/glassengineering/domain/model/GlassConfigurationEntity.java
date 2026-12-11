package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_configurations",
        uniqueConstraints = @UniqueConstraint(name = "uq_glass_configurations_tenant_code", columnNames = {"tenant_id", "code"}))
public class GlassConfigurationEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(nullable = false, length = 60)
    private String code;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "glazing_type", nullable = false, length = 30)
    private String glazingType;

    @Column(nullable = false, length = 30)
    private String shape = "RECTANGULAR";

    @Column(name = "width_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal widthMm;

    @Column(name = "height_mm", nullable = false, precision = 10, scale = 2)
    private BigDecimal heightMm;

    @Column(name = "total_thickness_mm", nullable = false, precision = 8, scale = 2)
    private BigDecimal totalThicknessMm = BigDecimal.ZERO;

    @Column(name = "u_value_wm2k", precision = 6, scale = 3)
    private BigDecimal uValueWm2k;

    @Column(name = "acoustic_db", precision = 5, scale = 2)
    private BigDecimal acousticDb;

    @Column(name = "light_transmission_pct", precision = 5, scale = 2)
    private BigDecimal lightTransmissionPct;

    @Column(precision = 5, scale = 3)
    private BigDecimal shgc;

    @Column(name = "tempering_required", nullable = false)
    private boolean temperingRequired;

    @Column(name = "heat_soak_required", nullable = false)
    private boolean heatSoakRequired;

    @Column(name = "edge_process_type", nullable = false, length = 40)
    private String edgeProcessType = "ARRIS";

    @Column(name = "drilling_count", nullable = false)
    private Integer drillingCount = 0;

    @Column(name = "cutout_count", nullable = false)
    private Integer cutoutCount = 0;

    @Column(name = "custom_properties_json", columnDefinition = "TEXT")
    private String customPropertiesJson;

    @Column(name = "validation_status", nullable = false, length = 20)
    private String validationStatus = "PENDING";

    @Column(name = "validation_messages_json", columnDefinition = "TEXT")
    private String validationMessagesJson;

    @Column(name = "bom_json", columnDefinition = "TEXT")
    private String bomJson;

    @Column(name = "routing_json", columnDefinition = "TEXT")
    private String routingJson;

    @Column(nullable = false, length = 20)
    private String status = "DRAFT";

    @Column(name = "approved_by", length = 160)
    private String approvedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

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
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getGlazingType() { return glazingType; }
    public void setGlazingType(String glazingType) { this.glazingType = glazingType; }
    public String getShape() { return shape; }
    public void setShape(String shape) { this.shape = shape; }
    public BigDecimal getWidthMm() { return widthMm; }
    public void setWidthMm(BigDecimal widthMm) { this.widthMm = widthMm; }
    public BigDecimal getHeightMm() { return heightMm; }
    public void setHeightMm(BigDecimal heightMm) { this.heightMm = heightMm; }
    public BigDecimal getTotalThicknessMm() { return totalThicknessMm; }
    public void setTotalThicknessMm(BigDecimal totalThicknessMm) { this.totalThicknessMm = totalThicknessMm; }
    public BigDecimal getUValueWm2k() { return uValueWm2k; }
    public void setUValueWm2k(BigDecimal uValueWm2k) { this.uValueWm2k = uValueWm2k; }
    public BigDecimal getAcousticDb() { return acousticDb; }
    public void setAcousticDb(BigDecimal acousticDb) { this.acousticDb = acousticDb; }
    public BigDecimal getLightTransmissionPct() { return lightTransmissionPct; }
    public void setLightTransmissionPct(BigDecimal lightTransmissionPct) { this.lightTransmissionPct = lightTransmissionPct; }
    public BigDecimal getShgc() { return shgc; }
    public void setShgc(BigDecimal shgc) { this.shgc = shgc; }
    public boolean isTemperingRequired() { return temperingRequired; }
    public void setTemperingRequired(boolean temperingRequired) { this.temperingRequired = temperingRequired; }
    public boolean isHeatSoakRequired() { return heatSoakRequired; }
    public void setHeatSoakRequired(boolean heatSoakRequired) { this.heatSoakRequired = heatSoakRequired; }
    public String getEdgeProcessType() { return edgeProcessType; }
    public void setEdgeProcessType(String edgeProcessType) { this.edgeProcessType = edgeProcessType; }
    public Integer getDrillingCount() { return drillingCount; }
    public void setDrillingCount(Integer drillingCount) { this.drillingCount = drillingCount; }
    public Integer getCutoutCount() { return cutoutCount; }
    public void setCutoutCount(Integer cutoutCount) { this.cutoutCount = cutoutCount; }
    public String getCustomPropertiesJson() { return customPropertiesJson; }
    public void setCustomPropertiesJson(String customPropertiesJson) { this.customPropertiesJson = customPropertiesJson; }
    public String getValidationStatus() { return validationStatus; }
    public void setValidationStatus(String validationStatus) { this.validationStatus = validationStatus; }
    public String getValidationMessagesJson() { return validationMessagesJson; }
    public void setValidationMessagesJson(String validationMessagesJson) { this.validationMessagesJson = validationMessagesJson; }
    public String getBomJson() { return bomJson; }
    public void setBomJson(String bomJson) { this.bomJson = bomJson; }
    public String getRoutingJson() { return routingJson; }
    public void setRoutingJson(String routingJson) { this.routingJson = routingJson; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getDeletedAt() { return deletedAt; }
    public void setDeletedAt(Instant deletedAt) { this.deletedAt = deletedAt; }
}
