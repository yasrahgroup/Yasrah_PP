package com.project.modules.subscriptionmanagement.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

/**
 * Commercial Plan Administration Service.
 * Enforces immutable published plan versions: editing a plan creates a new version
 * snapshot when published, so active subscribers pinned to older versions never
 * silently change pricing or entitlements.
 */
@Service
public class PlanAdministrationService {

    private static final Set<String> VALID_CYCLES = Set.of("MONTHLY", "QUARTERLY", "HALF_YEARLY", "ANNUAL", "CUSTOM");
    private static final Set<String> VALID_MODELS = Set.of("FLAT", "PER_SEAT", "TIERED", "USAGE_BASED", "HYBRID");

    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionPlanFeatureRepository planFeatureRepository;
    private final SubscriptionPlanQuotaRepository planQuotaRepository;
    private final SubscriptionPlanVersionRepository planVersionRepository;
    private final TenantSubscriptionRepository tenantSubscriptionRepository;
    private final SubscriptionAuditService auditService;
    private final ObjectMapper objectMapper;

    public PlanAdministrationService(
            SubscriptionPlanRepository planRepository,
            SubscriptionPlanFeatureRepository planFeatureRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            SubscriptionPlanVersionRepository planVersionRepository,
            TenantSubscriptionRepository tenantSubscriptionRepository,
            SubscriptionAuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.planRepository = planRepository;
        this.planFeatureRepository = planFeatureRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.planVersionRepository = planVersionRepository;
        this.tenantSubscriptionRepository = tenantSubscriptionRepository;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record QuotaConfigInput(
            String quotaCode,
            Long quotaLimit,
            String resetPeriod,
            Integer softWarningPct,
            String enforcementPolicy,
            BigDecimal overageUnitPrice
    ) {}

    public record PlanUpsertRequest(
            String planCode,
            String name,
            String description,
            String tier,
            String pricingModel,
            String billingCycle,
            String currency,
            BigDecimal price,
            BigDecimal setupFee,
            BigDecimal introPrice,
            Integer introCycles,
            BigDecimal overageRate,
            boolean taxInclusive,
            String defaultTaxCode,
            boolean trialEligible,
            int trialDays,
            boolean publiclyVisible,
            int sortOrder,
            BigDecimal scheduledPrice,
            Instant scheduledPriceEffectiveAt,
            List<String> featureKeys,
            List<QuotaConfigInput> quotas
    ) {}

    public record PlanDetailView(
            UUID id,
            String planCode,
            String name,
            String description,
            String tier,
            String pricingModel,
            String billingCycle,
            String currency,
            BigDecimal price,
            BigDecimal setupFee,
            BigDecimal introPrice,
            Integer introCycles,
            BigDecimal overageRate,
            boolean taxInclusive,
            String defaultTaxCode,
            boolean trialEligible,
            int trialDays,
            boolean publiclyVisible,
            int sortOrder,
            String status,
            int version,
            BigDecimal scheduledPrice,
            Instant scheduledPriceEffectiveAt,
            List<String> featureKeys,
            List<QuotaConfigInput> quotas,
            long activeSubscriberCount,
            List<SubscriptionPlanVersionEntity> versions
    ) {}

    public record VersionComparison(
            String planCode,
            int fromVersion,
            int toVersion,
            BigDecimal fromPrice,
            BigDecimal toPrice,
            BigDecimal priceDelta,
            List<String> addedFeatures,
            List<String> removedFeatures,
            Map<String, String> changedQuotas
    ) {}

    public record PublishImpactPreview(
            String planCode,
            int currentVersion,
            int nextVersion,
            long activeSubscribersPinnedToOlderVersions,
            boolean existingSubscribersAutoMigrated,
            String summary
    ) {}

    @Transactional(readOnly = true)
    public List<PlanDetailView> listAllPlans(boolean includeArchived) {
        return planRepository.findAll().stream()
                .filter(p -> includeArchived || !"ARCHIVED".equalsIgnoreCase(p.getStatus()))
                .sorted(Comparator.comparingInt(SubscriptionPlanEntity::getSortOrder)
                        .thenComparing(SubscriptionPlanEntity::getPlanCode))
                .map(this::toDetailView)
                .toList();
    }

    @Transactional(readOnly = true)
    public PlanDetailView getPlan(String planCode) {
        SubscriptionPlanEntity plan = findPlanByCodeOrThrow(planCode);
        return toDetailView(plan);
    }

    @Transactional
    public PlanDetailView createPlan(PlanUpsertRequest req, UUID actorId, String actorUsername) {
        validatePlanRequest(req);
        String code = req.planCode().trim().toUpperCase(Locale.ROOT);
        if (planRepository.findByPlanCodeIgnoreCase(code).isPresent()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Plan code already exists: " + code);
        }

        SubscriptionPlanEntity plan = new SubscriptionPlanEntity();
        plan.setPlanCode(code);
        applyFields(plan, req);
        plan.setStatus("DRAFT");
        plan.setVersion(1);
        SubscriptionPlanEntity saved = planRepository.saveAndFlush(plan);

        syncFeaturesAndQuotas(saved, req.featureKeys(), req.quotas());
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "PLAN_CREATED", "SUBSCRIPTION_PLAN", saved.getPlanCode(),
                null, Map.of("plan_code", saved.getPlanCode(), "price", saved.getPrice(), "status", saved.getStatus()),
                "Created plan draft");
        return toDetailView(saved);
    }

