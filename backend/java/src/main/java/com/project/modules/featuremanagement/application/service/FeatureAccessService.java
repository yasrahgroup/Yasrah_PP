package com.project.modules.featuremanagement.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import com.project.modules.auditmanagement.application.service.SecurityAuditService.AuditEventRequest;
import com.project.modules.featuremanagement.application.dto.FeatureDtos.*;
import com.project.modules.featuremanagement.domain.model.FeatureConfigHistoryEntity;
import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import com.project.modules.featuremanagement.domain.model.TenantFeatureEntity;
import com.project.modules.featuremanagement.infrastructure.repository.FeatureConfigHistoryRepository;
import com.project.modules.featuremanagement.infrastructure.repository.PlatformFeatureRepository;
import com.project.modules.featuremanagement.infrastructure.repository.TenantFeatureRepository;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Centralized multi-company feature enablement engine.
 * Evaluates platform-wide toggles, hierarchical module/feature/subfeature enablement,
 * feature dependencies, effective dates, and tenant config versioning with cache invalidation.
 */
@Service
public class FeatureAccessService {

    private static final TypeReference<List<String>> LIST_STRING_TYPE = new TypeReference<>() {};
    private static final TypeReference<Map<String, Object>> MAP_OBJECT_TYPE = new TypeReference<>() {};

    private final PlatformFeatureRepository platformFeatureRepository;
    private final TenantFeatureRepository tenantFeatureRepository;
    private final FeatureConfigHistoryRepository historyRepository;
    private final TenantRepository tenantRepository;
    private final SecurityAuditService securityAuditService;
    private final ObjectMapper objectMapper;
    private final EntitlementPort entitlementPort;

    // Fallback in-memory stores for pure unit tests without Spring context
    private final Map<String, Boolean> inMemoryGlobalFeatures = new ConcurrentHashMap<>(Map.of(
            "offline_sync", true,
            "glass_cutting_optimizer", true,
            "qc_certificates", true,
            "webhook_integrations", true,
            "multi_tenant_isolation", true
    ));
    private final Map<UUID, Map<String, Boolean>> inMemoryTenantOverrides = new ConcurrentHashMap<>();

    private record CachedTenantFeatures(
            int configVersion,
            EffectiveFeatureSetResponse response,
            Instant cachedAt
    ) {}

    private final Map<UUID, CachedTenantFeatures> cache = new ConcurrentHashMap<>();

    public FeatureAccessService() {
        this.platformFeatureRepository = null;
        this.tenantFeatureRepository = null;
        this.historyRepository = null;
        this.tenantRepository = null;
        this.securityAuditService = null;
        this.objectMapper = new ObjectMapper();
        this.entitlementPort = null;
    }

    @Autowired
    public FeatureAccessService(
            PlatformFeatureRepository platformFeatureRepository,
            TenantFeatureRepository tenantFeatureRepository,
            FeatureConfigHistoryRepository historyRepository,
            TenantRepository tenantRepository,
            SecurityAuditService securityAuditService,
            ObjectMapper objectMapper,
            EntitlementPort entitlementPort
    ) {
        this.platformFeatureRepository = platformFeatureRepository;
        this.tenantFeatureRepository = tenantFeatureRepository;
        this.historyRepository = historyRepository;
        this.tenantRepository = tenantRepository;
        this.securityAuditService = securityAuditService;
        this.objectMapper = objectMapper;
        this.entitlementPort = entitlementPort;
    }

    public boolean isEnabled(String featureKey) {
        return isEnabledForTenant(TenantContext.currentOrDefault(), featureKey);
    }

    public boolean isEnabledForTenant(UUID tenantId, String featureKey) {
        if (platformFeatureRepository == null) {
            boolean global = inMemoryGlobalFeatures.getOrDefault(featureKey, true);
            if (!global) return false;
            return inMemoryTenantOverrides.getOrDefault(tenantId, Map.of()).getOrDefault(featureKey, true);
        }
        EffectiveFeatureSetResponse effective = getEffectiveFeaturesForTenant(tenantId);
        return Boolean.TRUE.equals(effective.features().get(featureKey));
    }

