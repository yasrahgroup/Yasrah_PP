package com.project.modules.glassengineering.domain.model;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "glass_bom_routing_rules",
        uniqueConstraints = @UniqueConstraint(name = "uq_glass_bom_routing_rules_tenant_code", columnNames = {"tenant_id", "rule_code"}))
public class GlassBomRoutingRuleEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "rule_code", nullable = false, length = 60)
    private String ruleCode;

    @Column(name = "rule_name", nullable = false, length = 160)
    private String ruleName;

    @Column(name = "glazing_type", nullable = false, length = 30)
    private String glazingType = "ALL";

    @Column(name = "condition_attribute", nullable = false, length = 80)
    private String conditionAttribute;

    @Column(name = "condition_operator", nullable = false, length = 20)
    private String conditionOperator = "EQ";

    @Column(name = "condition_value", length = 160)
    private String conditionValue;

    @Column(name = "target_stage", length = 40)
    private String targetStage;

    @Column(name = "operation_code", length = 60)
    private String operationCode;

    @Column(name = "bom_component_type", length = 60)
    private String bomComponentType;

    @Column(name = "bom_material_code", length = 60)
    private String bomMaterialCode;

    @Column(name = "sequence_order", nullable = false)
    private Integer sequenceOrder = 10;

    @Column(name = "qty_formula", nullable = false, length = 160)
    private String qtyFormula = "1";

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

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
    public String getRuleCode() { return ruleCode; }
    public void setRuleCode(String ruleCode) { this.ruleCode = ruleCode; }
    public String getRuleName() { return ruleName; }
    public void setRuleName(String ruleName) { this.ruleName = ruleName; }
    public String getGlazingType() { return glazingType; }
    public void setGlazingType(String glazingType) { this.glazingType = glazingType; }
    public String getConditionAttribute() { return conditionAttribute; }
    public void setConditionAttribute(String conditionAttribute) { this.conditionAttribute = conditionAttribute; }
    public String getConditionOperator() { return conditionOperator; }
    public void setConditionOperator(String conditionOperator) { this.conditionOperator = conditionOperator; }
    public String getConditionValue() { return conditionValue; }
    public void setConditionValue(String conditionValue) { this.conditionValue = conditionValue; }
    public String getTargetStage() { return targetStage; }
    public void setTargetStage(String targetStage) { this.targetStage = targetStage; }
    public String getOperationCode() { return operationCode; }
    public void setOperationCode(String operationCode) { this.operationCode = operationCode; }
    public String getBomComponentType() { return bomComponentType; }
    public void setBomComponentType(String bomComponentType) { this.bomComponentType = bomComponentType; }
    public String getBomMaterialCode() { return bomMaterialCode; }
    public void setBomMaterialCode(String bomMaterialCode) { this.bomMaterialCode = bomMaterialCode; }
    public Integer getSequenceOrder() { return sequenceOrder; }
    public void setSequenceOrder(Integer sequenceOrder) { this.sequenceOrder = sequenceOrder; }
    public String getQtyFormula() { return qtyFormula; }
    public void setQtyFormula(String qtyFormula) { this.qtyFormula = qtyFormula; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
