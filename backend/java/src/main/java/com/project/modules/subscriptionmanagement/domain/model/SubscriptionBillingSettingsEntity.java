package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "subscription_billing_settings")
public class SubscriptionBillingSettingsEntity {

    @Id
    @Column(length = 40)
    private String id = "DEFAULT";

    @Column(name = "invoice_prefix", nullable = false, length = 20)
    private String invoicePrefix = "INV";

    @Column(name = "credit_note_prefix", nullable = false, length = 20)
    private String creditNotePrefix = "CN";

    @Column(name = "default_currency", nullable = false, length = 10)
    private String defaultCurrency = "AED";

    @Column(name = "default_payment_terms_days", nullable = false)
    private int defaultPaymentTermsDays = 14;

    @Column(name = "default_trial_days", nullable = false)
    private int defaultTrialDays = 14;

    @Column(name = "trial_expiry_policy", nullable = false, length = 30)
    private String trialExpiryPolicy = "EXPIRE";

    @Column(name = "prevent_repeat_trials", nullable = false)
    private boolean preventRepeatTrials = true;

    @Column(name = "billing_grace_days", nullable = false)
    private int billingGraceDays = 7;

    @Column(name = "billing_timezone", nullable = false, length = 60)
    private String billingTimezone = "UTC";

    @Column(name = "auto_finalize_invoices", nullable = false)
    private boolean autoFinalizeInvoices = true;

    @Column(name = "allow_tenant_self_upgrade", nullable = false)
    private boolean allowTenantSelfUpgrade = true;

    @Column(name = "allow_tenant_self_downgrade", nullable = false)
    private boolean allowTenantSelfDowngrade = true;

    @Column(name = "allow_tenant_self_cancel", nullable = false)
    private boolean allowTenantSelfCancel = true;

    @Column(name = "legal_entity_name", nullable = false, length = 200)
    private String legalEntityName = "Yasrah Enterprise Technologies LLC";

    @Column(name = "legal_entity_address", nullable = false, length = 400)
    private String legalEntityAddress = "Dubai Industrial City, Dubai, UAE";

    @Column(name = "legal_tax_id", nullable = false, length = 80)
    private String legalTaxId = "TRN-100492817400003";

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onSave() { updatedAt = Instant.now(); }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getInvoicePrefix() { return invoicePrefix; }
    public void setInvoicePrefix(String invoicePrefix) { this.invoicePrefix = invoicePrefix; }
    public String getCreditNotePrefix() { return creditNotePrefix; }
    public void setCreditNotePrefix(String creditNotePrefix) { this.creditNotePrefix = creditNotePrefix; }
    public String getDefaultCurrency() { return defaultCurrency; }
    public void setDefaultCurrency(String defaultCurrency) { this.defaultCurrency = defaultCurrency; }
    public int getDefaultPaymentTermsDays() { return defaultPaymentTermsDays; }
    public void setDefaultPaymentTermsDays(int defaultPaymentTermsDays) { this.defaultPaymentTermsDays = defaultPaymentTermsDays; }
    public int getDefaultTrialDays() { return defaultTrialDays; }
    public void setDefaultTrialDays(int defaultTrialDays) { this.defaultTrialDays = defaultTrialDays; }
    public String getTrialExpiryPolicy() { return trialExpiryPolicy; }
    public void setTrialExpiryPolicy(String trialExpiryPolicy) { this.trialExpiryPolicy = trialExpiryPolicy; }
    public boolean isPreventRepeatTrials() { return preventRepeatTrials; }
    public void setPreventRepeatTrials(boolean preventRepeatTrials) { this.preventRepeatTrials = preventRepeatTrials; }
    public int getBillingGraceDays() { return billingGraceDays; }
    public void setBillingGraceDays(int billingGraceDays) { this.billingGraceDays = billingGraceDays; }
    public String getBillingTimezone() { return billingTimezone; }
    public void setBillingTimezone(String billingTimezone) { this.billingTimezone = billingTimezone; }
    public boolean isAutoFinalizeInvoices() { return autoFinalizeInvoices; }
    public void setAutoFinalizeInvoices(boolean autoFinalizeInvoices) { this.autoFinalizeInvoices = autoFinalizeInvoices; }
    public boolean isAllowTenantSelfUpgrade() { return allowTenantSelfUpgrade; }
    public void setAllowTenantSelfUpgrade(boolean allowTenantSelfUpgrade) { this.allowTenantSelfUpgrade = allowTenantSelfUpgrade; }
    public boolean isAllowTenantSelfDowngrade() { return allowTenantSelfDowngrade; }
    public void setAllowTenantSelfDowngrade(boolean allowTenantSelfDowngrade) { this.allowTenantSelfDowngrade = allowTenantSelfDowngrade; }
    public boolean isAllowTenantSelfCancel() { return allowTenantSelfCancel; }
    public void setAllowTenantSelfCancel(boolean allowTenantSelfCancel) { this.allowTenantSelfCancel = allowTenantSelfCancel; }
    public String getLegalEntityName() { return legalEntityName; }
    public void setLegalEntityName(String legalEntityName) { this.legalEntityName = legalEntityName; }
    public String getLegalEntityAddress() { return legalEntityAddress; }
    public void setLegalEntityAddress(String legalEntityAddress) { this.legalEntityAddress = legalEntityAddress; }
    public String getLegalTaxId() { return legalTaxId; }
    public void setLegalTaxId(String legalTaxId) { this.legalTaxId = legalTaxId; }
    public Instant getUpdatedAt() { return updatedAt; }
}