    public Map<String, Boolean> listEffectiveFeatures() {
        if (platformFeatureRepository == null) {
            Map<String, Boolean> result = new ConcurrentHashMap<>();
            inMemoryGlobalFeatures.keySet().forEach(k -> result.put(k, isEnabled(k)));
            return result;
        }
        return getEffectiveFeaturesForTenant(TenantContext.currentOrDefault()).features();
    }

    public int getConfigVersion(UUID tenantId) {
        if (tenantRepository == null) return 1;
        CachedTenantFeatures cached = cache.get(tenantId);
        if (cached != null) return cached.configVersion();
        return tenantRepository.findById(tenantId).map(TenantEntity::getConfigVersion).orElse(1);
    }

    public EffectiveFeatureSetResponse getEffectiveFeaturesForTenant(UUID tenantId) {
        if (platformFeatureRepository == null) {
            Map<String, Boolean> map = listEffectiveFeatures();
            return new EffectiveFeatureSetResponse(tenantId, 1, false, map, List.of(), Map.of());
        }

        TenantEntity tenant = tenantRepository.findById(tenantId).orElse(null);
        int currentVersion = tenant != null ? tenant.getConfigVersion() : 1;
        CachedTenantFeatures cached = cache.get(tenantId);
        if (cached != null && cached.configVersion() == currentVersion) {
            return cached.response();
        }

        EffectiveFeatureSetResponse computed = computeEffectiveFeatures(tenantId, tenant, currentVersion);
        cache.put(tenantId, new CachedTenantFeatures(currentVersion, computed, Instant.now()));
        return computed;
    }

    private EffectiveFeatureSetResponse computeEffectiveFeatures(UUID tenantId, TenantEntity tenant, int version) {
        List<PlatformFeatureEntity> registry = platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc();
        Map<String, PlatformFeatureEntity> byKey = registry.stream()
                .collect(Collectors.toMap(PlatformFeatureEntity::getFeatureKey, f -> f, (a, b) -> a, LinkedHashMap::new));
        Map<String, TenantFeatureEntity> overrides = tenantFeatureRepository.findByTenantId(tenantId).stream()
                .collect(Collectors.toMap(TenantFeatureEntity::getFeatureKey, f -> f, (a, b) -> a));

        Map<String, Object> capabilities = tenant != null ? parseMap(tenant.getCapabilitiesJson()) : Map.of();
        boolean isDemo = tenant != null && tenant.isDemo();
        boolean tenantActive = tenant == null || !"DEACTIVATED".equalsIgnoreCase(tenant.getStatus()) && !"SUSPENDED".equalsIgnoreCase(tenant.getStatus());

        Instant now = Instant.now();
        Map<String, Boolean> memo = new HashMap<>();
        for (PlatformFeatureEntity feature : registry) {
            evaluateEffective(feature.getFeatureKey(), byKey, overrides, capabilities, tenantActive, now, memo, new HashSet<>());
        }

        Map<String, Boolean> flat = new LinkedHashMap<>();
        List<EffectiveFeatureItem> details = new ArrayList<>();
        for (PlatformFeatureEntity f : registry) {
            TenantFeatureEntity tf = overrides.get(f.getFeatureKey());
            boolean tenantEnabled = tf != null ? tf.isEnabled() : f.isDefaultAvailable();
            boolean eff = Boolean.TRUE.equals(memo.get(f.getFeatureKey()));
            // Subscription entitlement gate: a feature is only effective when the
            // tenant's plan includes it and the subscription is in a usable state.
            // Tenant overrides can restrict but never grant beyond the plan.
            if (eff && entitlementPort != null) {
                eff = entitlementPort.isFeatureEntitled(tenantId, f.getFeatureKey());
            }
            flat.put(f.getFeatureKey(), eff);
            details.add(new EffectiveFeatureItem(
                    f.getFeatureKey(),
                    f.getName(),
                    f.getDescription(),
                    f.getParentModule(),
                    f.getParentFeatureKey(),
                    f.getCategory(),
                    f.isModule(),
                    f.isGloballyEnabled(),
                    tenantEnabled,
                    eff,
                    tf != null ? tf.getAvailabilityStatus() : f.getStatus(),
                    resolveDependencies(f, capabilities),
                    parseList(f.getUiNavigationJson()),
                    tf != null && tf.getConfigJson() != null ? parseMap(tf.getConfigJson()) : parseMap(f.getMetadataJson()),
                    tf != null ? tf.getEffectiveFrom() : null,
                    tf != null ? tf.getEffectiveUntil() : null
            ));
        }

        return new EffectiveFeatureSetResponse(tenantId, version, isDemo, flat, details, capabilities);
    }

