package com.project.modules.reporting.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.OutboxPublisher;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.tenancy.api.TenantContext;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class IntegrationOutboxService implements OutboxPublisher {

    public static final int MAX_ATTEMPTS = 5;
    public static final int DEFAULT_BATCH_SIZE = 50;
    public static final Duration DEFAULT_LEASE_DURATION = Duration.ofSeconds(60);
    private static final Logger log = LoggerFactory.getLogger(IntegrationOutboxService.class);

    public record OutboxPublishRequest(
            UUID eventId, String eventType, String aggregateType, UUID aggregateId,
            String correlationId, String payload
    ) {}

    public record OutboxStatusRequest(String status, String lastError) {}

    public record OutboxEventResponse(
            UUID id,
            UUID tenantId,
            UUID eventId,
            String eventType,
            String aggregateType,
            UUID aggregateId,
            String correlationId,
            String payload,
            String status,
            Integer attempts,
            Instant nextAttemptAt,
            Instant publishedAt,
            String lastError,
            String lockedBy,
            Instant lockedUntil,
            Instant replayedAt,
            String replayedBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    @FunctionalInterface
    public interface OutboxHandler {
        void dispatch(IntegrationOutboxEventEntity event) throws Exception;
    }

    private final IntegrationOutboxEventRepository repository;
    private final WebhookService webhookService;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;
    private final MeterRegistry meterRegistry;
    private final TransactionTemplate transactionTemplate;
    private volatile Boolean isPostgres;
    private OutboxHandler customDispatchHandler;

    public IntegrationOutboxService(IntegrationOutboxEventRepository repository) {
        this(repository, null, new ObjectMapper(), null, null, null);
    }

    @Autowired
    public IntegrationOutboxService(
            IntegrationOutboxEventRepository repository,
            ObjectProvider<WebhookService> webhookServiceProvider,
            ObjectProvider<ObjectMapper> objectMapperProvider,
            ObjectProvider<JdbcTemplate> jdbcTemplateProvider,
            ObjectProvider<MeterRegistry> meterRegistryProvider,
            ObjectProvider<TransactionTemplate> transactionTemplateProvider
    ) {
        this(
                repository,
                webhookServiceProvider != null ? webhookServiceProvider.getIfAvailable() : null,
                objectMapperProvider != null && objectMapperProvider.getIfAvailable() != null
                        ? objectMapperProvider.getIfAvailable()
                        : new ObjectMapper(),
                jdbcTemplateProvider != null ? jdbcTemplateProvider.getIfAvailable() : null,
                meterRegistryProvider != null ? meterRegistryProvider.getIfAvailable() : null,
                transactionTemplateProvider != null ? transactionTemplateProvider.getIfAvailable() : null
        );
    }

    public IntegrationOutboxService(
            IntegrationOutboxEventRepository repository,
            WebhookService webhookService,
            ObjectMapper objectMapper
    ) {
        this(repository, webhookService, objectMapper, null, null, null);
    }

    public IntegrationOutboxService(
            IntegrationOutboxEventRepository repository,
            WebhookService webhookService,
            ObjectMapper objectMapper,
            JdbcTemplate jdbcTemplate,
            MeterRegistry meterRegistry,
            TransactionTemplate transactionTemplate
    ) {
        this.repository = repository;
        this.webhookService = webhookService;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.jdbcTemplate = jdbcTemplate;
        this.meterRegistry = meterRegistry;
        this.transactionTemplate = transactionTemplate;
    }

    public void setCustomDispatchHandler(OutboxHandler customDispatchHandler) {
        this.customDispatchHandler = customDispatchHandler;
    }

    @Override
    @Transactional
    public UUID publish(UUID eventId, String eventType, String aggregateType, UUID aggregateId, String correlationId, String payload) {
        return publish(new OutboxPublishRequest(eventId, eventType, aggregateType, aggregateId, correlationId, payload)).getEventId();
    }

    @Transactional
    public IntegrationOutboxEventEntity publish(OutboxPublishRequest request) {
        if (request.eventType() == null || request.eventType().isBlank()) {
            throw new IllegalArgumentException("eventType is required");
        }
        if (request.aggregateType() == null || request.aggregateType().isBlank()) {
            throw new IllegalArgumentException("aggregateType is required");
        }
        if (request.aggregateId() == null) {
            throw new IllegalArgumentException("aggregateId is required");
        }
        if (request.payload() == null || request.payload().isBlank()) {
            throw new IllegalArgumentException("payload is required");
        }

        UUID tenantId = TenantContext.currentOrDefault();
        UUID eventId = request.eventId() != null ? request.eventId() : UUID.randomUUID();
        return repository.findByTenantIdAndEventId(tenantId, eventId).orElseGet(() -> {
            IntegrationOutboxEventEntity event = new IntegrationOutboxEventEntity();
            event.setTenantId(tenantId);
            event.setEventId(eventId);
            event.setEventType(request.eventType());
            event.setAggregateType(request.aggregateType());
            event.setAggregateId(request.aggregateId());
            event.setCorrelationId(request.correlationId());
            event.setPayload(request.payload());
            event.setStatus("PENDING");
            event.setAttempts(0);
            event.setNextAttemptAt(Instant.now());
            try {
                return repository.saveAndFlush(event);
            } catch (DataIntegrityViolationException duplicateEx) {
                return repository.findByTenantIdAndEventId(tenantId, eventId)
                        .orElseThrow(() -> duplicateEx);
            }
        });
    }

    public List<IntegrationOutboxEventEntity> list() {
        return repository.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    public List<OutboxEventResponse> listDtos() {
        return list().stream().map(this::toResponse).toList();
    }

    public List<OutboxEventResponse> listDeadLetters() {
        UUID tenantId = TenantContext.currentOrDefault();
        return repository.findByTenantIdAndStatusOrderByUpdatedAtDesc(tenantId, "DEAD_LETTER")
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public Map<String, Long> statusSummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        Map<String, Long> summary = new LinkedHashMap<>();
        for (String status : List.of("PENDING", "PROCESSING", "FAILED", "PUBLISHED", "DEAD_LETTER")) {
            summary.put(status, repository.countByTenantIdAndStatus(tenantId, status));
        }
        return summary;
    }

    @Transactional
    public IntegrationOutboxEventEntity replayDeadLetter(UUID eventId, String actor) {
        UUID tenantId = TenantContext.currentOrDefault();
        IntegrationOutboxEventEntity event = repository.findByTenantIdAndEventId(tenantId, eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Outbox event not found"));
        if (!"DEAD_LETTER".equals(event.getStatus()) && !"FAILED".equals(event.getStatus())) {
            throw new IllegalStateException("Only DEAD_LETTER or FAILED events can be replayed");
        }
        event.setStatus("PENDING");
        event.setAttempts(0);
        event.setNextAttemptAt(Instant.now());
        event.setLastError(null);
        event.setLockedBy(null);
        event.setLockedUntil(null);
        event.setReplayedAt(Instant.now());
        event.setReplayedBy(actor != null && !actor.isBlank() ? actor : "system");
        IntegrationOutboxEventEntity saved = repository.save(event);
        incrementMetric("yasrah.outbox.replayed");
        log.info("Outbox event {} replayed by {} for tenant {}", eventId, saved.getReplayedBy(), tenantId);
        return saved;
    }

    @Transactional
    public long purgePublishedBefore(Instant cutoff) {
        UUID tenantId = TenantContext.currentOrDefault();
        return repository.deleteByTenantIdAndStatusAndPublishedAtBefore(tenantId, "PUBLISHED", cutoff);
    }

    @Transactional
    public IntegrationOutboxEventEntity updateStatus(UUID eventId, OutboxStatusRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        IntegrationOutboxEventEntity event = repository.findByTenantIdAndEventId(tenantId, eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Outbox event not found"));
        String status = request.status();
        if (!List.of("PENDING", "PROCESSING", "PUBLISHED", "FAILED", "DEAD_LETTER").contains(status)) {
            throw new IllegalArgumentException("Invalid outbox status");
        }
        event.setStatus(status);
        event.setAttempts(event.getAttempts() + 1);
        event.setLastError(request.lastError());
        if ("PUBLISHED".equals(status)) {
            event.setPublishedAt(Instant.now());
            event.setLockedBy(null);
            event.setLockedUntil(null);
        }
        return repository.save(event);
    }

    public int dispatchDueForCurrentTenant() {
        return dispatchDueForCurrentTenant("worker-" + Thread.currentThread().getId(), DEFAULT_BATCH_SIZE, DEFAULT_LEASE_DURATION);
    }

    public int dispatchDueForCurrentTenant(String workerId, int batchSize, Duration leaseDuration) {
        UUID tenantId = TenantContext.requireTenantId();
        List<IntegrationOutboxEventEntity> claimed = claimDueEvents(tenantId, workerId, batchSize, leaseDuration);
        int processed = 0;
        for (IntegrationOutboxEventEntity event : claimed) {
            dispatchClaimedEvent(event);
            processed++;
        }
        return processed;
    }

    public List<IntegrationOutboxEventEntity> claimDueEvents(
            UUID tenantId, String workerId, int batchSize, Duration leaseDuration
    ) {
        Instant now = Instant.now();
        Instant lockedUntil = now.plus(leaseDuration != null ? leaseDuration : DEFAULT_LEASE_DURATION);
        int effectiveBatch = batchSize > 0 ? batchSize : DEFAULT_BATCH_SIZE;
        String effectiveWorker = (workerId != null && !workerId.isBlank()) ? workerId : "worker-default";

        if (isPostgresDatabase()) {
            return claimDueEventsPostgres(tenantId, effectiveWorker, effectiveBatch, now, lockedUntil);
        }
        return claimDueEventsFallback(tenantId, effectiveWorker, effectiveBatch, now, lockedUntil);
    }

    private List<IntegrationOutboxEventEntity> claimDueEventsPostgres(
            UUID tenantId, String workerId, int batchSize, Instant now, Instant lockedUntil
    ) {
        String sql = """
                UPDATE integration_outbox_events
                SET status = 'PROCESSING',
                    locked_by = ?,
                    locked_until = ?,
                    updated_at = ?
                WHERE id IN (
                    SELECT id FROM integration_outbox_events
                    WHERE tenant_id = ?
                      AND (
                        (status IN ('PENDING', 'FAILED') AND next_attempt_at <= ?)
                        OR (status = 'PROCESSING' AND locked_until IS NOT NULL AND locked_until <= ?)
                      )
                    ORDER BY created_at ASC
                    LIMIT ?
                    FOR UPDATE SKIP LOCKED
                )
                RETURNING id
                """;
        Timestamp nowTs = Timestamp.from(now);
        Timestamp lockTs = Timestamp.from(lockedUntil);
        List<UUID> claimedIds = executeInTransaction(() -> jdbcTemplate.queryForList(
                sql,
                UUID.class,
                workerId,
                lockTs,
                nowTs,
                tenantId,
                nowTs,
                nowTs,
                batchSize
        ));
        if (claimedIds == null || claimedIds.isEmpty()) {
            return List.of();
        }
        incrementMetric("yasrah.outbox.claimed", claimedIds.size());
        return repository.findAllById(claimedIds);
    }

    private synchronized List<IntegrationOutboxEventEntity> claimDueEventsFallback(
            UUID tenantId, String workerId, int batchSize, Instant now, Instant lockedUntil
    ) {
        return executeInTransaction(() -> {
            List<IntegrationOutboxEventEntity> due = new ArrayList<>(repository
                    .findTop50ByTenantIdAndStatusInAndNextAttemptAtLessThanEqualOrderByCreatedAtAsc(
                            tenantId, List.of("PENDING", "FAILED"), now));
            List<IntegrationOutboxEventEntity> expired = repository
                    .findTop50ByTenantIdAndStatusAndLockedUntilLessThanEqualOrderByCreatedAtAsc(
                            tenantId, "PROCESSING", now);
            if (!expired.isEmpty()) {
                incrementMetric("yasrah.outbox.lease_reclaimed", expired.size());
                due.addAll(expired);
            }
            if (due.isEmpty()) {
                return List.<IntegrationOutboxEventEntity>of();
            }
            List<IntegrationOutboxEventEntity> batch = due.size() > batchSize ? due.subList(0, batchSize) : due;
            for (IntegrationOutboxEventEntity event : batch) {
                event.setStatus("PROCESSING");
                event.setLockedBy(workerId);
                event.setLockedUntil(lockedUntil);
            }
            List<IntegrationOutboxEventEntity> saved = repository.saveAll(batch);
            incrementMetric("yasrah.outbox.claimed", saved.size());
            return saved;
        });
    }

    private void dispatchClaimedEvent(IntegrationOutboxEventEntity event) {
        try {
            if (customDispatchHandler != null) {
                customDispatchHandler.dispatch(event);
            } else if (webhookService != null) {
                String normalizedType = event.getEventType()
                        .toLowerCase(Locale.ROOT)
                        .replaceAll("[^a-z0-9_.-]", ".");
                if (normalizedType.isBlank() || !Character.isLetter(normalizedType.charAt(0))) {
                    normalizedType = "evt." + normalizedType;
                }
                if (normalizedType.length() > 120) {
                    normalizedType = normalizedType.substring(0, 120);
                }
                Object payloadObj;
                try {
                    JsonNode node = objectMapper.readTree(event.getPayload());
                    payloadObj = (node != null && node.isObject())
                            ? node
                            : Map.of("payload", event.getPayload(), "aggregateType", event.getAggregateType(), "aggregateId", event.getAggregateId().toString());
                } catch (Exception parseEx) {
                    payloadObj = Map.of("rawPayload", event.getPayload());
                }
                webhookService.publishSystemEvent(
                        "outbox-" + event.getEventId(),
                        normalizedType,
                        payloadObj
                );
            }
            executeInTransaction(() -> {
                IntegrationOutboxEventEntity fresh = repository.findById(event.getId()).orElse(event);
                fresh.setAttempts(fresh.getAttempts() + 1);
                fresh.setStatus("PUBLISHED");
                fresh.setPublishedAt(Instant.now());
                fresh.setLastError(null);
                fresh.setLockedBy(null);
                fresh.setLockedUntil(null);
                repository.save(fresh);
                return null;
            });
            incrementMetric("yasrah.outbox.published");
        } catch (Exception ex) {
            executeInTransaction(() -> {
                IntegrationOutboxEventEntity fresh = repository.findById(event.getId()).orElse(event);
                int nextAttempts = fresh.getAttempts() + 1;
                fresh.setAttempts(nextAttempts);
                fresh.setLockedBy(null);
                fresh.setLockedUntil(null);
                String msg = ex.getMessage() != null && !ex.getMessage().isBlank()
                        ? ex.getMessage()
                        : ex.getClass().getSimpleName();
                fresh.setLastError(msg.length() > 1000 ? msg.substring(0, 1000) : msg);

                if (nextAttempts >= MAX_ATTEMPTS) {
                    fresh.setStatus("DEAD_LETTER");
                    incrementMetric("yasrah.outbox.dead_letter");
                    log.error("Outbox event {} (type={}) moved to DEAD_LETTER after {} attempts: {}",
                            fresh.getEventId(), fresh.getEventType(), nextAttempts, fresh.getLastError());
                } else {
                    long backoffSeconds = 5L * (1L << Math.min(nextAttempts - 1, 6));
                    fresh.setStatus("FAILED");
                    fresh.setNextAttemptAt(Instant.now().plusSeconds(backoffSeconds));
                    incrementMetric("yasrah.outbox.failed");
                    log.warn("Outbox event {} dispatch failed (attempt {}/{}), retry at {}: {}",
                            fresh.getEventId(), nextAttempts, MAX_ATTEMPTS, fresh.getNextAttemptAt(), fresh.getLastError());
                }
                repository.save(fresh);
                return null;
            });
        }
    }

    private boolean isPostgresDatabase() {
        if (jdbcTemplate == null) {
            return false;
        }
        Boolean cached = this.isPostgres;
        if (cached != null) {
            return cached;
        }
        DataSource ds = jdbcTemplate.getDataSource();
        if (ds == null) {
            this.isPostgres = false;
            return false;
        }
        try (Connection conn = ds.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            boolean pg = product != null && product.toLowerCase(Locale.ROOT).contains("postgres");
            this.isPostgres = pg;
            return pg;
        } catch (Exception e) {
            return false;
        }
    }

    private <T> T executeInTransaction(java.util.function.Supplier<T> action) {
        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    private void incrementMetric(String name) {
        incrementMetric(name, 1.0);
    }

    private void incrementMetric(String name, double amount) {
        if (meterRegistry != null && amount > 0) {
            meterRegistry.counter(name).increment(amount);
        }
    }

    public OutboxEventResponse toResponse(IntegrationOutboxEventEntity e) {
        return new OutboxEventResponse(
                e.getId(),
                e.getTenantId(),
                e.getEventId(),
                e.getEventType(),
                e.getAggregateType(),
                e.getAggregateId(),
                e.getCorrelationId(),
                e.getPayload(),
                e.getStatus(),
                e.getAttempts(),
                e.getNextAttemptAt(),
                e.getPublishedAt(),
                e.getLastError(),
                e.getLockedBy(),
                e.getLockedUntil(),
                e.getReplayedAt(),
                e.getReplayedBy(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
