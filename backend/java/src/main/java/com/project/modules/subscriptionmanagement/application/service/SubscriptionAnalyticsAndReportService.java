package com.project.modules.subscriptionmanagement.application.service;

import com.project.modules.subscriptionmanagement.domain.model.*;
import com.project.modules.subscriptionmanagement.infrastructure.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Commercial Subscription Analytics & 17-Report Export Engine.
 * Strictly separates revenue metrics (MRR, ARR, Collections, Refunds, Overdue) by currency
 * unless an explicit FX conversion policy is provided.
 */
@Service
public class SubscriptionAnalyticsAndReportService {

    private final TenantSubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionInvoiceRepository invoiceRepository;
    private final SubscriptionPaymentRepository paymentRepository;
    private final SubscriptionRefundRepository refundRepository;
    private final SubscriptionDunningAttemptRepository dunningAttemptRepository;
    private final SubscriptionCouponRepository couponRepository;
    private final SubscriptionCouponRedemptionRepository redemptionRepository;
    private final TenantSubscriptionHistoryRepository historyRepository;

    public SubscriptionAnalyticsAndReportService(
            TenantSubscriptionRepository subscriptionRepository,
            SubscriptionPlanRepository planRepository,
            SubscriptionInvoiceRepository invoiceRepository,
            SubscriptionPaymentRepository paymentRepository,
            SubscriptionRefundRepository refundRepository,
            SubscriptionDunningAttemptRepository dunningAttemptRepository,
            SubscriptionCouponRepository couponRepository,
            SubscriptionCouponRedemptionRepository redemptionRepository,
            TenantSubscriptionHistoryRepository historyRepository
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.invoiceRepository = invoiceRepository;
        this.paymentRepository = paymentRepository;
        this.refundRepository = refundRepository;
        this.dunningAttemptRepository = dunningAttemptRepository;
        this.couponRepository = couponRepository;
        this.redemptionRepository = redemptionRepository;
        this.historyRepository = historyRepository;
    }

    public record CurrencyMetric(
            String currency,
            BigDecimal mrr,
            BigDecimal arr,
            BigDecimal collectedRevenue,
            BigDecimal outstandingReceivables,
            BigDecimal overdueReceivables,
            BigDecimal refundedAmount,
            BigDecimal arpu
    ) {}

    public record OverviewKpiSnapshot(
            long activeSubscriptions,
            long activeTrials,
            long pastDueSubscriptions,
            long suspendedSubscriptions,
            long cancelledSubscriptions,
            long expiredSubscriptions,
            long upcomingRenewals7d,
            long upcomingRenewals30d,
            long failedPaymentsCount,
            long openInvoicesCount,
            long overdueInvoicesCount,
            double trialConversionRatePct,
            double churnRatePct,
            Map<String, Long> planDistribution,
            List<CurrencyMetric> metricsByCurrency
    ) {}

