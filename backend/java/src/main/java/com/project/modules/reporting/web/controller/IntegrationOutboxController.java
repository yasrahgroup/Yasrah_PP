package com.project.modules.reporting.web.controller;

import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxPublishRequest;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxStatusRequest;
import com.project.modules.reporting.domain.model.IntegrationOutboxEventEntity;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/integration/outbox")
public class IntegrationOutboxController {
    private final IntegrationOutboxService service;

    public IntegrationOutboxController(IntegrationOutboxService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'REPORTING.VIEW', 'PLATFORM.SECURITY.MANAGE')")
    public List<IntegrationOutboxEventEntity> list() {
        return service.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.SECURITY.MANAGE')")
    public IntegrationOutboxEventEntity publish(@Valid @RequestBody OutboxPublishRequest request) {
        return service.publish(request);
    }

    @PatchMapping("/{eventId}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.SECURITY.MANAGE')")
    public IntegrationOutboxEventEntity updateStatus(
            @PathVariable UUID eventId,
            @Valid @RequestBody OutboxStatusRequest request
    ) {
        return service.updateStatus(eventId, request);
    }
}
