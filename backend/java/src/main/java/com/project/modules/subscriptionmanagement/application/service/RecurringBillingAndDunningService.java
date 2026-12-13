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
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Idempotent Recurring Billing Scheduler & Configurable Dunning Recovery Engine.
 * Prevents duplicate invoicing/charging per billing_period_key, executes scheduled
 * plan downgrades and end-of-term cancellations, enforces trial expiry policies,
 * and drives retry/recovery flows on failed renewals.
 */
@Service
public class RecurringBillingAndDunningService {

    private static final DateTimeFormatter PERIOD_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZoneOffset.UTC);
    private static final Set<String> PERMANENT_FAILURE_CATEGORIES = Set.of("CARD_STOLEN", "FRAUD_SUSPECTED", "ACCOUNT_CLOSED", "PERMANENT_DECLINE");

    private final TenantSubscriptionRepository subscriptionRepository;
    private final SubscriptionBillingAttemptRepository billingAttemptRepository;
    private final SubscriptionDunningPolicyRepository dunningPolicyRepository;
    private final SubscriptionDunningAttemptRepository dunningAttemptRepository;
    private final SubscriptionInvoiceRepository invoiceRepository;
    private final SubscriptionPaymentRepository paymentRepository;
    private final SubscriptionBillingSettingsRepository settingsRepository;
    private final SubscriptionInvoiceService invoiceService;
    private final SubscriptionLifecycleService lifecycleService;
    private final SubscriptionNotificationService notificationService;
    private final SubscriptionAuditService auditService;
    private final ObjectMapper objectMapper;

    public RecurringBillingAndDunningService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionBillingAttemptRepository billingAttemptRepository,
            SubscriptionDunningPolicyRepository dunningPolicyRepository,
            SubscriptionDunningAttemptRepository dunningAttemptRepository,
            SubscriptionInvoiceRepository invoiceRepository,
            SubscriptionPaymentRepository paymentRepository,
            SubscriptionBillingSettingsRepository settingsRepository,
            SubscriptionInvoiceService invoiceService,
            SubscriptionLifecycleService lifecycleService,
            SubscriptionNotificationService notificationService,
            SubscriptionAuditService auditService,
            ObjectMapper objectMapper
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.billingAttemptRepository = billingAttemptRepository;
        this.dunningPolicyRepository = dunningPolicyRepository;
        this.dunningAttemptRepository = dunningAttemptRepository;
        this.invoiceRepository = invoiceRepository;
        this.paymentRepository = paymentRepository;
        this.settingsRepository = settingsRepository;
        this.invoiceService = invoiceService;
        this.lifecycleService = lifecycleService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    public record RecurringRunSummary(
            Instant evaluatedAt,
            int renewalsProcessed,
            int renewalsSkippedIdempotent,
            int scheduledChangesApplied,
            int cancellationsCompleted,
            int trialsExpired,
            int dunningRetriesExecuted
    ) {}

    /**
     * Executes an idempotent recurring billing & lifecycle sweep at the given clock instant.
     * Re-running for the same period never duplicates invoices or payments.
     */
    @Transactional
    public RecurringRunSummary runBillingCycle(Instant evaluationTime, UUID actorId, String actorUsername) {
        Instant now = evaluationTime != null ? evaluationTime : Instant.now();
        String actor = actorUsername != null && !actorUsername.isBlank() ? actorUsername : "recurring-scheduler";
        SubscriptionBillingSettingsEntity settings = settingsRepository.findById("DEFAULT")
                .orElseGet(SubscriptionBillingSettingsEntity::new);

        int renewalsProcessed = 0;
        int skippedIdempotent = 0;
        int scheduledChangesApplied = 0;
        int cancellationsCompleted = 0;
        int trialsExpired = 0;

        for (TenantSubscriptionEntity sub : subscriptionRepository.findAll()) {
            // 1. End-of-term cancellation execution
            if (sub.isCancelAtPeriodEnd() && sub.getBillingPeriodEnd() != null && !now.isBefore(sub.getBillingPeriodEnd())
                    && Set.of("ACTIVE", "TRIAL", "PAST_DUE").contains(sub.getStatus())) {
                lifecycleService.transition(sub.getTenantId(), "CANCELLED", actorId, actor, "End-of-term cancellation completed");
                sub.setCancelAtPeriodEnd(false);
                subscriptionRepository.save(sub);
                notificationService.dispatch(sub.getTenantId(), "SUBSCRIPTION_CANCELLED",
                        "cancel:" + sub.getTenantId() + ":" + PERIOD_FMT.format(now), Map.of());
                cancellationsCompleted++;
                continue;
            }

            // 2. Trial expiry policy enforcement
            if ("TRIAL".equals(sub.getStatus()) && sub.getTrialEnd() != null && !now.isBefore(sub.getTrialEnd())) {
                String policy = settings.getTrialExpiryPolicy();
                if ("CONVERT_IF_AUTHORIZED".equals(policy) && sub.isAutoRenew()) {
                    lifecycleService.renew(sub.getTenantId(), actorId, actor, "Auto-converted from trial");
                    renewalsProcessed++;
                } else {
                    String nextStatus = "SUSPEND".equals(policy) ? "SUSPENDED" : "EXPIRED";
                    lifecycleService.transition(sub.getTenantId(), nextStatus, actorId, actor, "Trial ended under policy " + policy);
                    notificationService.dispatch(sub.getTenantId(), "TRIAL_EXPIRED",
                            "trial_exp:" + sub.getTenantId() + ":" + PERIOD_FMT.format(sub.getTrialEnd()), Map.of());
                    trialsExpired++;
                }
                continue;
            }

            // 3. Scheduled plan downgrade/upgrade at period boundary
            if (sub.getScheduledPlanCode() != null && !sub.getScheduledPlanCode().isBlank()
                    && sub.getScheduledChangeAt() != null && !now.isBefore(sub.getScheduledChangeAt())
                    && "ACTIVE".equals(sub.getStatus())) {
                String nextPlan = sub.getScheduledPlanCode();
                sub.setScheduledPlanCode(null);
                sub.setScheduledChangeAt(null);
                subscriptionRepository.save(sub);
                lifecycleService.changePlan(sub.getTenantId(), nextPlan, actorId, actor, "Scheduled plan change applied at renewal");
                scheduledChangesApplied++;
            }

            // 4. Recurring renewal invoicing (strictly idempotent by billing_period_key)
            if ("ACTIVE".equals(sub.getStatus()) && sub.isAutoRenew()
                    && sub.getBillingPeriodEnd() != null && !now.isBefore(sub.getBillingPeriodEnd())) {
                String periodKey = sub.getPlanCode() + ":" + PERIOD_FMT.format(sub.getBillingPeriodEnd());
                if (billingAttemptRepository.existsByTenantIdAndBillingPeriodKeyAndStatusIn(
                        sub.getTenantId(), periodKey, List.of("INVOICED", "SUCCEEDED"))) {
                    skippedIdempotent++;
                    continue;
                }

                Instant nextStart = sub.getBillingPeriodEnd();
                Instant nextEnd = advanceCycle(nextStart, sub.getBillingCycle());
                SubscriptionInvoiceService.InvoiceDetailView inv = invoiceService.generateInvoice(
                        new SubscriptionInvoiceService.CreateInvoiceRequest(
                                sub.getTenantId(), "RENEWAL", sub.getPlanCode(), sub.getPlanVersionNumber(),
                                nextStart, nextEnd, sub.getCurrency(), null, null,
                                "renew:" + sub.getTenantId() + ":" + periodKey, true,
                                "Automated recurring renewal invoice", null
                        ), actorId, actor
                );

                SubscriptionBillingAttemptEntity attempt = new SubscriptionBillingAttemptEntity();
                attempt.setTenantId(sub.getTenantId());
                attempt.setBillingPeriodKey(periodKey);
                attempt.setInvoiceId(inv.invoice().getId());
                attempt.setAttemptNumber(1);
                attempt.setStatus("SUCCEEDED");
                attempt.setScheduledFor(sub.getBillingPeriodEnd());
                attempt.setExecutedAt(now);
                billingAttemptRepository.save(attempt);

                lifecycleService.renew(sub.getTenantId(), actorId, actor, "Automated recurring renewal " + periodKey);
                notificationService.dispatch(sub.getTenantId(), "RENEWAL_SUCCESSFUL", "renew:" + periodKey, Map.of());
                renewalsProcessed++;
            }
        }

        int dunningExecuted = processDueDunningRetries(now, actorId, actor);
        return new RecurringRunSummary(now, renewalsProcessed, skippedIdempotent,
                scheduledChangesApplied, cancellationsCompleted, trialsExpired, dunningExecuted);
    }

    @Transactional
    public SubscriptionDunningAttemptEntity recordFailedRenewalAndScheduleDunning(
            UUID tenantId, UUID invoiceId, String failureCategory, String failureReason, UUID actorId, String actorUsername
    ) {
        SubscriptionDunningPolicyEntity policy = getActivePolicy();
        List<SubscriptionDunningAttemptEntity> existing = dunningAttemptRepository.findByInvoiceIdOrderByAttemptNumberAsc(invoiceId);
        int nextAttempt = existing.size() + 1;
        List<Integer> intervals = readIntervals(policy.getRetryIntervalsDaysJson());

        String cat = failureCategory != null && !failureCategory.isBlank() ? failureCategory.trim().toUpperCase(Locale.ROOT) : "INSUFFICIENT_FUNDS";
        boolean permanent = policy.isStopOnPermanentFailure() && PERMANENT_FAILURE_CATEGORIES.contains(cat);
        boolean exhausted = permanent || nextAttempt > policy.getMaxRetries();

        SubscriptionDunningAttemptEntity d = new SubscriptionDunningAttemptEntity();
        d.setTenantId(tenantId);
        d.setInvoiceId(invoiceId);
        d.setAttemptNumber(nextAttempt);
        d.setFailureCategory(cat);
        d.setFailureReason(failureReason != null ? failureReason : "Renewal payment failed");
        d.setCommunicationSent(true);

        if (exhausted) {
            d.setStatus("EXHAUSTED");
            d.setNextRetryAt(null);
            applyFinalDunningAction(tenantId, policy.getFinalAction(), actorId, actorUsername);
        } else {
            int offsetDays = intervals.get(Math.min(nextAttempt - 1, intervals.size() - 1));
            d.setStatus("SCHEDULED");
            d.setNextRetryAt(Instant.now().plus(offsetDays, ChronoUnit.DAYS));
            subscriptionRepository.findById(tenantId).ifPresent(sub -> {
                if ("ACTIVE".equals(sub.getStatus())) {
                    lifecycleService.transition(tenantId, "PAST_DUE", actorId,
                            actorUsername != null ? actorUsername : "dunning-engine",
                            "Payment failed (" + cat + ") — entered dunning recovery");
                }
            });
        }
        SubscriptionDunningAttemptEntity saved = dunningAttemptRepository.saveAndFlush(d);
        notificationService.dispatch(tenantId, "RENEWAL_FAILED", "dunning:" + invoiceId + ":" + nextAttempt, Map.of());
        auditService.record(tenantId, actorId, actorUsername, "SYSTEM",
                "DUNNING_ATTEMPT_RECORDED", "SUBSCRIPTION_DUNNING", saved.getId().toString(),
                null, Map.of("attempt", nextAttempt, "category", cat, "status", saved.getStatus()), saved.getFailureReason());
        return saved;
    }

    @Transactional
    public SubscriptionDunningAttemptEntity executeManualRetry(
            UUID attemptId, boolean simulateSuccess, UUID actorId, String actorUsername
    ) {
        SubscriptionDunningAttemptEntity attempt = dunningAttemptRepository.findById(attemptId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Dunning attempt not found"));
        if (!"SCHEDULED".equals(attempt.getStatus())) {
            throw new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_PLAN_INVALID, "Only SCHEDULED dunning attempts can be retried");
        }
        attempt.setExecutedAt(Instant.now());
        if (simulateSuccess) {
            attempt.setStatus("RETRIED_SUCCESS");
            attempt.setNextRetryAt(null);
            dunningAttemptRepository.save(attempt);

            SubscriptionInvoiceEntity inv = invoiceRepository.findById(attempt.getInvoiceId()).orElse(null);
            if (inv != null && inv.getAmountDue().signum() > 0) {
                BigDecimal amt = inv.getAmountDue();
                SubscriptionPaymentEntity pay = new SubscriptionPaymentEntity();
                pay.setTenantId(attempt.getTenantId());
                pay.setInvoiceId(inv.getId());
                pay.setPaymentRef("PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT));
                pay.setAmount(amt);
                pay.setCurrency(inv.getCurrency());
                pay.setGateway("STRIPE");
                pay.setPaymentMethod("CARD");
                pay.setPaymentSource("GATEWAY_VERIFIED");
                pay.setStatus("CAPTURED");
                pay.setReconciliationStatus("RECONCILED");
                pay.setReconciledAt(Instant.now());
                paymentRepository.save(pay);
                invoiceService.applyPaymentToInvoice(inv.getId(), amt);
            }
            subscriptionRepository.findById(attempt.getTenantId()).ifPresent(sub -> {
                if ("PAST_DUE".equals(sub.getStatus()) || "SUSPENDED".equals(sub.getStatus())) {
                    lifecycleService.transition(attempt.getTenantId(), "ACTIVE", actorId,
                            actorUsername != null ? actorUsername : "dunning-engine",
                            "Payment recovered on dunning retry #" + attempt.getAttemptNumber());
                }
            });
            notificationService.dispatch(attempt.getTenantId(), "SUBSCRIPTION_REACTIVATED",
                    "recovered:" + attempt.getId(), Map.of());
            return attempt;
        } else {
            attempt.setStatus("RETRIED_FAILED");
            dunningAttemptRepository.save(attempt);
            return recordFailedRenewalAndScheduleDunning(
                    attempt.getTenantId(), attempt.getInvoiceId(), attempt.getFailureCategory(),
                    "Retry #" + attempt.getAttemptNumber() + " declined", actorId, actorUsername);
        }
    }

    @Transactional
    public SubscriptionDunningAttemptEntity cancelDunningAttempt(UUID attemptId, UUID actorId, String actorUsername) {
        SubscriptionDunningAttemptEntity attempt = dunningAttemptRepository.findById(attemptId)
                .orElseThrow(() -> new BusinessRuleException(EntitlementPort.ERR_SUBSCRIPTION_NOT_FOUND, "Dunning attempt not found"));
        attempt.setStatus("CANCELLED");
        attempt.setNextRetryAt(null);
        SubscriptionDunningAttemptEntity saved = dunningAttemptRepository.save(attempt);
        auditService.record(attempt.getTenantId(), actorId, actorUsername, "PLATFORM_ADMIN",
                "DUNNING_CANCELLED", "SUBSCRIPTION_DUNNING", saved.getId().toString(),
                null, Map.of("status", "CANCELLED"), "Manual cancellation of scheduled retry");
        return saved;
    }

    @Transactional(readOnly = true)
    public SubscriptionDunningPolicyEntity getActivePolicy() {
        return dunningPolicyRepository.findByPolicyCode("DEFAULT")
                .or(() -> dunningPolicyRepository.findFirstByActiveTrue())
                .orElseGet(SubscriptionDunningPolicyEntity::new);
    }

    @Transactional
    public SubscriptionDunningPolicyEntity updatePolicy(
            String retryIntervalsJson, int maxRetries, int gracePeriodDays,
            String finalAction, boolean stopOnPermanentFailure, UUID actorId, String actorUsername
    ) {
        SubscriptionDunningPolicyEntity policy = getActivePolicy();
        policy.setRetryIntervalsDaysJson(retryIntervalsJson != null ? retryIntervalsJson : "[1,3,7]");
        policy.setMaxRetries(Math.max(1, maxRetries));
        policy.setGracePeriodDays(Math.max(0, gracePeriodDays));
        if (finalAction != null && Set.of("SUSPEND", "CANCEL", "EXPIRE").contains(finalAction.trim().toUpperCase(Locale.ROOT))) {
            policy.setFinalAction(finalAction.trim().toUpperCase(Locale.ROOT));
        }
        policy.setStopOnPermanentFailure(stopOnPermanentFailure);
        SubscriptionDunningPolicyEntity saved = dunningPolicyRepository.save(policy);
        auditService.record(null, actorId, actorUsername, "PLATFORM_ADMIN",
                "DUNNING_POLICY_UPDATED", "SUBSCRIPTION_DUNNING_POLICY", saved.getPolicyCode(),
                null, Map.of("intervals", saved.getRetryIntervalsDaysJson(), "max_retries", saved.getMaxRetries(), "final_action", saved.getFinalAction()),
                "Updated dunning policy");
        return saved;
    }

    @Transactional(readOnly = true)
    public List<SubscriptionDunningAttemptEntity> listDunningAttempts(UUID tenantId) {
        return tenantId != null
                ? dunningAttemptRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : dunningAttemptRepository.findAllByOrderByCreatedAtDesc();
    }

    private int processDueDunningRetries(Instant now, UUID actorId, String actor) {
        List<SubscriptionDunningAttemptEntity> due = dunningAttemptRepository.findByStatusAndNextRetryAtBefore("SCHEDULED", now);
        int count = 0;
        for (SubscriptionDunningAttemptEntity d : due) {
            d.setExecutedAt(now);
            d.setStatus("RETRIED_FAILED");
            dunningAttemptRepository.save(d);
            recordFailedRenewalAndScheduleDunning(d.getTenantId(), d.getInvoiceId(), d.getFailureCategory(),
                    "Scheduled retry failed", actorId, actor);
            count++;
        }
        return count;
    }

    private void applyFinalDunningAction(UUID tenantId, String finalAction, UUID actorId, String actorUsername) {
        String target = switch (finalAction == null ? "SUSPEND" : finalAction.toUpperCase(Locale.ROOT)) {
            case "CANCEL" -> "CANCELLED";
            case "EXPIRE" -> "EXPIRED";
            default -> "SUSPENDED";
        };
        subscriptionRepository.findById(tenantId).ifPresent(sub -> {
            if (!target.equals(sub.getStatus())) {
                lifecycleService.transition(tenantId, target, actorId,
                        actorUsername != null ? actorUsername : "dunning-engine",
                        "Dunning retries exhausted — applied final action " + finalAction);
                notificationService.dispatch(tenantId, "SUBSCRIPTION_SUSPENDED", "dunning_final:" + tenantId, Map.of());
            }
        });
    }

    private List<Integer> readIntervals(String json) {
        try {
            List<Integer> list = objectMapper.readValue(json, new TypeReference<>() {});
            return list.isEmpty() ? List.of(1, 3, 7) : list;
        } catch (Exception ex) {
            return List.of(1, 3, 7);
        }
    }

    private Instant advanceCycle(Instant from, String cycle) {
        return switch (cycle == null ? "MONTHLY" : cycle.toUpperCase(Locale.ROOT)) {
            case "ANNUAL" -> from.atZone(ZoneOffset.UTC).plusYears(1).toInstant();
            case "HALF_YEARLY" -> from.atZone(ZoneOffset.UTC).plusMonths(6).toInstant();
            case "QUARTERLY" -> from.atZone(ZoneOffset.UTC).plusMonths(3).toInstant();
            default -> from.atZone(ZoneOffset.UTC).plusMonths(1).toInstant();
        };
    }
}
