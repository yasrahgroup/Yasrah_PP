package com.project.modules.production.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_passports")
public class GlassPassportEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "passport_code", nullable = false, length = 80)
    private String passportCode;

    @Column(name = "qr_token", nullable = false, unique = true, columnDefinition = "uuid")
    private UUID qrToken;

    @Column(name = "production_order_id", columnDefinition = "uuid")
    private UUID productionOrderId;

    @Column(name = "job_card_id", columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "customer_id", columnDefinition = "uuid")
    private UUID customerId;

    @Column(name = "glass_configuration_id", columnDefinition = "uuid")
    private UUID glassConfigurationId;

    @Column(name = "raw_material_batch_ref", length = 120)
    private String rawMaterialBatchRef;

    @Column(name = "furnace_batch_ref", length = 120)
    private String furnaceBatchRef;

    @Column(name = "current_stage", nullable = false, length = 40)
    private String currentStage = "CUTTING";

    @Column(name = "qc_status", nullable = false, length = 30)
    private String qcStatus = "PENDING";

    @Column(name = "dispatch_note_id", columnDefinition = "uuid")
    private UUID dispatchNoteId;

    @Column(name = "installation_ref", length = 120)
    private String installationRef;

    @Column(name = "lite_index", nullable = false)
    private Integer liteIndex = 1;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (qrToken == null) qrToken = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getPassportCode() { return passportCode; }
    public void setPassportCode(String passportCode) { this.passportCode = passportCode; }
    public UUID getQrToken() { return qrToken; }
    public void setQrToken(UUID qrToken) { this.qrToken = qrToken; }
    public UUID getProductionOrderId() { return productionOrderId; }
    public void setProductionOrderId(UUID productionOrderId) { this.productionOrderId = productionOrderId; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getCustomerId() { return customerId; }
    public void setCustomerId(UUID customerId) { this.customerId = customerId; }
    public UUID getGlassConfigurationId() { return glassConfigurationId; }
    public void setGlassConfigurationId(UUID glassConfigurationId) { this.glassConfigurationId = glassConfigurationId; }
    public String getRawMaterialBatchRef() { return rawMaterialBatchRef; }
    public void setRawMaterialBatchRef(String rawMaterialBatchRef) { this.rawMaterialBatchRef = rawMaterialBatchRef; }
    public String getFurnaceBatchRef() { return furnaceBatchRef; }
    public void setFurnaceBatchRef(String furnaceBatchRef) { this.furnaceBatchRef = furnaceBatchRef; }
    public String getCurrentStage() { return currentStage; }
    public void setCurrentStage(String currentStage) { this.currentStage = currentStage; }
    public String getQcStatus() { return qcStatus; }
    public void setQcStatus(String qcStatus) { this.qcStatus = qcStatus; }
    public UUID getDispatchNoteId() { return dispatchNoteId; }
    public void setDispatchNoteId(UUID dispatchNoteId) { this.dispatchNoteId = dispatchNoteId; }
    public String getInstallationRef() { return installationRef; }
    public void setInstallationRef(String installationRef) { this.installationRef = installationRef; }
    public Integer getLiteIndex() { return liteIndex; }
    public void setLiteIndex(Integer liteIndex) { this.liteIndex = liteIndex; }
    public Long getVersion() { return version; }
    public void setVersion(Long version) { this.version = version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
