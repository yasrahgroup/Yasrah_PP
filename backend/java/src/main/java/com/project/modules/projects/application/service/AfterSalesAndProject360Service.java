package com.project.modules.projects.application.service;

import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.projects.domain.model.AfterSalesServiceTicketEntity;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.domain.model.ProjectLifecycleReferenceEntity;
import com.project.modules.projects.domain.model.ProjectWarrantyEntity;
import com.project.modules.projects.infrastructure.repository.AfterSalesServiceTicketRepository;
import com.project.modules.projects.infrastructure.repository.ProjectLifecycleReferenceRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.projects.infrastructure.repository.ProjectWarrantyRepository;
import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class AfterSalesAndProject360Service {
    public record WarrantyCreateRequest(
            @NotNull UUID projectId, @NotNull UUID customerId, String warrantyType,
            @NotNull LocalDate startDate, @NotNull LocalDate endDate, String terms
    ) {}
    public record TicketCreateRequest(
            UUID projectId, @NotNull UUID customerId, UUID warrantyId,
            String category, String priority, @NotBlank String subject,
            String description, String assignedTo
    ) {}
    public record TicketUpdateRequest(String status, String assignedTo, Instant scheduledAt, String resolution) {}
    public record LifecycleReferenceRequest(String referenceType, UUID referenceId, String referenceNumber, String status, Instant occurredAt, String metadataJson) {}
    public record Project360View(ProjectEntity project, List<ProjectLifecycleReferenceEntity> lifecycle, List<ProjectWarrantyEntity> warranties, List<AfterSalesServiceTicketEntity> tickets) {}

    private final ProjectRepository projectRepository;
    private final ProjectWarrantyRepository warrantyRepository;
    private final AfterSalesServiceTicketRepository ticketRepository;
    private final ProjectLifecycleReferenceRepository lifecycleRepository;
    private static final Set<String> TICKET_STATUSES = Set.of(
            "OPEN", "ASSIGNED", "IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED", "CANCELLED"
    );

    public AfterSalesAndProject360Service(
            ProjectRepository projectRepository,
            ProjectWarrantyRepository warrantyRepository,
            AfterSalesServiceTicketRepository ticketRepository,
            ProjectLifecycleReferenceRepository lifecycleRepository
    ) {
        this.projectRepository = projectRepository;
        this.warrantyRepository = warrantyRepository;
        this.ticketRepository = ticketRepository;
        this.lifecycleRepository = lifecycleRepository;
    }

    private String actor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null ? authentication.getName() : "system";
    }

    private String nextNo(String prefix) {
        return prefix + "-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase();
    }

    public List<ProjectWarrantyEntity> listWarranties(UUID projectId) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (projectId == null) {
            throw new IllegalArgumentException("projectId is required");
        }
        return warrantyRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(tenantId, projectId);
    }

    @Transactional
    public ProjectWarrantyEntity createWarranty(WarrantyCreateRequest request) {
        if (request.endDate().isBefore(request.startDate())) {
            throw new IllegalArgumentException("Warranty end date must not be before start date");
        }
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectEntity project = projectRepository.findByIdAndTenantId(request.projectId(), tenantId)
                .filter(foundProject -> foundProject.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        if (!project.getCustomerId().equals(request.customerId())) {
            throw new BusinessRuleException("Warranty customer must match the project customer");
        }
        ProjectWarrantyEntity warranty = new ProjectWarrantyEntity();
        warranty.setTenantId(tenantId);
        warranty.setWarrantyNo(nextNo("WAR"));
        warranty.setProjectId(request.projectId());
        warranty.setCustomerId(request.customerId());
        warranty.setWarrantyType(request.warrantyType() != null ? request.warrantyType() : "STANDARD");
        warranty.setStatus("PENDING");
        warranty.setStartDate(request.startDate());
        warranty.setEndDate(request.endDate());
        warranty.setTerms(request.terms());
        ProjectWarrantyEntity saved = warrantyRepository.save(warranty);
        addLifecycleReference(saved.getProjectId(), "WARRANTY", saved.getId(), saved.getWarrantyNo(), saved.getStatus(), saved.getCreatedAt(), null);
        return saved;
    }

    @Transactional
    public ProjectWarrantyEntity activateWarranty(UUID warrantyId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectWarrantyEntity warranty = warrantyRepository.findByIdAndTenantId(warrantyId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Warranty not found"));
        if (!"PENDING".equals(warranty.getStatus()) && !"SUSPENDED".equals(warranty.getStatus())) {
            throw new IllegalArgumentException("Only pending or suspended warranties can be activated");
        }
        warranty.setStatus("ACTIVE");
        warranty.setActivatedBy(actor());
        warranty.setActivatedAt(Instant.now());
        ProjectWarrantyEntity saved = warrantyRepository.save(warranty);
        addLifecycleReference(saved.getProjectId(), "WARRANTY", saved.getId(), saved.getWarrantyNo(), saved.getStatus(), saved.getActivatedAt(), null);
        return saved;
    }

    public List<AfterSalesServiceTicketEntity> listTickets(UUID projectId) {
        UUID tenantId = TenantContext.currentOrDefault();
        return projectId != null
                ? ticketRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(tenantId, projectId)
                : ticketRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    @Transactional
    public AfterSalesServiceTicketEntity createTicket(TicketCreateRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (request.projectId() != null) {
            ProjectEntity project = projectRepository.findByIdAndTenantId(request.projectId(), tenantId)
                    .filter(foundProject -> foundProject.getDeletedAt() == null)
                    .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
            if (!project.getCustomerId().equals(request.customerId())) {
                throw new BusinessRuleException("Service ticket customer must match the project customer");
            }
        }
        if (request.warrantyId() != null) {
            ProjectWarrantyEntity warranty = warrantyRepository.findByIdAndTenantId(request.warrantyId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Warranty not found"));
            if (!warranty.getCustomerId().equals(request.customerId())
                    || (request.projectId() != null && !warranty.getProjectId().equals(request.projectId()))) {
                throw new BusinessRuleException("Service ticket warranty must match its project and customer");
            }
        }
        AfterSalesServiceTicketEntity ticket = new AfterSalesServiceTicketEntity();
        ticket.setTenantId(tenantId);
        ticket.setTicketNo(nextNo("SVC"));
        ticket.setProjectId(request.projectId());
        ticket.setCustomerId(request.customerId());
        ticket.setWarrantyId(request.warrantyId());
        ticket.setCategory(request.category() != null ? request.category() : "GENERAL");
        ticket.setPriority(request.priority() != null ? request.priority() : "NORMAL");
        ticket.setStatus("OPEN");
        ticket.setSubject(request.subject());
        ticket.setDescription(request.description());
        ticket.setAssignedTo(request.assignedTo());
        ticket.setCreatedBy(actor());
        AfterSalesServiceTicketEntity saved = ticketRepository.save(ticket);
        if (saved.getProjectId() != null) {
            addLifecycleReference(saved.getProjectId(), "SERVICE", saved.getId(), saved.getTicketNo(), saved.getStatus(), saved.getCreatedAt(), null);
        }
        return saved;
    }

    @Transactional
    public AfterSalesServiceTicketEntity updateTicket(UUID ticketId, TicketUpdateRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        AfterSalesServiceTicketEntity ticket = ticketRepository.findByIdAndTenantId(ticketId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Service ticket not found"));
        if (request.status() != null) {
            if (!TICKET_STATUSES.contains(request.status())) {
                throw new IllegalArgumentException("Invalid service ticket status");
            }
            if (!isAllowedTicketTransition(ticket.getStatus(), request.status())) {
                throw new BusinessRuleException("Invalid service ticket transition from "
                        + ticket.getStatus() + " to " + request.status());
            }
            ticket.setStatus(request.status());
        }
        if (request.assignedTo() != null) ticket.setAssignedTo(request.assignedTo());
        if (request.scheduledAt() != null) ticket.setScheduledAt(request.scheduledAt());
        if (request.resolution() != null) ticket.setResolution(request.resolution());
        if (List.of("RESOLVED", "CLOSED").contains(ticket.getStatus())) ticket.setResolvedAt(Instant.now());
        AfterSalesServiceTicketEntity saved = ticketRepository.save(ticket);
        if (saved.getProjectId() != null) {
            addLifecycleReference(saved.getProjectId(), "SERVICE", saved.getId(), saved.getTicketNo(), saved.getStatus(), Instant.now(), null);
        }
        return saved;
    }

    private boolean isAllowedTicketTransition(String current, String next) {
        return switch (current) {
            case "OPEN" -> Set.of("ASSIGNED", "IN_PROGRESS", "CANCELLED").contains(next);
            case "ASSIGNED" -> Set.of("IN_PROGRESS", "CANCELLED").contains(next);
            case "IN_PROGRESS" -> Set.of("ASSIGNED", "PENDING_CUSTOMER", "RESOLVED", "CANCELLED").contains(next);
            case "PENDING_CUSTOMER" -> Set.of("IN_PROGRESS", "RESOLVED", "CANCELLED").contains(next);
            case "RESOLVED" -> Set.of("IN_PROGRESS", "CLOSED").contains(next);
            default -> false;
        };
    }

    @Transactional
    public ProjectLifecycleReferenceEntity addLifecycleReference(
            UUID projectId, String referenceType, UUID referenceId, String referenceNumber,
            String status, Instant occurredAt, String metadataJson
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        projectRepository.findByIdAndTenantId(projectId, tenantId)
                .filter(project -> project.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        ProjectLifecycleReferenceEntity existing = lifecycleRepository
                .findByTenantIdAndProjectIdAndReferenceTypeAndReferenceId(tenantId, projectId, referenceType, referenceId)
                .orElseGet(ProjectLifecycleReferenceEntity::new);
        existing.setTenantId(tenantId);
        existing.setProjectId(projectId);
        existing.setReferenceType(referenceType);
        existing.setReferenceId(referenceId);
        existing.setReferenceNumber(referenceNumber);
        existing.setStatus(status);
        existing.setOccurredAt(occurredAt != null ? occurredAt : Instant.now());
        existing.setMetadataJson(metadataJson);
        return lifecycleRepository.save(existing);
    }

    public Project360View getProject360(UUID projectId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectEntity project = projectRepository.findByIdAndTenantId(projectId, tenantId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        return new Project360View(
                project,
                lifecycleRepository.findByTenantIdAndProjectIdOrderByOccurredAtDesc(tenantId, projectId),
                warrantyRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(tenantId, projectId),
                ticketRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(tenantId, projectId)
        );
    }
}
