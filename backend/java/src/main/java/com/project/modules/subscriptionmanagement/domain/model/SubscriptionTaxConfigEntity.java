package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_tax_configs")
public class SubscriptionTaxConfigEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tax_code", nullable = false, unique = true, length = 40)
    private String taxCode;

    @Column(nullable = false, length = 140)
    private String name;

    @Column(name = "jurisdiction_country", nullable = false, length = 10)
    private String jurisdictionCountry;

    @Column(name = "jurisdiction_state", length = 40)
    private String jurisdictionState;

    @Column(nullable = false, length = 40)
    private String category = "SAAS_SUBSCRIPTION";

    @Column(name = "rate_pct", nullable = false, precision = 6, scale = 3)
    private BigDecimal ratePct = BigDecimal.ZERO;

    @Column(nullable = false)
    private boolean inclusive = false;

    @Column(name = "components_json", nullable = false, columnDefinition = "TEXT")
    private String componentsJson = "[]";

    @Column(name = "registration_number", length = 80)
    private String registrationNumber;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "effective_from", nullable = false)
    private Instant effectiveFrom;

    @Column(name = "effective_until")
    private Instant effectiveUntil;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (effectiveFrom == null) effectiveFrom = now;
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getTaxCode() { return taxCode; }
    public void setTaxCode(String taxCode) { this.taxCode = taxCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getJurisdictionCountry() { return jurisdictionCountry; }
    public void setJurisdictionCountry(String jurisdictionCountry) { this.jurisdictionCountry = jurisdictionCountry; }
    public String getJurisdictionState() { return jurisdictionState; }
    public void setJurisdictionState(String jurisdictionState) { this.jurisdictionState = jurisdictionState; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public BigDecimal getRatePct() { return ratePct; }
    public void setRatePct(BigDecimal ratePct) { this.ratePct = ratePct; }
    public boolean isInclusive() { return inclusive; }
    public void setInclusive(boolean inclusive) { this.inclusive = inclusive; }
    public String getComponentsJson() { return componentsJson; }
    public void setComponentsJson(String componentsJson) { this.componentsJson = componentsJson; }
    public String getRegistrationNumber() { return registrationNumber; }
    public void setRegistrationNumber(String registrationNumber) { this.registrationNumber = registrationNumber; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getEffectiveFrom() { return effectiveFrom; }
    public void setEffectiveFrom(Instant effectiveFrom) { this.effectiveFrom = effectiveFrom; }
    public Instant getEffectiveUntil() { return effectiveUntil; }
    public void setEffectiveUntil(Instant effectiveUntil) { this.effectiveUntil = effectiveUntil; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