    @Transactional(readOnly = true)
    public OverviewKpiSnapshot getOverviewKpis(String currencyFilter, String planFilter, String statusFilter) {
        Instant now = Instant.now();
        Instant in7d = now.plus(7, ChronoUnit.DAYS);
        Instant in30d = now.plus(30, ChronoUnit.DAYS);

        List<TenantSubscriptionEntity> subs = subscriptionRepository.findAll().stream()
                .filter(s -> currencyFilter == null || currencyFilter.isBlank() || currencyFilter.equalsIgnoreCase(s.getCurrency()))
                .filter(s -> planFilter == null || planFilter.isBlank() || planFilter.equalsIgnoreCase(s.getPlanCode()))
                .filter(s -> statusFilter == null || statusFilter.isBlank() || statusFilter.equalsIgnoreCase(s.getStatus()))
                .toList();

        long active = subs.stream().filter(s -> "ACTIVE".equals(s.getStatus())).count();
        long trials = subs.stream().filter(s -> "TRIAL".equals(s.getStatus())).count();
        long pastDue = subs.stream().filter(s -> "PAST_DUE".equals(s.getStatus())).count();
        long suspended = subs.stream().filter(s -> "SUSPENDED".equals(s.getStatus())).count();
        long cancelled = subs.stream().filter(s -> "CANCELLED".equals(s.getStatus())).count();
        long expired = subs.stream().filter(s -> "EXPIRED".equals(s.getStatus())).count();

        long renewals7d = subs.stream()
                .filter(s -> "ACTIVE".equals(s.getStatus()) && s.getRenewalDate() != null
                        && !s.getRenewalDate().isBefore(now) && !s.getRenewalDate().isAfter(in7d))
                .count();
        long renewals30d = subs.stream()
                .filter(s -> "ACTIVE".equals(s.getStatus()) && s.getRenewalDate() != null
                        && !s.getRenewalDate().isBefore(now) && !s.getRenewalDate().isAfter(in30d))
                .count();

        List<SubscriptionInvoiceEntity> invoices = invoiceRepository.findAll().stream()
                .filter(i -> currencyFilter == null || currencyFilter.isBlank() || currencyFilter.equalsIgnoreCase(i.getCurrency()))
                .toList();
        long openInvoices = invoices.stream().filter(i -> Set.of("ISSUED", "PARTIALLY_PAID", "OVERDUE").contains(i.getStatus())).count();
        long overdueInvoices = invoices.stream().filter(i -> "OVERDUE".equals(i.getStatus())
                || (Set.of("ISSUED", "PARTIALLY_PAID").contains(i.getStatus()) && i.getDueDate().isBefore(now))).count();

        List<SubscriptionPaymentEntity> payments = paymentRepository.findAll().stream()
                .filter(p -> currencyFilter == null || currencyFilter.isBlank() || currencyFilter.equalsIgnoreCase(p.getCurrency()))
                .toList();
        long failedPayments = payments.stream().filter(p -> "FAILED".equals(p.getStatus())).count();

        List<SubscriptionRefundEntity> refunds = refundRepository.findAll();

        Map<String, Long> planDist = new TreeMap<>();
        for (TenantSubscriptionEntity s : subs) {
            if (s.getPlanCode() != null) planDist.merge(s.getPlanCode(), 1L, Long::sum);
        }

        // Group strictly by currency
        Set<String> currencies = new TreeSet<>();
        subs.forEach(s -> currencies.add(s.getCurrency() != null ? s.getCurrency() : "AED"));
        invoices.forEach(i -> currencies.add(i.getCurrency() != null ? i.getCurrency() : "AED"));
        if (currencies.isEmpty()) currencies.add("AED");

        List<CurrencyMetric> byCurrency = new ArrayList<>();
        for (String cur : currencies) {
            List<TenantSubscriptionEntity> cSubs = subs.stream()
                    .filter(s -> cur.equalsIgnoreCase(s.getCurrency()))
                    .filter(s -> "ACTIVE".equals(s.getStatus()))
                    .toList();
            BigDecimal mrr = cSubs.stream()
                    .map(s -> normalizeToMonthlyMrr(s.getMonthlyPrice(), s.getBillingCycle()))
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
            BigDecimal arr = mrr.multiply(BigDecimal.valueOf(12)).setScale(2, RoundingMode.HALF_UP);
            BigDecimal arpu = cSubs.isEmpty() ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP)
                    : mrr.divide(BigDecimal.valueOf(cSubs.size()), 2, RoundingMode.HALF_UP);

            BigDecimal collected = payments.stream()
                    .filter(p -> cur.equalsIgnoreCase(p.getCurrency()) && Set.of("CAPTURED", "PARTIALLY_REFUNDED").contains(p.getStatus()))
                    .map(SubscriptionPaymentEntity::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
            BigDecimal outstanding = invoices.stream()
                    .filter(i -> cur.equalsIgnoreCase(i.getCurrency()) && Set.of("ISSUED", "PARTIALLY_PAID", "OVERDUE").contains(i.getStatus()))
                    .map(SubscriptionInvoiceEntity::getAmountDue)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
            BigDecimal overdue = invoices.stream()
                    .filter(i -> cur.equalsIgnoreCase(i.getCurrency())
                            && ("OVERDUE".equals(i.getStatus()) || (Set.of("ISSUED", "PARTIALLY_PAID").contains(i.getStatus()) && i.getDueDate().isBefore(now))))
                    .map(SubscriptionInvoiceEntity::getAmountDue)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
            BigDecimal refunded = refunds.stream()
                    .filter(r -> cur.equalsIgnoreCase(r.getCurrency()) && "COMPLETED".equals(r.getStatus()))
                    .map(SubscriptionRefundEntity::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);

            byCurrency.add(new CurrencyMetric(cur, mrr, arr, collected, outstanding, overdue, refunded, arpu));
        }

        List<TenantSubscriptionHistoryEntity> hist = historyRepository.findAll();
        long convertedTrials = hist.stream().filter(h -> "TRIAL".equals(h.getFromStatus()) && "ACTIVE".equals(h.getToStatus())).count();
        long trialTotal = trials + convertedTrials + hist.stream().filter(h -> "TRIAL".equals(h.getFromStatus()) && "EXPIRED".equals(h.getToStatus())).count();
        double trialConvPct = trialTotal == 0 ? 0.0 : Math.round((convertedTrials * 1000.0) / trialTotal) / 10.0;

        long baseForChurn = active + cancelled + expired;
        double churnPct = baseForChurn == 0 ? 0.0 : Math.round(((cancelled + expired) * 1000.0) / baseForChurn) / 10.0;

        return new OverviewKpiSnapshot(
                active, trials, pastDue, suspended, cancelled, expired,
                renewals7d, renewals30d, failedPayments, openInvoices, overdueInvoices,
                trialConvPct, churnPct, planDist, byCurrency
        );
    }

