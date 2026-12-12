package com.project.modules.production.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "machine_telemetry")
public class MachineTelemetryEntity {
    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;
    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;
    @Column(name = "machine_id", nullable = false, columnDefinition = "uuid")
    private UUID machineId;
    @Column(nullable = false, length = 30)
    private String status = "RUNNING";
    @Column(name = "temperature_c", precision = 8, scale = 2)
    private BigDecimal temperatureC;
    @Column(name = "spindle_rpm")
    private Integer spindleRpm;
    @Column(name = "power_kw", precision = 8, scale = 2)
    private BigDecimal powerKw;
    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        if (tenantId == null) tenantId = TenantContext.currentOrDefault();
        if (recordedAt == null) recordedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public UUID getMachineId() { return machineId; }
    public void setMachineId(UUID machineId) { this.machineId = machineId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getTemperatureC() { return temperatureC; }
    public void setTemperatureC(BigDecimal temperatureC) { this.temperatureC = temperatureC; }
    public Integer getSpindleRpm() { return spindleRpm; }
    public void setSpindleRpm(Integer spindleRpm) { this.spindleRpm = spindleRpm; }
    public BigDecimal getPowerKw() { return powerKw; }
    public void setPowerKw(BigDecimal powerKw) { this.powerKw = powerKw; }
    public Instant getRecordedAt() { return recordedAt; }
    public void setRecordedAt(Instant recordedAt) { this.recordedAt = recordedAt; }
}
