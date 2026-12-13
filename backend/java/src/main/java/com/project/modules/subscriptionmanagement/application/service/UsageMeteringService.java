package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Idempotent Usage Metering & Overage Calculation Service.
 * Evaluates consumption against plan quota limits, warning thresholds, and
 * enforcement policies (HARD_BLOCK, SOFT_WARN, OVERAGE_BILL). Overages are
 * calculated strictly when the plan enables OVERAGE_BILL.
 */
@Service
public class UsageMeteringService {

    private static final DateTimeFormatter MONTH_KEY = DateTimeFormatter.ofPattern("yyyy-MM").withZone(ZoneOffset.UTC);

    private final SubscriptionUsageEventRepository usageEventRepository;
    private final TenantSubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanQuotaRepository planQuotaRepository;
    private final EntitlementPort entitlementPort;
    private final SubscriptionNotificationService notificationService;

    public UsageMeteringService(
            SubscriptionUsageEventRepository usageEventRepository,
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanQuotaRepository planQuotaRepository,
            EntitlementPort entitlementPort,
            SubscriptionNotificationService notificationService
    ) {
        this.usageEventRepository = usageEventRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.entitlementPort = entitlementPort;
        this.notificationService = notificationService;
    }

    public record UsageMeterRow(
            String quotaCode,
            long liveUsage,
            long meteredEventsUsage,
            long totalUsage,
            Long quotaLimit,
            double utilizationPct,
            int softWarningPct,
            String enforcementPolicy,
            long overageUnits,
            BigDecimal overageUnitPrice,
            BigDecimal estimatedOverageCharge,
            String alertState
    ) {}

    @Transactional
    public SubscriptionUsageEventEntity recordUsageEvent(
            UUID tenantId, String quotaCode, long quantity, String periodKey, String idempotencyKey, String sourceModule
    ) {
        if (quantity <= 0) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Usage quantity must be positive");
        }
        String code = quotaCode.trim().toUpperCase(Locale.ROOT);
        String pKey = periodKey != null && !periodKey.isBlank() ? periodKey.trim() : MONTH_KEY.format(Instant.now());
        String idem = idempotencyKey != null && !idempotencyKey.isBlank() ? idempotencyKey.trim() : UUID.randomUUID().toString();

        Optional<SubscriptionUsageEventEntity> existing = usageEventRepository.findByTenantIdAndIdempotencyKey(tenantId, idem);
        if (existing.isPresent()) {
            return existing.get();
        }

        SubscriptionUsageEventEntity ev = new SubscriptionUsageEventEntity();
        ev.setTenantId(tenantId);
        ev.setQuotaCode(code);
        ev.setQuantity(quantity);
        ev.setPeriodKey(pKey);
        ev.setIdempotencyKey(idem);
        ev.setSourceModule(sourceModule != null ? sourceModule : "ERP");
        SubscriptionUsageEventEntity saved = usageEventRepository.saveAndFlush(ev);

        evaluateThresholdsAndNotify(tenantId, code, pKey);
        return saved;
    }

    @Transactional(readOnly = true)
    public List<UsageMeterRow> getTenantUsageBreakdown(UUID tenantId, String periodKey) {
        String pKey = periodKey != null && !periodKey.isBlank() ? periodKey.trim() : MONTH_KEY.format(Instant.now());
        TenantSubscriptionEntity sub = subscriptionRepository.findById(tenantId).orElse(null);
        if (sub == null || sub.getPlanId() == null) return List.of();

        EntitlementPort.UsageSummary liveSummary = entitlementPort.getUsageSummary(tenantId);
        Map<String, Long> liveByCode = new HashMap<>();
        for (EntitlementPort.QuotaUsage qu : liveSummary.quotas()) {
            liveByCode.put(qu.quotaCode(), qu.used());
        }

        return planQuotaRepository.findByPlanId(sub.getPlanId()).stream()
                .sorted(Comparator.comparing(SubscriptionPlanQuotaEntity::getQuotaCode))
                .map(q -> {
                    long live = liveByCode.getOrDefault(q.getQuotaCode(), 0L);
                    long metered = usageEventRepository.sumUsageForPeriod(tenantId, q.getQuotaCode(), pKey);
                    long total = live + metered;
                    Long limit = q.getQuotaLimit();
                    double pct = (limit == null || limit <= 0) ? 0.0 : Math.min(999.0, (total * 100.0) / limit);
                    long overageUnits = (limit != null && total > limit) ? (total - limit) : 0L;
                    BigDecimal overageCharge = ("OVERAGE_BILL".equalsIgnoreCase(q.getEnforcementPolicy()) && overageUnits > 0)
                            ? q.getOverageUnitPrice().multiply(BigDecimal.valueOf(overageUnits)).setScale(2, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                    String alertState = limit == null ? "UNLIMITED"
                            : (total >= limit ? "EXCEEDED" : (pct >= q.getSoftWarningPct() ? "WARNING" : "OK"));
                    return new UsageMeterRow(
                            q.getQuotaCode(), live, metered, total, limit,
                            Math.round(pct * 10.0) / 10.0, q.getSoftWarningPct(),
                            q.getEnforcementPolicy(), overageUnits, q.getOverageUnitPrice(),
                            overageCharge, alertState
                    );
                }).toList();
    }

    private void evaluateThresholdsAndNotify(UUID tenantId, String quotaCode, String periodKey) {
        getTenantUsageBreakdown(tenantId, periodKey).stream()
                .filter(r -> quotaCode.equals(r.quotaCode()))
                .findFirst()
                .ifPresent(r -> {
                    if ("EXCEEDED".equals(r.alertState())) {
                        notificationService.dispatch(tenantId, "QUOTA_EXCEEDED",
                                "q_exc:" + quotaCode + ":" + periodKey, Map.of("quota_code", quotaCode));
                    } else if ("WARNING".equals(r.alertState())) {
                        notificationService.dispatch(tenantId, "QUOTA_NEARING_LIMIT",
                                "q_warn:" + quotaCode + ":" + periodKey,
                                Map.of("quota_code", quotaCode, "pct", String.valueOf((int) r.utilizationPct())));
                    }
                });
    }
}