    private boolean evaluateEffective(
            String key,
            Map<String, PlatformFeatureEntity> byKey,
            Map<String, TenantFeatureEntity> overrides,
            Map<String, Object> capabilities,
            boolean tenantActive,
            Instant now,
            Map<String, Boolean> memo,
            Set<String> visiting
    ) {
        if (memo.containsKey(key)) return memo.get(key);
        if (!visiting.add(key)) return false;

        PlatformFeatureEntity f = byKey.get(key);
        if (f == null || !tenantActive || !f.isGloballyEnabled() || "DISABLED".equalsIgnoreCase(f.getStatus())) {
            memo.put(key, false);
            return false;
        }

        TenantFeatureEntity tf = overrides.get(key);
        boolean rawEnabled = tf != null ? tf.isEnabled() : f.isDefaultAvailable();
        if (!rawEnabled) {
            memo.put(key, false);
            return false;
        }
        if (tf != null) {
            if ("DISABLED".equalsIgnoreCase(tf.getAvailabilityStatus())) {
                memo.put(key, false);
                return false;
            }
            if (tf.getEffectiveFrom() != null && tf.getEffectiveFrom().isAfter(now)) {
                memo.put(key, false);
                return false;
            }
            if (tf.getEffectiveUntil() != null && tf.getEffectiveUntil().isBefore(now)) {
                memo.put(key, false);
                return false;
            }
        }

        // Parent module check
        if (!f.isModule() && f.getParentModule() != null && !f.getParentModule().equals(key) && byKey.containsKey(f.getParentModule())) {
            if (!evaluateEffective(f.getParentModule(), byKey, overrides, capabilities, tenantActive, now, memo, visiting)) {
                memo.put(key, false);
                return false;
            }
        }

        // Parent subfeature check
        if (f.getParentFeatureKey() != null && byKey.containsKey(f.getParentFeatureKey())) {
            if (!evaluateEffective(f.getParentFeatureKey(), byKey, overrides, capabilities, tenantActive, now, memo, visiting)) {
                memo.put(key, false);
                return false;
            }
        }

        // Dependency check
        for (String dep : resolveDependencies(f, capabilities)) {
            if (byKey.containsKey(dep) && !evaluateEffective(dep, byKey, overrides, capabilities, tenantActive, now, memo, visiting)) {
                memo.put(key, false);
                return false;
            }
        }

        visiting.remove(key);
        memo.put(key, true);
        return true;
    }

    private List<String> resolveDependencies(PlatformFeatureEntity feature, Map<String, Object> capabilities) {
        if ("FINANCE.CUSTOMER_INVOICE".equals(feature.getFeatureKey())) {
            Object trigger = capabilities != null ? capabilities.get("invoiceTrigger") : null;
            if ("DELIVERY_CONFIRMATION".equals(String.valueOf(trigger))) {
                return List.of("DISPATCH.DELIVERY");
            }
            return List.of("SALES.QUOTATION");
        }
        return parseList(feature.getDependenciesJson());
    }

    public List<FeatureRegistryItem> listRegistry() {
        if (platformFeatureRepository == null) return List.of();
        return platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc().stream()
                .map(this::toRegistryItem)
                .toList();
    }

