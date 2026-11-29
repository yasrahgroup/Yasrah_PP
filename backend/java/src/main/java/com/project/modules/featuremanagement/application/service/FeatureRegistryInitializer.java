package com.project.modules.featuremanagement.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds the default tenant and Centralized Feature Registry entries on startup idempotently.
 */
@Component
@Order(1)
public class FeatureRegistryInitializer implements ApplicationRunner {

    private final PlatformFeatureRepository platformFeatureRepository;
    private final TenantRepository tenantRepository;
    private final ObjectMapper objectMapper;

    public FeatureRegistryInitializer(
            PlatformFeatureRepository platformFeatureRepository,
            TenantRepository tenantRepository,
            ObjectMapper objectMapper
    ) {
        this.platformFeatureRepository = platformFeatureRepository;
        this.tenantRepository = tenantRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        if (!tenantRepository.existsById(TenantContext.DEFAULT_TENANT_ID)) {
            TenantEntity defaultTenant = new TenantEntity();
            defaultTenant.setId(TenantContext.DEFAULT_TENANT_ID);
            defaultTenant.setSlug("default");
            defaultTenant.setName("Default Glass ERP Tenant");
            defaultTenant.setStatus("ACTIVE");
            defaultTenant.setSubscriptionTier("ENTERPRISE");
            defaultTenant.setConfigVersion(1);
            tenantRepository.save(defaultTenant);
        }

        for (FeatureRegistryCatalog.FeatureDefinition def : FeatureRegistryCatalog.defaultDefinitions()) {
            PlatformFeatureEntity entity = platformFeatureRepository.findById(def.featureKey())
                    .orElseGet(PlatformFeatureEntity::new);
            entity.setFeatureKey(def.featureKey());
            entity.setName(def.name());
            entity.setDescription(def.description());
            entity.setParentModule(def.parentModule());
            entity.setParentFeatureKey(def.parentFeatureKey());
            entity.setCategory(def.category());
            entity.setModule(def.isModule());
            entity.setDefaultAvailable(def.defaultAvailable());
            if (entity.getCreatedAt() == null) {
                entity.setGloballyEnabled(true);
            }
            entity.setDependenciesJson(objectMapper.writeValueAsString(def.dependencies()));
            entity.setApiPermissionsJson(objectMapper.writeValueAsString(def.apiPermissions()));
            entity.setUiNavigationJson(objectMapper.writeValueAsString(def.uiNavigation()));
            entity.setStatus(def.status());
            entity.setMetadataJson(objectMapper.writeValueAsString(def.metadata()));
            entity.setSortOrder(def.sortOrder());
            platformFeatureRepository.save(entity);
        }
    }
}
