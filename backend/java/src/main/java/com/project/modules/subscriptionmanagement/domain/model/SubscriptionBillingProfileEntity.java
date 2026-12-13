package com.project.modules.subscriptionmanagement.domain.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscription_billing_profiles")
public class SubscriptionBillingProfileEntity {

    @Id
    @Column(columnDefinition = "uuid")
    private UUID id;

    @Column(name = "tenant_id", nullable = false, unique = true, columnDefinition = "uuid")
    private UUID tenantId;

    @Column(name = "legal_business_name", nullable = false, length = 200)
    private String legalBusinessName;

    @Column(name = "billing_contact_name", length = 160)
    private String billingContactName;

    @Column(name = "billing_email", nullable = false, length = 200)
    private String billingEmail;

    @Column(name = "billing_phone", length = 50)
    private String billingPhone;

    @Column(name = "address_line1", length = 255)
    private String addressLine1;

    @Column(name = "address_line2", length = 255)
    private String addressLine2;

    @Column(length = 100)
    private String city;

    @Column(name = "state_province", length = 100)
    private String stateProvince;

    @Column(name = "postal_code", length = 30)
    private String postalCode;

    @Column(name = "country_code", nullable = false, length = 10)
    private String countryCode = "AE";

    @Column(name = "tax_registration_number", length = 80)
    private String taxRegistrationNumber;

    @Column(name = "tax_exempt", nullable = false)
    private boolean taxExempt = false;

    @Column(name = "tax_exemption_reason", length = 255)
    private String taxExemptionReason;

    @Column(name = "preferred_currency", nullable = false, length = 10)
    private String preferredCurrency = "AED";

    @Column(name = "invoice_delivery_mode", nullable = false, length = 30)
    private String invoiceDeliveryMode = "EMAIL_AND_PORTAL";

    @Column(name = "payment_method_ref", length = 160)
    private String paymentMethodRef;

    @Column(name = "payment_method_brand", length = 40)
    private String paymentMethodBrand;

    @Column(name = "payment_method_last4", length = 8)
    private String paymentMethodLast4;

    @Column(name = "payment_method_exp", length = 12)
    private String paymentMethodExp;

    @Column(name = "billing_preferences_json", nullable = false, columnDefinition = "TEXT")
    private String billingPreferencesJson = "{}";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        if (id == null) id = UUID.randomUUID();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now(); }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getTenantId() { return tenantId; }
    public void setTenantId(UUID tenantId) { this.tenantId = tenantId; }
    public String getLegalBusinessName() { return legalBusinessName; }
    public void setLegalBusinessName(String legalBusinessName) { this.legalBusinessName = legalBusinessName; }
    public String getBillingContactName() { return billingContactName; }
    public void setBillingContactName(String billingContactName) { this.billingContactName = billingContactName; }
    public String getBillingEmail() { return billingEmail; }
    public void setBillingEmail(String billingEmail) { this.billingEmail = billingEmail; }
    public String getBillingPhone() { return billingPhone; }
    public void setBillingPhone(String billingPhone) { this.billingPhone = billingPhone; }
    public String getAddressLine1() { return addressLine1; }
    public void setAddressLine1(String addressLine1) { this.addressLine1 = addressLine1; }
    public String getAddressLine2() { return addressLine2; }
    public void setAddressLine2(String addressLine2) { this.addressLine2 = addressLine2; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getStateProvince() { return stateProvince; }
    public void setStateProvince(String stateProvince) { this.stateProvince = stateProvince; }
    public String getPostalCode() { return postalCode; }
    public void setPostalCode(String postalCode) { this.postalCode = postalCode; }
    public String getCountryCode() { return countryCode; }
    public void setCountryCode(String countryCode) { this.countryCode = countryCode; }
    public String getTaxRegistrationNumber() { return taxRegistrationNumber; }
    public void setTaxRegistrationNumber(String taxRegistrationNumber) { this.taxRegistrationNumber = taxRegistrationNumber; }
    public boolean isTaxExempt() { return taxExempt; }
    public void setTaxExempt(boolean taxExempt) { this.taxExempt = taxExempt; }
    public String getTaxExemptionReason() { return taxExemptionReason; }
    public void setTaxExemptionReason(String taxExemptionReason) { this.taxExemptionReason = taxExemptionReason; }
    public String getPreferredCurrency() { return preferredCurrency; }
    public void setPreferredCurrency(String preferredCurrency) { this.preferredCurrency = preferredCurrency; }
    public String getInvoiceDeliveryMode() { return invoiceDeliveryMode; }
    public void setInvoiceDeliveryMode(String invoiceDeliveryMode) { this.invoiceDeliveryMode = invoiceDeliveryMode; }
    public String getPaymentMethodRef() { return paymentMethodRef; }
    public void setPaymentMethodRef(String paymentMethodRef) { this.paymentMethodRef = paymentMethodRef; }
    public String getPaymentMethodBrand() { return paymentMethodBrand; }
    public void setPaymentMethodBrand(String paymentMethodBrand) { this.paymentMethodBrand = paymentMethodBrand; }
    public String getPaymentMethodLast4() { return paymentMethodLast4; }
    public void setPaymentMethodLast4(String paymentMethodLast4) { this.paymentMethodLast4 = paymentMethodLast4; }
    public String getPaymentMethodExp() { return paymentMethodExp; }
    public void setPaymentMethodExp(String paymentMethodExp) { this.paymentMethodExp = paymentMethodExp; }
    public String getBillingPreferencesJson() { return billingPreferencesJson; }
    public void setBillingPreferencesJson(String billingPreferencesJson) { this.billingPreferencesJson = billingPreferencesJson; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