    @Transactional
    public FeatureRegistryItem registerFeature(RegisterFeatureRequest req) {
        if (req.featureKey() == null || req.featureKey().isBlank()) {
            throw new IllegalArgumentException("featureKey is required");
        }
        String key = req.featureKey().trim().toUpperCase();
        PlatformFeatureEntity entity = platformFeatureRepository.findById(key).orElseGet(PlatformFeatureEntity::new);
        entity.setFeatureKey(key);
        entity.setName(req.name() != null && !req.name().isBlank() ? req.name().trim() : key);
        entity.setDescription(req.description() != null ? req.description().trim() : "");
        entity.setParentModule(req.parentModule() != null ? req.parentModule().trim().toUpperCase() : "CUSTOM");
        entity.setParentFeatureKey(req.parentFeatureKey());
        entity.setCategory(req.category() != null ? req.category().trim().toUpperCase() : "CORE");
        entity.setModule(req.isModule());
        entity.setDefaultAvailable(req.defaultAvailable());
        entity.setDependenciesJson(toJson(req.dependencies() != null ? req.dependencies() : List.of()));
        entity.setApiPermissionsJson(toJson(req.apiPermissions() != null ? req.apiPermissions() : List.of()));
        entity.setUiNavigationJson(toJson(req.uiNavigation() != null ? req.uiNavigation() : List.of()));
        entity.setStatus(req.status() != null ? req.status() : "ACTIVE");
        entity.setMetadataJson(toJson(req.metadata() != null ? req.metadata() : Map.of()));
        entity.setSortOrder(req.sortOrder());
        PlatformFeatureEntity saved = platformFeatureRepository.save(entity);
        cache.clear();
        return toRegistryItem(saved);
    }

    @Transactional
    public Map<String, Boolean> setGlobalFeature(String featureKey, boolean enabled) {
        return setGlobalFeature(featureKey, enabled, null, "system", "Global toggle");
    }

    @Transactional
    public Map<String, Boolean> setGlobalFeature(String featureKey, boolean enabled, UUID adminId, String adminUsername, String reason) {
        if (platformFeatureRepository == null) {
            inMemoryGlobalFeatures.put(featureKey, enabled);
            return Map.copyOf(inMemoryGlobalFeatures);
        }
        PlatformFeatureEntity entity = platformFeatureRepository.findById(featureKey)
                .orElseThrow(() -> new IllegalArgumentException("Unknown feature key: " + featureKey));
        boolean prev = entity.isGloballyEnabled();
        entity.setGloballyEnabled(enabled);
        platformFeatureRepository.save(entity);
        cache.clear();

        if (securityAuditService != null) {
            securityAuditService.recordAudit(new AuditEventRequest(
                    adminId, adminUsername, null, null,
                    entity.getParentModule(), featureKey,
                    String.valueOf(prev), String.valueOf(enabled),
                    null, reason, "PLATFORM_ADMIN", "SUCCESS",
                    "GLOBAL_FEATURE_TOGGLED", null,
                    Map.of("featureKey", featureKey, "previousEnabled", prev, "newEnabled", enabled)
            ));
        }

        Map<String, Boolean> result = new LinkedHashMap<>();
        platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc()
                .forEach(f -> result.put(f.getFeatureKey(), f.isGloballyEnabled()));
        return result;
    }

