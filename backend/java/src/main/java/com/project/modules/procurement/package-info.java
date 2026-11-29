@org.springframework.modulith.ApplicationModule(
    displayName = "Procurement & Suppliers",
    allowedDependencies = {
        "tenancy::api",
        "authorization::api",
        "authorization::application",
        "featuremanagement::application",
        "auditmanagement::application",
        "platformsettings::domain",
        "security::api",
        "identity::domain"
    }
)
package com.project.modules.procurement;
