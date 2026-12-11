package com.project.modules.reporting.web.controller;

import com.project.modules.reporting.application.service.IntegrationOutboxService;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxEventResponse;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxPublishRequest;
import com.project.modules.reporting.application.service.IntegrationOutboxService.OutboxStatusRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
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
    public List<OutboxEventResponse> list() {
        return service.listDtos();
    }

    @GetMapping("/dead-letters")
    @PreAuthorize("@authz.allow(authentication, 'REPORTING.VIEW', 'PLATFORM.SECURITY.MANAGE')")
    public List<OutboxEventResponse> listDeadLetters() {
        return service.listDeadLetters();
    }

    @GetMapping("/summary")
    @PreAuthorize("@authz.allow(authentication, 'REPORTING.VIEW', 'PLATFORM.SECURITY.MANAGE')")
    public Map<String, Long> summary() {
        return service.statusSummary();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.SECURITY.MANAGE')")
    public OutboxEventResponse publish(@Valid @RequestBody OutboxPublishRequest request) {
        return service.toResponse(service.publish(request));
    }

    @PostMapping("/{eventId}/replay")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.SECURITY.MANAGE')")
    public OutboxEventResponse replay(@PathVariable UUID eventId, Authentication authentication) {
        String actor = authentication != null ? authentication.getName() : "system";
        return service.toResponse(service.replayDeadLetter(eventId, actor));
    }

    @PatchMapping("/{eventId}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'PLATFORM.SECURITY.MANAGE')")
    public OutboxEventResponse updateStatus(
            @PathVariable UUID eventId,
            @Valid @RequestBody OutboxStatusRequest request
    ) {
        return service.toResponse(service.updateStatus(eventId, request));
    }
}
