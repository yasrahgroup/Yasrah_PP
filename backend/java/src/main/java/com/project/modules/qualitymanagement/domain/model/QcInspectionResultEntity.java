package com.project.modules.qualitymanagement.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "qc_inspection_results")
public class QcInspectionResultEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "inspection_id", columnDefinition = "uuid")
    private UUID inspectionId;

    @Column(name = "template_id", columnDefinition = "uuid")
    private UUID templateId;

    @Column(name = "job_card_id", nullable = false, columnDefinition = "uuid")
    private UUID jobCardId;

    @Column(name = "passport_id", columnDefinition = "uuid")
    private UUID passportId;

    @Column(name = "parameter_name", nullable = false, length = 120)
    private String parameterName;

    @Column(name = "measured_value", nullable = false, precision = 14, scale = 4)
    private BigDecimal measuredValue;

    @Column(name = "lower_spec_limit", precision = 14, scale = 4)
    private BigDecimal lowerSpecLimit;

    @Column(name = "upper_spec_limit", precision = 14, scale = 4)
    private BigDecimal upperSpecLimit;

    @Column(nullable = false)
    private boolean passed;

    @Column(name = "inspected_at", nullable = false)
    private Instant inspectedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (inspectedAt == null) inspectedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getInspectionId() { return inspectionId; }
    public void setInspectionId(UUID inspectionId) { this.inspectionId = inspectionId; }
    public UUID getTemplateId() { return templateId; }
    public void setTemplateId(UUID templateId) { this.templateId = templateId; }
    public UUID getJobCardId() { return jobCardId; }
    public void setJobCardId(UUID jobCardId) { this.jobCardId = jobCardId; }
    public UUID getPassportId() { return passportId; }
    public void setPassportId(UUID passportId) { this.passportId = passportId; }
    public String getParameterName() { return parameterName; }
    public void setParameterName(String parameterName) { this.parameterName = parameterName; }
    public BigDecimal getMeasuredValue() { return measuredValue; }
    public void setMeasuredValue(BigDecimal measuredValue) { this.measuredValue = measuredValue; }
    public BigDecimal getLowerSpecLimit() { return lowerSpecLimit; }
    public void setLowerSpecLimit(BigDecimal lowerSpecLimit) { this.lowerSpecLimit = lowerSpecLimit; }
    public BigDecimal getUpperSpecLimit() { return upperSpecLimit; }
    public void setUpperSpecLimit(BigDecimal upperSpecLimit) { this.upperSpecLimit = upperSpecLimit; }
    public boolean isPassed() { return passed; }
    public void setPassed(boolean passed) { this.passed = passed; }
    public Instant getInspectedAt() { return inspectedAt; }
    public void setInspectedAt(Instant inspectedAt) { this.inspectedAt = inspectedAt; }
}
