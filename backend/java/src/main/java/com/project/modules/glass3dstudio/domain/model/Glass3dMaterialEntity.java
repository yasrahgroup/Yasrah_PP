package com.project.modules.glass3dstudio.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_3d_materials")
public class Glass3dMaterialEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "company_id", nullable = false, columnDefinition = "uuid")
    private UUID companyId;
    @Column(nullable = false, length = 40)
    private String code;
    @Column(nullable = false, length = 160)
    private String name;
    @Column(name = "material_type", nullable = false, length = 50)
    private String materialType;
    @Column(precision = 5, scale = 4)
    private BigDecimal transparency = BigDecimal.valueOf(0.9);
    @Column(precision = 5, scale = 4)
    private BigDecimal reflectivity = BigDecimal.valueOf(0.1);
    @Column(precision = 5, scale = 4)
    private BigDecimal roughness = BigDecimal.valueOf(0.1);
    @Column(precision = 5, scale = 4)
    private BigDecimal metalness = BigDecimal.valueOf(0.0);
    @Column(precision = 5, scale = 4)
    private BigDecimal ior = BigDecimal.valueOf(1.5);
    @Column(name = "color_hex", length = 7)
    private String colorHex = "#FFFFFF";
    @Column(name = "texture_path", length = 500)
    private String texturePath;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String properties;
    @Column(nullable = false)
    private Boolean active = true;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (companyId == null) companyId = TenantContext.currentOrDefault();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }
    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getCompanyId() { return companyId; }
    public void setCompanyId(UUID companyId) { this.companyId = companyId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getMaterialType() { return materialType; }
    public void setMaterialType(String materialType) { this.materialType = materialType; }
    public BigDecimal getTransparency() { return transparency; }
    public void setTransparency(BigDecimal transparency) { this.transparency = transparency; }
    public BigDecimal getReflectivity() { return reflectivity; }
    public void setReflectivity(BigDecimal reflectivity) { this.reflectivity = reflectivity; }
    public BigDecimal getRoughness() { return roughness; }
    public void setRoughness(BigDecimal roughness) { this.roughness = roughness; }
    public BigDecimal getMetalness() { return metalness; }
    public void setMetalness(BigDecimal metalness) { this.metalness = metalness; }
    public BigDecimal getIor() { return ior; }
    public void setIor(BigDecimal ior) { this.ior = ior; }
    public String getColorHex() { return colorHex; }
    public void setColorHex(String colorHex) { this.colorHex = colorHex; }
    public String getTexturePath() { return texturePath; }
    public void setTexturePath(String texturePath) { this.texturePath = texturePath; }
    public String getProperties() { return properties; }
    public void setProperties(String properties) { this.properties = properties; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
