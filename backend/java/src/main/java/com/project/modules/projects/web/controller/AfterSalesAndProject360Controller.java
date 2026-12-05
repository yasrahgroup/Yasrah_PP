package com.project.modules.projects.web.controller;

import com.project.modules.projects.application.service.AfterSalesAndProject360Service.*;
import com.project.modules.projects.application.service.AfterSalesAndProject360Service;
import com.project.modules.projects.domain.model.AfterSalesServiceTicketEntity;
import com.project.modules.projects.domain.model.ProjectLifecycleReferenceEntity;
import com.project.modules.projects.domain.model.ProjectWarrantyEntity;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class AfterSalesAndProject360Controller {
    private final AfterSalesAndProject360Service service;

    public AfterSalesAndProject360Controller(AfterSalesAndProject360Service service) {
        this.service = service;
    }

    @GetMapping("/projects/{projectId}/360")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public Project360View getProject360(@PathVariable UUID projectId) {
        return service.getProject360(projectId);
    }

    @PostMapping("/projects/{projectId}/lifecycle-references")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public ProjectLifecycleReferenceEntity addLifecycleReference(
            @PathVariable UUID projectId,
            @Valid @RequestBody LifecycleReferenceRequest request
    ) {
        return service.addLifecycleReference(
                projectId,
                request.referenceType(),
                request.referenceId(),
                request.referenceNumber(),
                request.status(),
                request.occurredAt(),
                request.metadataJson()
        );
    }

    @GetMapping("/warranties")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<ProjectWarrantyEntity> listWarranties(@RequestParam UUID projectId) {
        return service.listWarranties(projectId);
    }

    @PostMapping("/warranties")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public ProjectWarrantyEntity createWarranty(@Valid @RequestBody WarrantyCreateRequest request) {
        return service.createWarranty(request);
    }

    @PostMapping("/warranties/{warrantyId}/activate")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public ProjectWarrantyEntity activateWarranty(@PathVariable UUID warrantyId) {
        return service.activateWarranty(warrantyId);
    }

    @GetMapping("/service-tickets")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<AfterSalesServiceTicketEntity> listTickets(@RequestParam(required = false) UUID projectId) {
        return service.listTickets(projectId);
    }

    @PostMapping("/service-tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public AfterSalesServiceTicketEntity createTicket(@Valid @RequestBody TicketCreateRequest request) {
        return service.createTicket(request);
    }

    @PatchMapping("/service-tickets/{ticketId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public AfterSalesServiceTicketEntity updateTicket(
            @PathVariable UUID ticketId,
            @Valid @RequestBody TicketUpdateRequest request
    ) {
        return service.updateTicket(ticketId, request);
    }
}
