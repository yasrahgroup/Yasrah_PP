package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.inventory.domain.model.MaterialType;
import com.project.modules.inventory.domain.model.RawMaterialEntity;
import com.project.modules.inventory.domain.model.UnitOfMeasure;
import com.project.modules.inventory.infrastructure.repository.RawMaterialRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class OptimisticLockingConcurrencyTest {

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

    @Autowired private CustomerRepository customerRepository;
    @Autowired private RawMaterialRepository rawMaterialRepository;
    @Autowired private WorkCenterRepository workCenterRepository;
    @Autowired private TransactionTemplate transactionTemplate;

    @AfterEach
    void clearTenant() {
        TenantContext.clear();
    }

    @Test
    void concurrentUpdateOnCustomerThrowsOptimisticLockingFailure() throws Exception {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        UUID id = transactionTemplate.execute(status -> {
            CustomerEntity c = new CustomerEntity();
            c.setTenantId(TenantContext.DEFAULT_TENANT_ID);
            c.setName("Concurrent Glass Corp");
            c.setCode("CUST-CONC-" + UUID.randomUUID().toString().substring(0, 6));
            return customerRepository.saveAndFlush(c).getId();
        });

        CustomerEntity staleCopy = customerRepository.findById(id).orElseThrow();

        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<?> winner = pool.submit(() -> {
                TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
                try {
                    transactionTemplate.executeWithoutResult(status -> {
                        CustomerEntity fresh = customerRepository.findById(id).orElseThrow();
                        fresh.setName("Updated by Thread 1");
                        customerRepository.saveAndFlush(fresh);
                    });
                } finally {
                    TenantContext.clear();
                }
            });
            winner.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdown();
        }

        staleCopy.setName("Stale Update by Thread 2");
        assertThatThrownBy(() -> customerRepository.saveAndFlush(staleCopy))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
        assertThat(customerRepository.findById(id).orElseThrow().getName()).isEqualTo("Updated by Thread 1");
    }

    @Test
    void concurrentUpdateOnRawMaterialThrowsOptimisticLockingFailure() throws Exception {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        UUID id = transactionTemplate.execute(status -> {
            RawMaterialEntity rm = new RawMaterialEntity();
            rm.setTenantId(TenantContext.DEFAULT_TENANT_ID);
            rm.setCode("RM-CONC-" + UUID.randomUUID().toString().substring(0, 6));
            rm.setName("Clear Float 10mm");
            rm.setMaterialType(MaterialType.GLASS_SHEET);
            rm.setUnitOfMeasure(UnitOfMeasure.SHEET);
            return rawMaterialRepository.saveAndFlush(rm).getId();
        });

        RawMaterialEntity staleCopy = rawMaterialRepository.findById(id).orElseThrow();

        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<?> winner = pool.submit(() -> {
                TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
                try {
                    transactionTemplate.executeWithoutResult(status -> {
                        RawMaterialEntity fresh = rawMaterialRepository.findById(id).orElseThrow();
                        fresh.setName("Clear Float 10mm - Rev 2");
                        rawMaterialRepository.saveAndFlush(fresh);
                    });
                } finally {
                    TenantContext.clear();
                }
            });
            winner.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdown();
        }

        staleCopy.setName("Clear Float 10mm - Stale");
        assertThatThrownBy(() -> rawMaterialRepository.saveAndFlush(staleCopy))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
        assertThat(rawMaterialRepository.findById(id).orElseThrow().getName()).isEqualTo("Clear Float 10mm - Rev 2");
    }

    @Test
    void concurrentUpdateOnWorkCenterThrowsOptimisticLockingFailure() throws Exception {
        TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
        UUID id = transactionTemplate.execute(status -> {
            WorkCenterEntity wc = new WorkCenterEntity();
            wc.setCode("WC-CONC-" + UUID.randomUUID().toString().substring(0, 6));
            wc.setName("CNC Line 1");
            wc.setStage(StageEnum.CUTTING);
            return workCenterRepository.saveAndFlush(wc).getId();
        });

        WorkCenterEntity staleCopy = workCenterRepository.findById(id).orElseThrow();

        CountDownLatch ready = new CountDownLatch(1);
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<?> winner = pool.submit(() -> {
                TenantContext.setTenantId(TenantContext.DEFAULT_TENANT_ID);
                try {
                    ready.countDown();
                    transactionTemplate.executeWithoutResult(status -> {
                        WorkCenterEntity fresh = workCenterRepository.findById(id).orElseThrow();
                        fresh.setName("CNC Line 1 - Updated");
                        workCenterRepository.saveAndFlush(fresh);
                    });
                } finally {
                    TenantContext.clear();
                }
            });
            ready.await(5, TimeUnit.SECONDS);
            winner.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdown();
        }

        staleCopy.setName("CNC Line 1 - Stale");
        assertThatThrownBy(() -> workCenterRepository.saveAndFlush(staleCopy))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
        assertThat(workCenterRepository.findById(id).orElseThrow().getName()).isEqualTo("CNC Line 1 - Updated");
    }
}
