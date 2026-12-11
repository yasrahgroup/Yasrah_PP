package com.project;

import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxPublishRequest;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import com.project.modules.reporting.infrastructure.repository.IntegrationOutboxEventRepository;
import com.project.modules.tenancy.api.TenantContext;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class OutboxR6LifecycleIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.locations", () -> "classpath:db/migration");
        registry.add("spring.flyway.baseline-on-migrate", () -> "true");
        registry.add("spring.flyway.baseline-version", () -> "1");
        registry.add("spring.flyway.validate-on-migrate", () -> "false");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("app.secret-key", () -> "testcontainers-secret-key-minimum-32-chars");
        registry.add("app.outbox-poll-delay-ms", () -> "3600000");
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.autoconfigure.exclude",
                () -> "org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration,org.springframework.boot.autoconfigure.data.redis.RedisRepositoriesAutoConfiguration");
    }

    @Autowired private IntegrationOutboxService outboxService;
    @Autowired private IntegrationOutboxEventRepository repository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private MeterRegistry meterRegistry;

    private UUID tenantA;
    private UUID tenantB;

    @BeforeEach
    void setUp() {
        TenantContext.clear();
        outboxService.setCustomDispatchHandler(null);
        tenantA = TenantContext.DEFAULT_TENANT_ID;
        tenantB = UUID.fromString("00000000-0000-0000-0000-000000000002");
        jdbcTemplate.update(
                "INSERT INTO tenants (id, slug, name, status) VALUES (?, 'tenant-b-outbox', 'Tenant B Outbox', 'ACTIVE') ON CONFLICT (id) DO NOTHING",
                tenantB
        );
        for (UUID t : List.of(tenantA, tenantB)) {
            TenantContext.setTenantId(t);
            try {
                jdbcTemplate.update("DELETE FROM integration_outbox_events WHERE tenant_id = ?", t);
            } finally {
                TenantContext.clear();
            }
        }
    }

    @AfterEach
    void tearDown() {
        outboxService.setCustomDispatchHandler(null);
        TenantContext.clear();
    }

    @Test
    void transactionalOutboxRollsBackWithBusinessTransactionAndEnforcesIdempotency() {
        UUID rolledBackEventId = UUID.randomUUID();
        TenantContext.setTenantId(tenantA);
        try {
            transactionTemplate.executeWithoutResult(status -> {
                outboxService.publish(new OutboxPublishRequest(
                        rolledBackEventId, "ORDER.CONFIRMED", "ORDER", UUID.randomUUID(), "corr-rb", "{\"ok\":true}"
                ));
                status.setRollbackOnly();
            });
        } finally {
            TenantContext.clear();
        }
        assertThat(repository.findByTenantIdAndEventId(tenantA, rolledBackEventId)).isEmpty();

        UUID idempotentEventId = UUID.randomUUID();
        TenantContext.setTenantId(tenantA);
        IntegrationOutboxEventEntity first = outboxService.publish(new OutboxPublishRequest(
                idempotentEventId, "ORDER.CONFIRMED", "ORDER", UUID.randomUUID(), "corr-1", "{\"n\":1}"
        ));
        IntegrationOutboxEventEntity second = outboxService.publish(new OutboxPublishRequest(
                idempotentEventId, "ORDER.CONFIRMED", "ORDER", UUID.randomUUID(), "corr-1", "{\"n\":1}"
        ));
        assertThat(second.getId()).isEqualTo(first.getId());
        assertThat(repository.findByTenantIdOrderByCreatedAtDesc(tenantA)).hasSize(1);
    }

    @Test
    void concurrentWorkersClaimAtomicallyWithoutDuplicateDispatchAndIsolateTenants() throws Exception {
        TenantContext.setTenantId(tenantA);
        for (int i = 0; i < 12; i++) {
            outboxService.publish(new OutboxPublishRequest(
                    UUID.randomUUID(), "INVENTORY.RESERVED", "STOCK", UUID.randomUUID(), "corr-" + i, "{\"i\":" + i + "}"
            ));
        }
        TenantContext.setTenantId(tenantB);
        UUID tenantBEvent = outboxService.publish(new OutboxPublishRequest(
                UUID.randomUUID(), "TENANT_B.EVENT", "ORDER", UUID.randomUUID(), "corr-b", "{\"b\":true}"
        )).getEventId();
        TenantContext.clear();

        Set<UUID> dispatchedIds = ConcurrentHashMap.newKeySet();
        outboxService.setCustomDispatchHandler(event -> {
            boolean added = dispatchedIds.add(event.getEventId());
            assertThat(added).as("Duplicate dispatch detected for event %s", event.getEventId()).isTrue();
            Thread.sleep(25);
        });

        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<Integer>> futures = List.of(
                pool.submit(() -> {
                    startGate.await();
                    TenantContext.setTenantId(tenantA);
                    try {
                        return outboxService.dispatchDueForCurrentTenant("worker-1", 10, Duration.ofSeconds(30));
                    } finally {
                        TenantContext.clear();
                    }
                }),
                pool.submit(() -> {
                    startGate.await();
                    TenantContext.setTenantId(tenantA);
                    try {
                        return outboxService.dispatchDueForCurrentTenant("worker-2", 10, Duration.ofSeconds(30));
                    } finally {
                        TenantContext.clear();
                    }
                }),
                pool.submit(() -> {
                    startGate.await();
                    TenantContext.setTenantId(tenantA);
                    try {
                        return outboxService.dispatchDueForCurrentTenant("worker-3", 10, Duration.ofSeconds(30));
                    } finally {
                        TenantContext.clear();
                    }
                })
        );
        startGate.countDown();

        int totalClaimed = 0;
        for (Future<Integer> f : futures) {
            totalClaimed += f.get(15, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertThat(totalClaimed).isEqualTo(12);
        assertThat(dispatchedIds).hasSize(12);
        assertThat(dispatchedIds).doesNotContain(tenantBEvent);

        TenantContext.setTenantId(tenantA);
        assertThat(outboxService.statusSummary().get("PUBLISHED")).isEqualTo(12L);

        TenantContext.setTenantId(tenantB);
        assertThat(outboxService.statusSummary().get("PENDING")).isEqualTo(1L);
        assertThat(meterRegistry.counter("yasrah.outbox.published").count()).isGreaterThanOrEqualTo(12.0);
    }

    @Test
    void leaseExpiryCrashRecoveryExponentialBackoffDeadLetterAndAuthorizedReplayWork() {
        TenantContext.setTenantId(tenantA);
        UUID crashedEventId = outboxService.publish(new OutboxPublishRequest(
                UUID.randomUUID(), "CRASH.RECOVERY", "WORK_ORDER", UUID.randomUUID(), "corr-crash", "{\"crash\":true}"
        )).getEventId();

        // Simulate a worker that claimed the event and crashed before finishing (expired lease)
        IntegrationOutboxEventEntity crashed = repository.findByTenantIdAndEventId(tenantA, crashedEventId).orElseThrow();
        crashed.setStatus("PROCESSING");
        crashed.setLockedBy("dead-worker-99");
        crashed.setLockedUntil(Instant.now().minusSeconds(120));
        repository.saveAndFlush(crashed);

        outboxService.setCustomDispatchHandler(event -> {
            // succeed on recovery
        });
        int recovered = outboxService.dispatchDueForCurrentTenant("recovery-worker", 10, Duration.ofSeconds(30));
        assertThat(recovered).isEqualTo(1);
        IntegrationOutboxEventEntity recoveredEntity = repository.findByTenantIdAndEventId(tenantA, crashedEventId).orElseThrow();
        assertThat(recoveredEntity.getStatus()).isEqualTo("PUBLISHED");
        assertThat(recoveredEntity.getLockedBy()).isNull();
        assertThat(recoveredEntity.getLockedUntil()).isNull();

        // Now test backoff -> DEAD_LETTER -> replay
        UUID failingEventId = outboxService.publish(new OutboxPublishRequest(
                UUID.randomUUID(), "FAILING.EVENT", "INVOICE", UUID.randomUUID(), "corr-fail", "{\"fail\":true}"
        )).getEventId();

        AtomicBoolean shouldFail = new AtomicBoolean(true);
        outboxService.setCustomDispatchHandler(event -> {
            if (shouldFail.get()) {
                throw new RuntimeException("Simulated downstream 503");
            }
        });

        for (int attempt = 1; attempt <= IntegrationOutboxService.MAX_ATTEMPTS; attempt++) {
            IntegrationOutboxEventEntity before = repository.findByTenantIdAndEventId(tenantA, failingEventId).orElseThrow();
            before.setNextAttemptAt(Instant.now().minusSeconds(1));
            repository.saveAndFlush(before);

            outboxService.dispatchDueForCurrentTenant("retry-worker", 10, Duration.ofSeconds(30));
            IntegrationOutboxEventEntity after = repository.findByTenantIdAndEventId(tenantA, failingEventId).orElseThrow();
            if (attempt < IntegrationOutboxService.MAX_ATTEMPTS) {
                assertThat(after.getStatus()).isEqualTo("FAILED");
                assertThat(after.getNextAttemptAt()).isAfter(Instant.now());
            } else {
                assertThat(after.getStatus()).isEqualTo("DEAD_LETTER");
            }
        }

        assertThat(outboxService.listDeadLetters()).extracting(IntegrationOutboxService.OutboxEventResponse::eventId)
                .contains(failingEventId);

        shouldFail.set(false);
        IntegrationOutboxEventEntity replayed = outboxService.replayDeadLetter(failingEventId, "sec-admin@yasrah.io");
        assertThat(replayed.getStatus()).isEqualTo("PENDING");
        assertThat(replayed.getAttempts()).isZero();
        assertThat(replayed.getReplayedBy()).isEqualTo("sec-admin@yasrah.io");

        outboxService.dispatchDueForCurrentTenant("replay-worker", 10, Duration.ofSeconds(30));
        IntegrationOutboxEventEntity finalState = repository.findByTenantIdAndEventId(tenantA, failingEventId).orElseThrow();
        assertThat(finalState.getStatus()).isEqualTo("PUBLISHED");
        assertThat(meterRegistry.counter("yasrah.outbox.dead_letter").count()).isGreaterThanOrEqualTo(1.0);
        assertThat(meterRegistry.counter("yasrah.outbox.replayed").count()).isGreaterThanOrEqualTo(1.0);
    }
}