    @Transactional
    public EffectiveFeatureSetResponse updateCompanyFeatures(
            UUID tenantId,
            UpdateCompanyFeaturesRequest request,
            UUID adminUserId,
            String adminUsername
    ) {
        TenantEntity tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + tenantId));

        List<PlatformFeatureEntity> registry = platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc();
        Map<String, PlatformFeatureEntity> byKey = registry.stream()
                .collect(Collectors.toMap(PlatformFeatureEntity::getFeatureKey, f -> f));
        Map<String, TenantFeatureEntity> existing = tenantFeatureRepository.findByTenantId(tenantId).stream()
                .collect(Collectors.toMap(TenantFeatureEntity::getFeatureKey, f -> f));

        Map<String, Object> nextCapabilities = new LinkedHashMap<>(parseMap(tenant.getCapabilitiesJson()));
        if (request.companyCapabilities() != null) {
            nextCapabilities.putAll(request.companyCapabilities());
        }

        // Build proposed raw enablement state without silently enabling unrelated features
        Map<String, Boolean> proposedState = new LinkedHashMap<>();
        for (PlatformFeatureEntity f : registry) {
            TenantFeatureEntity tf = existing.get(f.getFeatureKey());
            proposedState.put(f.getFeatureKey(), tf != null ? tf.isEnabled() : f.isDefaultAvailable());
        }

        List<FeatureUpdateEntry> updates = request.features() != null ? request.features() : List.of();
        for (FeatureUpdateEntry entry : updates) {
            if (!byKey.containsKey(entry.featureKey())) {
                throw new IllegalArgumentException("Unknown feature key in registry: " + entry.featureKey());
            }
            proposedState.put(entry.featureKey(), entry.enabled());
        }

        String correlationId = MDC.get("correlationId");
        if (correlationId == null || correlationId.isBlank()) {
            correlationId = UUID.randomUUID().toString();
        }

        // Validate hierarchy & dependencies for every feature that will be enabled
        for (FeatureUpdateEntry entry : updates) {
            if (!entry.enabled()) continue;
            PlatformFeatureEntity f = byKey.get(entry.featureKey());
            if (!f.isGloballyEnabled()) {
                String msg = "Feature '" + f.getName() + "' (" + f.getFeatureKey() + ") is disabled at the platform level.";
                recordFeatureFailure(adminUserId, adminUsername, tenantId, f.getParentModule(), f.getFeatureKey(), request.reason(), correlationId, msg);
                throw new FeatureConfigurationException(msg, f.getFeatureKey(), List.of());
            }
            if (!f.isModule() && f.getParentModule() != null && byKey.containsKey(f.getParentModule())) {
                if (!Boolean.TRUE.equals(proposedState.get(f.getParentModule()))) {
                    String msg = "Cannot enable '" + f.getName() + "' because parent module '" + f.getParentModule() + "' is disabled.";
                    recordFeatureFailure(adminUserId, adminUsername, tenantId, f.getParentModule(), f.getFeatureKey(), request.reason(), correlationId, msg);
                    throw new FeatureConfigurationException(msg, f.getFeatureKey(), List.of(f.getParentModule()));
                }
            }
            if (f.getParentFeatureKey() != null && byKey.containsKey(f.getParentFeatureKey())) {
                if (!Boolean.TRUE.equals(proposedState.get(f.getParentFeatureKey()))) {
                    String msg = "Cannot enable '" + f.getName() + "' because parent feature '" + f.getParentFeatureKey() + "' is disabled.";
                    recordFeatureFailure(adminUserId, adminUsername, tenantId, f.getParentModule(), f.getFeatureKey(), request.reason(), correlationId, msg);
                    throw new FeatureConfigurationException(msg, f.getFeatureKey(), List.of(f.getParentFeatureKey()));
                }
            }
            List<String> deps = resolveDependencies(f, nextCapabilities);
            List<String> missing = deps.stream()
                    .filter(dep -> byKey.containsKey(dep) && !Boolean.TRUE.equals(proposedState.get(dep)))
                    .toList();
            if (!missing.isEmpty()) {
                String msg = "Cannot enable '" + f.getName() + "' because required dependencies are disabled: " + String.join(", ", missing);
                recordFeatureFailure(adminUserId, adminUsername, tenantId, f.getParentModule(), f.getFeatureKey(), request.reason(), correlationId, msg);
                throw new FeatureConfigurationException(msg, f.getFeatureKey(), missing);
            }
        }

        int nextVersion = tenant.getConfigVersion() + 1;
        tenant.setConfigVersion(nextVersion);
        tenant.setCapabilitiesJson(toJson(nextCapabilities));
        tenant.setUpdatedBy(adminUserId);
        tenantRepository.save(tenant);

        List<FeatureConfigHistoryEntity> historyEntries = new ArrayList<>();
        for (FeatureUpdateEntry entry : updates) {
            TenantFeatureEntity tf = existing.getOrDefault(entry.featureKey(), new TenantFeatureEntity());
            Boolean prevEnabled = existing.containsKey(entry.featureKey()) ? tf.isEnabled()
                    : byKey.get(entry.featureKey()).isDefaultAvailable();
            String prevConfig = tf.getConfigJson();

            tf.setTenantId(tenantId);
            tf.setFeatureKey(entry.featureKey());
            tf.setEnabled(entry.enabled());
            if (entry.availabilityStatus() != null) {
                tf.setAvailabilityStatus(entry.availabilityStatus());
            }
            if (entry.config() != null) {
                tf.setConfigJson(toJson(entry.config()));
            }
            tf.setEffectiveFrom(entry.effectiveFrom());
            tf.setEffectiveUntil(entry.effectiveUntil());
            tf.setUpdatedBy(adminUserId);
            tenantFeatureRepository.save(tf);

            if (!Objects.equals(prevEnabled, entry.enabled()) || entry.config() != null) {
                PlatformFeatureEntity meta = byKey.get(entry.featureKey());
                FeatureConfigHistoryEntity h = new FeatureConfigHistoryEntity();
                h.setTenantId(tenantId);
                h.setConfigVersion(nextVersion);
                h.setFeatureKey(entry.featureKey());
                h.setModuleName(meta != null ? meta.getParentModule() : null);
                h.setAction(Boolean.TRUE.equals(entry.enabled()) ? "ENABLED" : "DISABLED");
                h.setPreviousEnabled(prevEnabled);
                h.setNewEnabled(entry.enabled());
                h.setPreviousConfigJson(prevConfig);
                h.setNewConfigJson(tf.getConfigJson());
                h.setChangedByUserId(adminUserId);
                h.setChangedByUsername(adminUsername);
                h.setCorrelationId(correlationId);
                h.setActionSource("PLATFORM_ADMIN");
                h.setOutcome("SUCCESS");
                h.setReason(request.reason());
                historyEntries.add(h);

                if (securityAuditService != null) {
                    securityAuditService.recordAudit(new AuditEventRequest(
                            adminUserId, adminUsername, null, tenantId,
                            meta != null ? meta.getParentModule() : null,
                            entry.featureKey(),
                            String.valueOf(prevEnabled), String.valueOf(entry.enabled()),
                            correlationId, request.reason(), "PLATFORM_ADMIN", "SUCCESS",
                            "COMPANY_FEATURE_CHANGED", null,
                            Map.of("configVersion", nextVersion, "action", h.getAction())
                    ));
                }
            }
        }
        if (!historyEntries.isEmpty()) {
            historyRepository.saveAll(historyEntries);
        }

        cache.remove(tenantId);
        if (securityAuditService != null) {
            securityAuditService.recordAudit(new AuditEventRequest(
                    adminUserId, adminUsername, null, tenantId,
                    "FEATURE_MANAGEMENT", null,
                    "v" + (nextVersion - 1), "v" + nextVersion,
                    correlationId, request.reason(), "PLATFORM_ADMIN", "SUCCESS",
                    "COMPANY_FEATURES_UPDATED", null,
                    Map.of("tenantId", tenantId.toString(), "configVersion", nextVersion,
                            "updatedCount", updates.size())
            ));
        }
        return getEffectiveFeaturesForTenant(tenantId);
    }

    private void recordFeatureFailure(
            UUID adminUserId, String adminUsername, UUID tenantId,
            String moduleName, String featureKey, String reason, String correlationId, String error
    ) {
        if (securityAuditService != null) {
            securityAuditService.recordAudit(new AuditEventRequest(
                    adminUserId, adminUsername, null, tenantId,
                    moduleName, featureKey,
                    null, "true",
                    correlationId, reason, "PLATFORM_ADMIN", "FAILURE",
                    "COMPANY_FEATURES_UPDATE_FAILED", null,
                    Map.of("error", error)
            ));
        }
    }

    @Transactional
    public EffectiveFeatureSetResponse applyDemoPreset(UUID tenantId, String preset, UUID adminUserId, String adminUsername) {
        TenantEntity tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new IllegalArgumentException("Company not found: " + tenantId));
        tenant.setDemo(true);
        tenantRepository.save(tenant);

        String normalizedPreset = preset != null ? preset.trim().toUpperCase(Locale.ROOT) : "FULL_DEMO";
        Set<String> enabledSet;
        if ("MINIMAL_GLASS".equals(normalizedPreset) || "MINIMAL_STARTER".equals(normalizedPreset)) {
            enabledSet = Set.of("SALES", "SALES.ENQUIRY_MANAGEMENT", "SALES.QUOTATION",
                    "PRODUCTION", "PRODUCTION.WORK_ORDER", "PRODUCTION.JOB_CARD", "PRODUCTION.QR_SCANNING",
                    "REPORTS", "REPORTS.PRODUCTION_DASHBOARD", "ORGANIZATION", "ORGANIZATION.USER_MANAGEMENT", "ORGANIZATION.SETTINGS");
        } else if ("PRODUCTION_ONLY".equals(normalizedPreset)) {
            enabledSet = Set.of(
                    "PRODUCTION", "PRODUCTION.WORK_ORDER", "PRODUCTION.JOB_CARD", "PRODUCTION.QR_SCANNING",
                    "PRODUCTION.QR_SCANNING.OFFLINE_MODE", "PRODUCTION.SHIFT_HANDOVER", "PRODUCTION.WORK_CENTER_DOWNTIME",
                    "QUALITY", "QUALITY.INSPECTION", "QUALITY.REWORK",
                    "INVENTORY", "INVENTORY.STOCK_MANAGEMENT",
                    "REPORTS", "REPORTS.PRODUCTION_DASHBOARD",
                    "ORGANIZATION", "ORGANIZATION.MASTER_DATA", "ORGANIZATION.USER_MANAGEMENT", "ORGANIZATION.SETTINGS"
            );
        } else {
            // FULL_DEMO
            enabledSet = platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc().stream()
                    .filter(PlatformFeatureEntity::isGloballyEnabled)
                    .map(PlatformFeatureEntity::getFeatureKey)
                    .collect(Collectors.toSet());
        }

        List<FeatureUpdateEntry> entries = platformFeatureRepository.findAllByOrderBySortOrderAscFeatureKeyAsc().stream()
                .map(f -> new FeatureUpdateEntry(f.getFeatureKey(), enabledSet.contains(f.getFeatureKey()), "ACTIVE", null, null, null))
                .toList();

        return updateCompanyFeatures(tenantId, new UpdateCompanyFeaturesRequest(entries, Map.of("demoPreset", normalizedPreset), "Applied demo preset: " + normalizedPreset), adminUserId, adminUsername);
    }

    public List<FeatureHistoryItem> getFeatureHistory(UUID tenantId) {
        if (historyRepository == null) return List.of();
        return historyRepository.findTop100ByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(h -> new FeatureHistoryItem(
                        h.getId(), h.getTenantId(), h.getConfigVersion(), h.getFeatureKey(),
                        h.getModuleName(), h.getAction(), h.getPreviousEnabled(), h.getNewEnabled(),
                        h.getChangedByUsername(), h.getChangedByRole(), h.getCorrelationId(),
                        h.getActionSource(), h.getOutcome(), h.getReason(), h.getCreatedAt()
                ))
                .toList();
    }

    public void invalidateCache(UUID tenantId) {
        if (tenantId == null) {
            cache.clear();
        } else {
            cache.remove(tenantId);
        }
    }

    private FeatureRegistryItem toRegistryItem(PlatformFeatureEntity f) {
        return new FeatureRegistryItem(
                f.getFeatureKey(),
                f.getName(),
                f.getDescription(),
                f.getParentModule(),
                f.getParentFeatureKey(),
                f.getCategory(),
                f.isModule(),
                f.isDefaultAvailable(),
                f.isGloballyEnabled(),
                parseList(f.getDependenciesJson()),
                parseList(f.getApiPermissionsJson()),
                parseList(f.getUiNavigationJson()),
                f.getStatus(),
                parseMap(f.getMetadataJson()),
                f.getSortOrder()
        );
    }

    private List<String> parseList(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, LIST_STRING_TYPE);
        } catch (Exception e) {
            return List.of();
        }
    }

    private Map<String, Object> parseMap(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, MAP_OBJECT_TYPE);
        } catch (Exception e) {
            return Map.of();
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "{}";
        }
    }
}