    @Transactional
    public PlanDetailView updatePlan(String planCode, PlanUpsertRequest req, UUID actorId, String actorUsername) {
        validatePlanRequest(req);
        SubscriptionPlanEntity plan = findPlanByCodeOrThrow(planCode);
        Map<String, Object> before = Map.of(
                "name", plan.getName(),
                "price", plan.getPrice(),
                "billing_cycle", plan.getBillingCycle(),
                "status", plan.getStatus(),
                "version", plan.getVersion()
        );
        applyFields(plan, req);
        SubscriptionPlanEntity saved = planRepository.saveAndFlush(plan);
        syncFeaturesAndQuotas(saved, req.featureKeys(), req.quotas());

        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "PLAN_UPDATED", "SUBSCRIPTION_PLAN", saved.getPlanCode(),
                before, Map.of("name", saved.getName(), "price", saved.getPrice(), "status", saved.getStatus()),
                "Updated plan draft metadata (active subscribers remain pinned to their published version snapshot)");
        return toDetailView(saved);
    }

    /**
     * Publishes the current plan configuration as a new immutable SubscriptionPlanVersionEntity
     * and sets plan status to ACTIVE. Existing subscribers remain pinned to their assigned
     * planVersionId unless explicitly migrated.
     */
    @Transactional
    public PlanDetailView publishPlan(String planCode, String changeSummary, UUID actorId, String actorUsername) {
        SubscriptionPlanEntity plan = findPlanByCodeOrThrow(planCode);
        int nextVersion = planVersionRepository.findTopByPlanCodeOrderByVersionNumberDesc(plan.getPlanCode())
                .map(v -> v.getVersionNumber() + 1)
                .orElse(Math.max(1, plan.getVersion()));

        List<String> features = planFeatureRepository.findFeatureKeysByPlanId(plan.getId());
        List<QuotaConfigInput> quotas = planQuotaRepository.findByPlanId(plan.getId()).stream()
                .map(this::toQuotaInput)
                .toList();

        SubscriptionPlanVersionEntity snapshot = new SubscriptionPlanVersionEntity();
        snapshot.setPlanId(plan.getId());
        snapshot.setPlanCode(plan.getPlanCode());
        snapshot.setVersionNumber(nextVersion);
        snapshot.setStatus("PUBLISHED");
        snapshot.setName(plan.getName());
        snapshot.setDescription(plan.getDescription());
        snapshot.setPricingModel(plan.getPricingModel());
        snapshot.setBillingCycle(plan.getBillingCycle());
        snapshot.setCurrency(plan.getCurrency());
        snapshot.setPrice(plan.getPrice());
        snapshot.setSetupFee(plan.getSetupFee());
        snapshot.setIntroPrice(plan.getIntroPrice());
        snapshot.setIntroCycles(plan.getIntroCycles());
        snapshot.setOverageRate(plan.getOverageRate());
        snapshot.setTaxInclusive(plan.isTaxInclusive());
        snapshot.setTrialEligible(plan.isTrialEligible());
        snapshot.setTrialDays(plan.getTrialDays());
        snapshot.setFeaturesJson(writeJsonSafe(features));
        snapshot.setQuotasJson(writeJsonSafe(quotas));
        snapshot.setEffectiveFrom(Instant.now());
        snapshot.setPublishedBy(actorId);
        snapshot.setPublishedByUsername(actorUsername != null ? actorUsername : "platform-admin");
        snapshot.setChangeSummary(changeSummary != null && !changeSummary.isBlank()
                ? changeSummary : "Published plan version v" + nextVersion);
        planVersionRepository.saveAndFlush(snapshot);

        plan.setVersion(nextVersion);
        plan.setStatus("ACTIVE");
        SubscriptionPlanEntity saved = planRepository.saveAndFlush(plan);

        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "PLAN_PUBLISHED", "SUBSCRIPTION_PLAN_VERSION", saved.getPlanCode() + ":v" + nextVersion,
                null, Map.of("plan_code", saved.getPlanCode(), "version", nextVersion, "price", saved.getPrice()),
                snapshot.getChangeSummary());
        return toDetailView(saved);
    }

    @Transactional
    public PlanDetailView duplicatePlan(String sourcePlanCode, String newPlanCode, String newName, UUID actorId, String actorUsername) {
        SubscriptionPlanEntity src = findPlanByCodeOrThrow(sourcePlanCode);
        String targetCode = newPlanCode != null ? newPlanCode.trim().toUpperCase(Locale.ROOT) : src.getPlanCode() + "_COPY";
        if (planRepository.findByPlanCodeIgnoreCase(targetCode).isPresent()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                    "Target plan code already exists: " + targetCode);
        }
        List<String> features = planFeatureRepository.findFeatureKeysByPlanId(src.getId());
        List<QuotaConfigInput> quotas = planQuotaRepository.findByPlanId(src.getId()).stream()
                .map(this::toQuotaInput).toList();
        PlanUpsertRequest req = new PlanUpsertRequest(
                targetCode,
                newName != null && !newName.isBlank() ? newName.trim() : src.getName() + " (Copy)",
                src.getDescription(),
                src.getTier(),
                src.getPricingModel(),
                src.getBillingCycle(),
                src.getCurrency(),
                src.getPrice(),
                src.getSetupFee(),
                src.getIntroPrice(),
                src.getIntroCycles(),
                src.getOverageRate(),
                src.isTaxInclusive(),
                src.getDefaultTaxCode(),
                src.isTrialEligible(),
                src.getTrialDays(),
                false,
                src.getSortOrder() + 1,
                null,
                null,
                features,
                quotas
        );
        return createPlan(req, actorId, actorUsername);
    }

    @Transactional
    public PlanDetailView changePlanStatus(String planCode, String newStatus, UUID actorId, String actorUsername, String reason) {
        SubscriptionPlanEntity plan = findPlanByCodeOrThrow(planCode);
        String target = newStatus == null ? "" : newStatus.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED").contains(target)) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Invalid plan status: " + target);
        }
        String prev = plan.getStatus();
        plan.setStatus(target);
        if ("ARCHIVED".equals(target) || "INACTIVE".equals(target)) {
            plan.setPubliclyVisible(false);
        }
        SubscriptionPlanEntity saved = planRepository.saveAndFlush(plan);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "PLAN_STATUS_CHANGED", "SUBSCRIPTION_PLAN", saved.getPlanCode(),
                Map.of("status", prev), Map.of("status", target), reason);
        return toDetailView(saved);
    }

    @Transactional(readOnly = true)
    public PublishImpactPreview previewPublishImpact(String planCode) {
        SubscriptionPlanEntity plan = findPlanByCodeOrThrow(planCode);
        int nextVersion = planVersionRepository.findTopByPlanCodeOrderByVersionNumberDesc(plan.getPlanCode())
                .map(v -> v.getVersionNumber() + 1)
                .orElse(plan.getVersion() + 1);
        long subscribers = tenantSubscriptionRepository.findAll().stream()
                .filter(s -> plan.getPlanCode().equalsIgnoreCase(s.getPlanCode()))
                .filter(s -> Set.of("ACTIVE", "TRIAL", "PAST_DUE").contains(s.getStatus()))
                .count();
        return new PublishImpactPreview(
                plan.getPlanCode(),
                plan.getVersion(),
                nextVersion,
                subscribers,
                false,
                subscribers == 0
                        ? "No active subscribers on this plan. Publishing v" + nextVersion + " takes effect immediately for new signups."
                        : subscribers + " active subscriber(s) remain grandfathered on their pinned version snapshot; only new/migrated subscriptions receive v" + nextVersion + "."
        );
    }

    @Transactional(readOnly = true)
    public VersionComparison compareVersions(String planCode, int v1, int v2) {
        SubscriptionPlanVersionEntity from = planVersionRepository.findByPlanCodeAndVersionNumber(planCode.toUpperCase(Locale.ROOT), v1)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Plan version not found: v" + v1));
        SubscriptionPlanVersionEntity to = planVersionRepository.findByPlanCodeAndVersionNumber(planCode.toUpperCase(Locale.ROOT), v2)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Plan version not found: v" + v2));

        Set<String> f1 = new HashSet<>(readListSafe(from.getFeaturesJson()));
        Set<String> f2 = new HashSet<>(readListSafe(to.getFeaturesJson()));
        List<String> added = f2.stream().filter(k -> !f1.contains(k)).sorted().toList();
        List<String> removed = f1.stream().filter(k -> !f2.contains(k)).sorted().toList();

        Map<String, Long> q1 = readQuotasMapSafe(from.getQuotasJson());
        Map<String, Long> q2 = readQuotasMapSafe(to.getQuotasJson());
        Map<String, String> changedQuotas = new LinkedHashMap<>();
        Set<String> allQuotaKeys = new TreeSet<>();
        allQuotaKeys.addAll(q1.keySet());
        allQuotaKeys.addAll(q2.keySet());
        for (String key : allQuotaKeys) {
            Long a = q1.get(key);
            Long b = q2.get(key);
            if (!Objects.equals(a, b)) {
                changedQuotas.put(key, (a == null ? "UNLIMITED" : a) + " -> " + (b == null ? "UNLIMITED" : b));
            }
        }

        BigDecimal delta = to.getPrice().subtract(from.getPrice()).setScale(2, RoundingMode.HALF_UP);
        return new VersionComparison(planCode.toUpperCase(Locale.ROOT), v1, v2, from.getPrice(), to.getPrice(), delta, added, removed, changedQuotas);
    }

    private SubscriptionPlanEntity findPlanByCodeOrThrow(String planCode) {
        return planRepository.findByPlanCodeIgnoreCase(planCode.trim())
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID,
                        "Plan not found: " + planCode));
    }

    private void validatePlanRequest(PlanUpsertRequest req) {
        if (req == null || req.planCode() == null || req.planCode().isBlank()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Plan code is required");
        }
        if (req.name() == null || req.name().isBlank()) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Plan name is required");
        }
        if (req.price() == null || req.price().signum() < 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Plan price must be >= 0");
        }
        if (req.billingCycle() != null && !VALID_CYCLES.contains(req.billingCycle().trim().toUpperCase(Locale.ROOT))) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Invalid billing cycle: " + req.billingCycle());
        }
        if (req.pricingModel() != null && !VALID_MODELS.contains(req.pricingModel().trim().toUpperCase(Locale.ROOT))) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Invalid pricing model: " + req.pricingModel());
        }
    }

    private void applyFields(SubscriptionPlanEntity plan, PlanUpsertRequest req) {
        plan.setName(req.name().trim());
        plan.setDescription(req.description());
        plan.setTier(req.tier() != null && !req.tier().isBlank() ? req.tier().trim().toUpperCase(Locale.ROOT) : "STANDARD");
        plan.setPricingModel(req.pricingModel() != null && !req.pricingModel().isBlank() ? req.pricingModel().trim().toUpperCase(Locale.ROOT) : "FLAT");
        plan.setBillingCycle(req.billingCycle() != null && !req.billingCycle().isBlank() ? req.billingCycle().trim().toUpperCase(Locale.ROOT) : "MONTHLY");
        plan.setCurrency(req.currency() != null && !req.currency().isBlank() ? req.currency().trim().toUpperCase(Locale.ROOT) : "AED");
        plan.setPrice(req.price().setScale(2, RoundingMode.HALF_UP));
        plan.setSetupFee(req.setupFee() != null ? req.setupFee().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        plan.setIntroPrice(req.introPrice() != null ? req.introPrice().setScale(2, RoundingMode.HALF_UP) : null);
        plan.setIntroCycles(req.introCycles());
        plan.setOverageRate(req.overageRate() != null ? req.overageRate().setScale(4, RoundingMode.HALF_UP) : BigDecimal.ZERO);
        plan.setTaxInclusive(req.taxInclusive());
        plan.setDefaultTaxCode(req.defaultTaxCode());
        plan.setTrialEligible(req.trialEligible());
        plan.setTrialDays(Math.max(0, req.trialDays()));
        plan.setPubliclyVisible(req.publiclyVisible());
        plan.setSortOrder(req.sortOrder());
        plan.setScheduledPrice(req.scheduledPrice() != null ? req.scheduledPrice().setScale(2, RoundingMode.HALF_UP) : null);
        plan.setScheduledPriceEffectiveAt(req.scheduledPriceEffectiveAt());
    }

    private void syncFeaturesAndQuotas(SubscriptionPlanEntity plan, List<String> featureKeys, List<QuotaConfigInput> quotas) {
        if (featureKeys != null) {
            List<SubscriptionPlanFeatureEntity> existing = planFeatureRepository.findByPlanId(plan.getId());
            planFeatureRepository.deleteAll(existing);
            for (String fk : new LinkedHashSet<>(featureKeys)) {
                if (fk == null || fk.isBlank()) continue;
                SubscriptionPlanFeatureEntity fe = new SubscriptionPlanFeatureEntity();
                fe.setPlanId(plan.getId());
                fe.setFeatureKey(fk.trim().toUpperCase(Locale.ROOT));
                planFeatureRepository.save(fe);
            }
        }
        if (quotas != null) {
            List<SubscriptionPlanQuotaEntity> existing = planQuotaRepository.findByPlanId(plan.getId());
            planQuotaRepository.deleteAll(existing);
            for (QuotaConfigInput qi : quotas) {
                if (qi == null || qi.quotaCode() == null || qi.quotaCode().isBlank()) continue;
                SubscriptionPlanQuotaEntity qe = new SubscriptionPlanQuotaEntity();
                qe.setPlanId(plan.getId());
                qe.setQuotaCode(qi.quotaCode().trim().toUpperCase(Locale.ROOT));
                qe.setQuotaLimit(qi.quotaLimit());
                qe.setResetPeriod(qi.resetPeriod() != null ? qi.resetPeriod().toUpperCase(Locale.ROOT) : "NONE");
                qe.setSoftWarningPct(qi.softWarningPct() != null ? qi.softWarningPct() : 80);
                qe.setEnforcementPolicy(qi.enforcementPolicy() != null ? qi.enforcementPolicy().toUpperCase(Locale.ROOT) : "HARD_BLOCK");
                qe.setOverageUnitPrice(qi.overageUnitPrice() != null ? qi.overageUnitPrice() : BigDecimal.ZERO);
                planQuotaRepository.save(qe);
            }
        }
    }

    private PlanDetailView toDetailView(SubscriptionPlanEntity p) {
        List<String> features = planFeatureRepository.findFeatureKeysByPlanId(p.getId());
        List<QuotaConfigInput> quotas = planQuotaRepository.findByPlanId(p.getId()).stream()
                .map(this::toQuotaInput).toList();
        List<SubscriptionPlanVersionEntity> versions = planVersionRepository.findByPlanCodeOrderByVersionNumberDesc(p.getPlanCode());
        long subCount = tenantSubscriptionRepository.findAll().stream()
                .filter(s -> p.getPlanCode().equalsIgnoreCase(s.getPlanCode()))
                .filter(s -> Set.of("ACTIVE", "TRIAL", "PAST_DUE").contains(s.getStatus()))
                .count();
        return new PlanDetailView(
                p.getId(), p.getPlanCode(), p.getName(), p.getDescription(),
                p.getTier(), p.getPricingModel(), p.getBillingCycle(), p.getCurrency(),
                p.getPrice(), p.getSetupFee(), p.getIntroPrice(), p.getIntroCycles(),
                p.getOverageRate(), p.isTaxInclusive(), p.getDefaultTaxCode(),
                p.isTrialEligible(), p.getTrialDays(), p.isPubliclyVisible(),
                p.getSortOrder(), p.getStatus(), p.getVersion(),
                p.getScheduledPrice(), p.getScheduledPriceEffectiveAt(),
                features, quotas, subCount, versions
        );
    }

    private QuotaConfigInput toQuotaInput(SubscriptionPlanQuotaEntity q) {
        return new QuotaConfigInput(q.getQuotaCode(), q.getQuotaLimit(), q.getResetPeriod(),
                q.getSoftWarningPct(), q.getEnforcementPolicy(), q.getOverageUnitPrice());
    }

    private String writeJsonSafe(Object obj) {
        try { return objectMapper.writeValueAsString(obj); }
        catch (Exception ex) { return "[]"; }
    }

    private List<String> readListSafe(String json) {
        try { return objectMapper.readValue(json, new TypeReference<List<String>>() {}); }
        catch (Exception ex) { return List.of(); }
    }

    private Map<String, Long> readQuotasMapSafe(String json) {
        try {
            List<Map<String, Object>> list = objectMapper.readValue(json, new TypeReference<>() {});
            Map<String, Long> out = new LinkedHashMap<>();
            for (Map<String, Object> row : list) {
                String code = String.valueOf(row.getOrDefault("quotaCode", row.getOrDefault("quota_code", "")));
                Object lim = row.getOrDefault("quotaLimit", row.get("quota_limit"));
                out.put(code, lim instanceof Number n ? n.longValue() : null);
            }
            return out;
        } catch (Exception ex) {
            return Map.of();
        }
    }
}
