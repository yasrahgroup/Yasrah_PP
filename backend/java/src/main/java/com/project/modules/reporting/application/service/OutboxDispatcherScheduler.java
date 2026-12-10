package com.project.modules.reporting.application.service;

import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class OutboxDispatcherScheduler {

    private static final Logger log = LoggerFactory.getLogger(OutboxDispatcherScheduler.class);

    private final IntegrationOutboxService outboxService;
    private final TenantRepository tenantRepository;

    public OutboxDispatcherScheduler(
            IntegrationOutboxService outboxService,
            TenantRepository tenantRepository
    ) {
        this.outboxService = outboxService;
        this.tenantRepository = tenantRepository;
    }

    @Scheduled(fixedDelayString = "${app.outbox-poll-delay-ms:10000}")
    public void dispatchDueOutboxEvents() {
        List<TenantEntity> tenants = tenantRepository.findAll();
        for (TenantEntity tenant : tenants) {
            if (tenant.getId() == null) continue;
            if ("DEACTIVATED".equalsIgnoreCase(tenant.getStatus()) || "SUSPENDED".equalsIgnoreCase(tenant.getStatus())) {
                continue;
            }
            TenantContext.setTenantId(tenant.getId());
            try {
                outboxService.dispatchDueForCurrentTenant();
            } catch (Exception ex) {
                log.warn("Outbox dispatch iteration failed for tenant {}: {}", tenant.getId(), ex.getMessage());
            } finally {
                TenantContext.clear();
            }
        }
    }
}