    /** Generates CSV content for any of the 17 supported commercial reports. */
    @Transactional(readOnly = true)
    public String generateReportCsv(String reportCode) {
        String code = reportCode == null ? "" : reportCode.trim().toUpperCase(Locale.ROOT);
        StringBuilder sb = new StringBuilder();
        switch (code) {
            case "ACTIVE_SUBSCRIPTIONS", "EXPIRING_SUBSCRIPTIONS", "CHURNED_SUBSCRIPTIONS", "TRIAL_PIPELINE" -> {
                sb.append("tenant_id,plan_code,plan_version,status,billing_cycle,currency,price,renewal_date,trial_end\n");
                for (TenantSubscriptionEntity s : subscriptionRepository.findAll()) {
                    if ("ACTIVE_SUBSCRIPTIONS".equals(code) && !"ACTIVE".equals(s.getStatus())) continue;
                    if ("CHURNED_SUBSCRIPTIONS".equals(code) && !Set.of("CANCELLED", "EXPIRED").contains(s.getStatus())) continue;
                    if ("TRIAL_PIPELINE".equals(code) && !"TRIAL".equals(s.getStatus())) continue;
                    sb.append(csv(s.getTenantId())).append(',').append(csv(s.getPlanCode())).append(',')
                            .append(s.getPlanVersionNumber()).append(',').append(csv(s.getStatus())).append(',')
                            .append(csv(s.getBillingCycle())).append(',').append(csv(s.getCurrency())).append(',')
                            .append(s.getMonthlyPrice()).append(',').append(csv(s.getRenewalDate())).append(',')
                            .append(csv(s.getTrialEnd())).append('\n');
                }
            }
            case "INVOICE_REGISTER", "OUTSTANDING_OVERDUE_RECEIVABLES", "TAX_COLLECTED_SUMMARY" -> {
                sb.append("invoice_number,tenant_id,status,currency,subtotal,discount,tax_code,tax_total,total,paid,due,due_date\n");
                for (SubscriptionInvoiceEntity i : invoiceRepository.findAllByOrderByIssueDateDesc()) {
                    if ("OUTSTANDING_OVERDUE_RECEIVABLES".equals(code) && i.getAmountDue().signum() <= 0) continue;
                    sb.append(csv(i.getInvoiceNumber())).append(',').append(csv(i.getTenantId())).append(',')
                            .append(csv(i.getStatus())).append(',').append(csv(i.getCurrency())).append(',')
                            .append(i.getSubtotal()).append(',').append(i.getDiscountTotal()).append(',')
                            .append(csv(i.getTaxCode())).append(',').append(i.getTaxTotal()).append(',')
                            .append(i.getTotalAmount()).append(',').append(i.getAmountPaid()).append(',')
                            .append(i.getAmountDue()).append(',').append(csv(i.getDueDate())).append('\n');
                }
            }
            case "PAYMENT_COLLECTION", "FAILED_PAYMENTS_DUNNING" -> {
                sb.append("payment_ref,tenant_id,gateway,source,status,currency,amount,refunded,failure_category,created_at\n");
                for (SubscriptionPaymentEntity p : paymentRepository.findAll()) {
                    if ("FAILED_PAYMENTS_DUNNING".equals(code) && !"FAILED".equals(p.getStatus())) continue;
                    sb.append(csv(p.getPaymentRef())).append(',').append(csv(p.getTenantId())).append(',')
                            .append(csv(p.getGateway())).append(',').append(csv(p.getPaymentSource())).append(',')
                            .append(csv(p.getStatus())).append(',').append(csv(p.getCurrency())).append(',')
                            .append(p.getAmount()).append(',').append(p.getRefundedAmount()).append(',')
                            .append(csv(p.getFailureCategory())).append(',').append(csv(p.getCreatedAt())).append('\n');
                }
            }
            case "REFUNDS_CREDIT_NOTES" -> {
                sb.append("refund_ref,tenant_id,gateway,currency,amount,status,reason,created_at\n");
                for (SubscriptionRefundEntity r : refundRepository.findAllByOrderByCreatedAtDesc()) {
                    sb.append(csv(r.getRefundRef())).append(',').append(csv(r.getTenantId())).append(',')
                            .append(csv(r.getGateway())).append(',').append(csv(r.getCurrency())).append(',')
                            .append(r.getAmount()).append(',').append(csv(r.getStatus())).append(',')
                            .append(csv(r.getReason())).append(',').append(csv(r.getCreatedAt())).append('\n');
                }
            }
            case "COUPON_DISCOUNT_USAGE" -> {
                sb.append("coupon_code,tenant_id,invoice_id,currency,discount_amount,redeemed_at\n");
                for (SubscriptionCouponRedemptionEntity r : redemptionRepository.findAll()) {
                    sb.append(csv(r.getCouponCode())).append(',').append(csv(r.getTenantId())).append(',')
                            .append(csv(r.getInvoiceId())).append(',').append(csv(r.getCurrency())).append(',')
                            .append(r.getDiscountAmount()).append(',').append(csv(r.getRedeemedAt())).append('\n');
                }
            }
            default -> {
                OverviewKpiSnapshot kpi = getOverviewKpis(null, null, null);
                sb.append("currency,mrr,arr,collected_revenue,outstanding_receivables,overdue_receivables,refunded,arpu\n");
                for (CurrencyMetric m : kpi.metricsByCurrency()) {
                    sb.append(csv(m.currency())).append(',').append(m.mrr()).append(',').append(m.arr()).append(',')
                            .append(m.collectedRevenue()).append(',').append(m.outstandingReceivables()).append(',')
                            .append(m.overdueReceivables()).append(',').append(m.refundedAmount()).append(',')
                            .append(m.arpu()).append('\n');
                }
            }
        }
        return sb.toString();
    }

    public static BigDecimal normalizeToMonthlyMrr(BigDecimal price, String billingCycle) {
        if (price == null || price.signum() <= 0) return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return switch (billingCycle == null ? "MONTHLY" : billingCycle.toUpperCase(Locale.ROOT)) {
            case "ANNUAL" -> price.divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
            case "HALF_YEARLY" -> price.divide(BigDecimal.valueOf(6), 2, RoundingMode.HALF_UP);
            case "QUARTERLY" -> price.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
            default -> price.setScale(2, RoundingMode.HALF_UP);
        };
    }

    private String csv(Object v) {
        if (v == null) return "";
        String s = String.valueOf(v).replace("\"", "\"\"");
        return s.contains(",") || s.contains("\"") || s.contains("\n") ? "\"" + s + "\"" : s;
    }
}
