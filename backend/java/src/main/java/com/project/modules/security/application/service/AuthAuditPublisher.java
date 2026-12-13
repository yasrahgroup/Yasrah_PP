package com.project.modules.security.application.service;

import com.project.modules.auditmanagement.application.service.SecurityAuditService;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Decouples authentication critical paths (login, refresh, logout, session revocation)
 * from synchronous audit persistence.
 *
 * Architectural guarantees:
 * 1. Authentication never blocks on or fails because of audit storage or bean outages.
 * 2. Audit events are persisted asynchronously on a bounded daemon executor when
 *    {@link SecurityAuditService} is available.
 * 3. Any persistence failure, queue saturation, or missing audit service is captured via
 *    structured security fallback logging and an observable degradation counter.
 */
@Component
public class AuthAuditPublisher {

    private static final Logger log = LoggerFactory.getLogger(AuthAuditPublisher.class);
    private static final int MAX_PENDING_AUDIT_EVENTS = 1024;

    private final SecurityAuditService securityAuditService;
    private final ExecutorService executor;
    private final boolean ownsExecutor;
    private final AtomicLong auditSuccessCount = new AtomicLong();
    private final AtomicLong auditDegradationCount = new AtomicLong();
    private volatile Instant lastAuditFailureAt;
    private volatile String lastAuditFailureReason;

    @Autowired
    public AuthAuditPublisher(ObjectProvider<SecurityAuditService> securityAuditServiceProvider) {
        this(
                securityAuditServiceProvider != null ? securityAuditServiceProvider.getIfAvailable() : null,
                createBoundedAuditExecutor(),
                true
        );
    }

    /**
     * Direct constructor for isolated unit tests and legacy constructor delegation.
     * When {@code executor} is null, dispatch runs synchronously inside a fault-isolated boundary
     * so unit tests can verify audit calls deterministically while still guaranteeing audit errors
     * never propagate into authentication.
     */
    public AuthAuditPublisher(SecurityAuditService securityAuditService, ExecutorService executor) {
        this(securityAuditService, executor, false);
    }

    private AuthAuditPublisher(
            SecurityAuditService securityAuditService,
            ExecutorService executor,
            boolean ownsExecutor
    ) {
        this.securityAuditService = securityAuditService;
        this.executor = executor;
        this.ownsExecutor = ownsExecutor;
    }

    private static ExecutorService createBoundedAuditExecutor() {
        return new ThreadPoolExecutor(
                1,
                2,
                30L,
                TimeUnit.SECONDS,
                new LinkedBlockingQueue<>(MAX_PENDING_AUDIT_EVENTS),
                r -> {
                    Thread t = new Thread(r, "auth-audit-dispatcher");
                    t.setDaemon(true);
                    return t;
                }
        );
    }

    public void publish(
            UUID userId,
            String username,
            String eventType,
            String ipAddress,
            Map<String, Object> details
    ) {
        Map<String, Object> safeDetails = details != null ? Map.copyOf(details) : Map.of();

        if (securityAuditService == null) {
            recordDegradation(userId, username, eventType, ipAddress, safeDetails,
                    "SecurityAuditService bean unavailable");
            return;
        }

        Runnable task = () -> persistSafely(userId, username, eventType, ipAddress, safeDetails);

        if (executor == null) {
            task.run();
            return;
        }

        try {
            executor.execute(task);
        } catch (RuntimeException ex) {
            recordDegradation(userId, username, eventType, ipAddress, safeDetails,
                    "Audit executor rejected event: " + ex.getClass().getSimpleName());
        }
    }

    private void persistSafely(
            UUID userId,
            String username,
            String eventType,
            String ipAddress,
            Map<String, Object> details
    ) {
        try {
            securityAuditService.recordEvent(userId, username, eventType, ipAddress, details);
            auditSuccessCount.incrementAndGet();
        } catch (RuntimeException ex) {
            recordDegradation(userId, username, eventType, ipAddress, details,
                    ex.getClass().getSimpleName() + ": " + ex.getMessage());
        }
    }

    private void recordDegradation(
            UUID userId,
            String username,
            String eventType,
            String ipAddress,
            Map<String, Object> details,
            String reason
    ) {
        auditDegradationCount.incrementAndGet();
        lastAuditFailureAt = Instant.now();
        lastAuditFailureReason = reason;
        log.warn(
                "AUTH_AUDIT_FALLBACK eventType={} userId={} username={} ip={} details={} reason={}",
                eventType, userId, username, ipAddress, details, reason
        );
    }

    public long getAuditSuccessCount() {
        return auditSuccessCount.get();
    }

    public long getAuditDegradationCount() {
        return auditDegradationCount.get();
    }

    public Instant getLastAuditFailureAt() {
        return lastAuditFailureAt;
    }

    public String getLastAuditFailureReason() {
        return lastAuditFailureReason;
    }

    public boolean isAuditServiceAvailable() {
        return securityAuditService != null;
    }

    @PreDestroy
    public void shutdown() {
        if (ownsExecutor && executor != null) {
            executor.shutdown();
        }
    }
}
