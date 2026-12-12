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
public class WebhookDeliveryScheduler {

    private static final Logger log = LoggerFactory.getLogger(WebhookDeliveryScheduler.class);

    private final WebhookService webhookService;
    private final TenantRepository tenantRepository;

    public WebhookDeliveryScheduler(
            WebhookService webhookService,
            TenantRepository tenantRepository
    ) {
        this.webhookService = webhookService;
        this.tenantRepository = tenantRepository;
    }

    @Scheduled(fixedDelayString = "${app.webhook-poll-delay-ms:5000}")
    public void deliverDueEvents() {
        List<TenantEntity> tenants = tenantRepository.findAll();
        for (TenantEntity tenant : tenants) {
            if (tenant.getId() == null) {
                continue;
            }
            if ("DEACTIVATED".equalsIgnoreCase(tenant.getStatus())
                    || "SUSPENDED".equalsIgnoreCase(tenant.getStatus())) {
                continue;
            }
            TenantContext.setTenantId(tenant.getId());
            try {
                webhookService.dispatchDueDeliveries();
            } catch (Exception ex) {
                log.warn("Webhook delivery iteration failed for tenant {}: {}", tenant.getId(), ex.getMessage());
            } finally {
                TenantContext.clear();
            }
        }
    }
}
