package com.project.modules.projects.application.service;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.projects.domain.model.HandoverChecklistEntity;
import com.project.modules.projects.domain.model.HandoverChecklistItemEntity;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.InstallationTeamMemberEntity;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import com.project.modules.projects.domain.model.ProjectSnagPhotoEntity;
import com.project.modules.projects.domain.model.SiteMaterialConsumptionEntity;
import com.project.modules.projects.infrastructure.repository.HandoverChecklistItemRepository;
import com.project.modules.projects.infrastructure.repository.HandoverChecklistRepository;
import com.project.modules.projects.infrastructure.repository.InstallationTaskRepository;
import com.project.modules.projects.infrastructure.repository.InstallationTeamMemberRepository;
import com.project.modules.projects.infrastructure.repository.InstallationTeamRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.projects.infrastructure.repository.ProjectSnagPhotoRepository;
import com.project.modules.projects.infrastructure.repository.ProjectSnagRepository;
import com.project.modules.projects.infrastructure.repository.SiteMaterialConsumptionRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ProjectManagementService {

    public record UpdateProjectDetailsRequest(
            String status,
            String siteAddress,
            String projectManager,
            LocalDate startDate,
            LocalDate targetDate,
            BigDecimal budgetAmount,
            String notes
    ) {}

    public record ProjectDetailsView(
            UUID id,
            UUID customerId,
            String name,
            String code,
            String status,
            String siteAddress,
            String projectManager,
            LocalDate startDate,
            LocalDate targetDate,
            BigDecimal budgetAmount,
            String notes,
            int taskCount,
            int completedTaskCount,
            int openSnagCount,
            Instant createdAt
    ) {}

    public record CreateTeamRequest(
            String teamCode,
            String name,
            String supervisorName,
            String supervisorPhone,
            Integer memberCount
    ) {}

    public record CreateTaskRequest(
            UUID teamId,
            String title,
            String zoneOrFloor,
            LocalDate plannedDate,
            String notes
    ) {}

    public record UpdateTaskRequest(
            UUID teamId,
            String status,
            Integer progressPct,
            LocalDate completedDate,
            String notes
    ) {}

    public record CreateSnagRequest(
            String title,
            String location,
            String severity,
            UUID assignedTeamId,
            String assignedTo,
            LocalDate dueDate,
            String reportedBy
    ) {}

    public record UpdateSnagRequest(
            String status,
            UUID assignedTeamId,
            String assignedTo,
            LocalDate dueDate,
            String resolutionNotes
    ) {}

    public record AddSnagPhotoRequest(
            String photoUrl,
            String caption,
            String photoType,
            String uploadedBy
    ) {}

    public record SnagSignoffRequest(
            String signoffBy,
            String notes
    ) {}

    public record SnagDetailView(
            ProjectSnagEntity snag,
            List<ProjectSnagPhotoEntity> photos
    ) {}

    public record CreateTeamMemberRequest(
            String fullName,
            String role,
            String phone,
            String email
    ) {}

    public record UpdateTeamMemberRequest(
            String fullName,
            String role,
            String phone,
            String email,
            Boolean active
    ) {}

    public record CreateHandoverRequest(
            String title,
            LocalDate handoverDate,
            String notes,
            Boolean seedDefaultItems
    ) {}

    public record UpdateHandoverRequest(
            String title,
            String status,
            LocalDate handoverDate,
            String notes
    ) {}

    public record CreateHandoverItemRequest(
            String category,
            String itemName,
            String description,
            Boolean required,
            Integer sortOrder
    ) {}

    public record UpdateHandoverItemRequest(
            String status,
            String completedBy,
            String category,
            String itemName,
            String description,
            Boolean required
    ) {}

    public record HandoverSignoffRequest(
            String signoffType,
            String signoffName
    ) {}

    public record HandoverDetailView(
            HandoverChecklistEntity checklist,
            List<HandoverChecklistItemEntity> items,
            int totalItems,
            int completedItems,
            int requiredPendingItems
    ) {}

    public record CreateMaterialConsumptionRequest(
            UUID taskId,
            UUID rawMaterialId,
            String materialName,
            BigDecimal quantity,
            String unit,
            LocalDate consumptionDate,
            String notes,
            String recordedBy
    ) {}

    public record MaterialConsumptionSummary(
            String materialName,
            String unit,
            BigDecimal totalQuantity,
            long entryCount
    ) {}

    private static final List<String> TEAM_ROLES = List.of(
            "SUPERVISOR", "LEAD_INSTALLER", "INSTALLER", "QC_INSPECTOR", "SAFETY_COORDINATOR"
    );

    private static final List<String> SNAG_STATUSES = List.of(
            "OPEN", "IN_PROGRESS", "RESOLVED", "VERIFIED", "CLOSED", "REOPENED"
    );

    private final ProjectRepository projectRepository;
    private final InstallationTeamRepository teamRepository;
    private final InstallationTeamMemberRepository teamMemberRepository;
    private final InstallationTaskRepository taskRepository;
    private final ProjectSnagRepository snagRepository;
    private final ProjectSnagPhotoRepository snagPhotoRepository;
    private final HandoverChecklistRepository handoverRepository;
    private final HandoverChecklistItemRepository handoverItemRepository;
    private final SiteMaterialConsumptionRepository consumptionRepository;

    public ProjectManagementService(
            ProjectRepository projectRepository,
            InstallationTeamRepository teamRepository,
            InstallationTeamMemberRepository teamMemberRepository,
            InstallationTaskRepository taskRepository,
            ProjectSnagRepository snagRepository,
            ProjectSnagPhotoRepository snagPhotoRepository,
            HandoverChecklistRepository handoverRepository,
            HandoverChecklistItemRepository handoverItemRepository,
            SiteMaterialConsumptionRepository consumptionRepository
    ) {
        this.projectRepository = projectRepository;
        this.teamRepository = teamRepository;
        this.teamMemberRepository = teamMemberRepository;
        this.taskRepository = taskRepository;
        this.snagRepository = snagRepository;
        this.snagPhotoRepository = snagPhotoRepository;
        this.handoverRepository = handoverRepository;
        this.handoverItemRepository = handoverItemRepository;
        this.consumptionRepository = consumptionRepository;
    }

    @Transactional(readOnly = true)
    public ProjectDetailsView getProjectDetails(UUID projectId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectEntity project = projectRepository.findById(projectId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        List<InstallationTaskEntity> tasks = taskRepository.findByTenantIdAndProjectIdOrderByCreatedAtAsc(tenantId, projectId);
        List<ProjectSnagEntity> snags = snagRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(tenantId, projectId);

        int completed = (int) tasks.stream().filter(t -> "COMPLETED".equals(t.getStatus())).count();
        int openSnags = (int) snags.stream().filter(s -> "OPEN".equals(s.getStatus()) || "IN_PROGRESS".equals(s.getStatus())).count();

        return new ProjectDetailsView(
                project.getId(),
                project.getCustomerId(),
                project.getName(),
                project.getCode(),
                project.getStatus(),
                project.getSiteAddress(),
                project.getProjectManager(),
                project.getStartDate(),
                project.getTargetDate(),
                project.getBudgetAmount(),
                project.getNotes(),
                tasks.size(),
                completed,
                openSnags,
                project.getCreatedAt()
        );
    }

    @Transactional
    public ProjectDetailsView updateProjectDetails(UUID projectId, UpdateProjectDetailsRequest req) {
        ProjectEntity project = projectRepository.findById(projectId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));

        if (req.status() != null && !req.status().isBlank()) project.setStatus(req.status().trim().toUpperCase());
        if (req.siteAddress() != null) project.setSiteAddress(req.siteAddress());
        if (req.projectManager() != null) project.setProjectManager(req.projectManager());
        if (req.startDate() != null) project.setStartDate(req.startDate());
        if (req.targetDate() != null) project.setTargetDate(req.targetDate());
        if (req.budgetAmount() != null) project.setBudgetAmount(req.budgetAmount());
        if (req.notes() != null) project.setNotes(req.notes());

        projectRepository.saveAndFlush(project);
        return getProjectDetails(projectId);
    }

    @Transactional(readOnly = true)
    public List<InstallationTeamEntity> listTeams() {
        return teamRepository.findByTenantIdOrderByNameAsc(TenantContext.currentOrDefault());
    }

    @Transactional
    public InstallationTeamEntity createTeam(CreateTeamRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        InstallationTeamEntity team = new InstallationTeamEntity();
        team.setTenantId(tenantId);
        team.setTeamCode(req.teamCode() != null && !req.teamCode().isBlank()
                ? req.teamCode().trim().toUpperCase()
                : "TEAM-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase());
        team.setName(req.name());
        team.setSupervisorName(req.supervisorName());
        team.setSupervisorPhone(req.supervisorPhone());
        team.setMemberCount(req.memberCount() != null && req.memberCount() > 0 ? req.memberCount() : 1);
        return teamRepository.saveAndFlush(team);
    }

    @Transactional(readOnly = true)
    public List<InstallationTaskEntity> listTasks(UUID projectId) {
        return taskRepository.findByTenantIdAndProjectIdOrderByCreatedAtAsc(TenantContext.currentOrDefault(), projectId);
    }

    @Transactional
    public InstallationTaskEntity createTask(UUID projectId, CreateTaskRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        InstallationTaskEntity task = new InstallationTaskEntity();
        task.setTenantId(tenantId);
        task.setProjectId(projectId);
        task.setTeamId(req.teamId());
        task.setTitle(req.title());
        task.setZoneOrFloor(req.zoneOrFloor());
        task.setPlannedDate(req.plannedDate());
        task.setNotes(req.notes());
        task.setStatus("PENDING");
        task.setProgressPct(0);
        return taskRepository.saveAndFlush(task);
    }

    @Transactional
    public InstallationTaskEntity updateTask(UUID taskId, UpdateTaskRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        InstallationTaskEntity task = taskRepository.findByIdAndTenantId(taskId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Installation task not found"));
        if (req.teamId() != null) task.setTeamId(req.teamId());
        if (req.status() != null && !req.status().isBlank()) task.setStatus(req.status().trim().toUpperCase());
        if (req.progressPct() != null) task.setProgressPct(Math.max(0, Math.min(100, req.progressPct())));
        if (req.completedDate() != null) task.setCompletedDate(req.completedDate());
        if (req.notes() != null) task.setNotes(req.notes());
        if ("COMPLETED".equals(task.getStatus())) {
            task.setProgressPct(100);
            if (task.getCompletedDate() == null) task.setCompletedDate(LocalDate.now());
        }
        return taskRepository.saveAndFlush(task);
    }

    @Transactional(readOnly = true)
    public List<ProjectSnagEntity> listSnags(UUID projectId) {
        return snagRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(TenantContext.currentOrDefault(), projectId);
    }

    @Transactional
    public ProjectSnagEntity createSnag(UUID projectId, CreateSnagRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectSnagEntity snag = new ProjectSnagEntity();
        snag.setTenantId(tenantId);
        snag.setProjectId(projectId);
        snag.setSnagNo("SNG-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        snag.setTitle(req.title());
        snag.setLocation(req.location());
        snag.setSeverity(req.severity() != null && !req.severity().isBlank() ? req.severity().trim().toUpperCase() : "MEDIUM");
        snag.setStatus("OPEN");
        snag.setAssignedTeamId(req.assignedTeamId());
        snag.setAssignedTo(req.assignedTo());
        snag.setDueDate(req.dueDate());
        snag.setReportedBy(req.reportedBy());
        return snagRepository.saveAndFlush(snag);
    }

    @Transactional
    public ProjectSnagEntity updateSnag(UUID snagId, UpdateSnagRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectSnagEntity snag = snagRepository.findByIdAndTenantId(snagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Project snag not found"));
        if (req.status() != null && !req.status().isBlank()) {
            String next = req.status().trim().toUpperCase();
            if (!SNAG_STATUSES.contains(next)) {
                throw new IllegalArgumentException("Invalid snag status: " + next);
            }
            applySnagStatusTransition(snag, next, null);
        }
        if (req.assignedTeamId() != null) snag.setAssignedTeamId(req.assignedTeamId());
        if (req.assignedTo() != null) snag.setAssignedTo(req.assignedTo());
        if (req.dueDate() != null) snag.setDueDate(req.dueDate());
        if (req.resolutionNotes() != null) snag.setResolutionNotes(req.resolutionNotes());
        return snagRepository.saveAndFlush(snag);
    }

    private void applySnagStatusTransition(ProjectSnagEntity snag, String next, String actor) {
        String current = snag.getStatus();
        Instant now = Instant.now();
        switch (next) {
            case "IN_PROGRESS" -> {
                if (!"OPEN".equals(current) && !"REOPENED".equals(current)) {
                    throw new BusinessRuleException("Snag must be OPEN or REOPENED to start work");
                }
                snag.setStatus(next);
            }
            case "RESOLVED" -> {
                if (!"IN_PROGRESS".equals(current) && !"REOPENED".equals(current)) {
                    throw new BusinessRuleException("Snag must be IN_PROGRESS or REOPENED to resolve");
                }
                snag.setStatus(next);
                snag.setResolvedAt(now);
            }
            case "VERIFIED" -> {
                if (!"RESOLVED".equals(current)) {
                    throw new BusinessRuleException("Snag must be RESOLVED to verify");
                }
                snag.setStatus(next);
                snag.setVerifiedAt(now);
                snag.setVerifiedBy(actor);
            }
            case "CLOSED" -> {
                if (!"VERIFIED".equals(current)) {
                    throw new BusinessRuleException("Snag must be VERIFIED to close");
                }
                snag.setStatus(next);
                snag.setClosedAt(now);
            }
            case "REOPENED" -> {
                if ("CLOSED".equals(current) || "OPEN".equals(current)) {
                    throw new BusinessRuleException("Snag cannot be reopened from status " + current);
                }
                snag.setStatus(next);
                snag.setReopenedCount((snag.getReopenedCount() == null ? 0 : snag.getReopenedCount()) + 1);
                snag.setResolvedAt(null);
                snag.setVerifiedAt(null);
                snag.setVerifiedBy(null);
                snag.setClosedAt(null);
            }
            default -> snag.setStatus(next);
        }
    }

    @Transactional(readOnly = true)
    public SnagDetailView getSnag(UUID snagId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectSnagEntity snag = snagRepository.findByIdAndTenantId(snagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Project snag not found"));
        List<ProjectSnagPhotoEntity> photos = snagPhotoRepository.findByTenantIdAndSnagIdOrderByCreatedAtAsc(tenantId, snagId);
        return new SnagDetailView(snag, photos);
    }

    @Transactional
    public ProjectSnagEntity transitionSnag(UUID snagId, String action, String actor) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectSnagEntity snag = snagRepository.findByIdAndTenantId(snagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Project snag not found"));
        applySnagStatusTransition(snag, action.trim().toUpperCase(), actor);
        return snagRepository.saveAndFlush(snag);
    }

    @Transactional
    public ProjectSnagPhotoEntity addSnagPhoto(UUID snagId, AddSnagPhotoRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        snagRepository.findByIdAndTenantId(snagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Project snag not found"));
        if (req.photoUrl() == null || req.photoUrl().isBlank()) {
            throw new IllegalArgumentException("photoUrl is required");
        }
        ProjectSnagPhotoEntity photo = new ProjectSnagPhotoEntity();
        photo.setTenantId(tenantId);
        photo.setSnagId(snagId);
        photo.setPhotoUrl(req.photoUrl().trim());
        photo.setCaption(req.caption());
        String type = req.photoType() != null && !req.photoType().isBlank()
                ? req.photoType().trim().toUpperCase() : "GENERAL";
        if (!List.of("BEFORE", "AFTER", "DAMAGE", "GENERAL").contains(type)) {
            throw new IllegalArgumentException("Invalid photo type: " + type);
        }
        photo.setPhotoType(type);
        photo.setUploadedBy(req.uploadedBy());
        return snagPhotoRepository.saveAndFlush(photo);
    }

    @Transactional
    public ProjectSnagEntity snagCustomerSignoff(UUID snagId, SnagSignoffRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        ProjectSnagEntity snag = snagRepository.findByIdAndTenantId(snagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Project snag not found"));
        if (!"VERIFIED".equals(snag.getStatus()) && !"CLOSED".equals(snag.getStatus())) {
            throw new BusinessRuleException("Snag must be VERIFIED before customer sign-off");
        }
        snag.setCustomerSignoffBy(req.signoffBy());
        snag.setCustomerSignoffAt(Instant.now());
        if (req.notes() != null && !req.notes().isBlank()) {
            snag.setResolutionNotes((snag.getResolutionNotes() == null ? "" : snag.getResolutionNotes() + "\n")
                    + "Customer sign-off: " + req.notes());
        }
        return snagRepository.saveAndFlush(snag);
    }

    // ---- Site Team Members (extended roles) ----

    @Transactional(readOnly = true)
    public List<InstallationTeamMemberEntity> listTeamMembers(UUID teamId) {
        UUID tenantId = TenantContext.currentOrDefault();
        teamRepository.findByIdAndTenantId(teamId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Installation team not found"));
        return teamMemberRepository.findByTenantIdAndTeamIdOrderByFullNameAsc(tenantId, teamId);
    }

    @Transactional(readOnly = true)
    public List<InstallationTeamMemberEntity> listAllTeamMembers() {
        return teamMemberRepository.findByTenantIdOrderByFullNameAsc(TenantContext.currentOrDefault());
    }

    @Transactional
    public InstallationTeamMemberEntity createTeamMember(UUID teamId, CreateTeamMemberRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        teamRepository.findByIdAndTenantId(teamId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Installation team not found"));
        if (req.fullName() == null || req.fullName().isBlank()) {
            throw new IllegalArgumentException("fullName is required");
        }
        InstallationTeamMemberEntity member = new InstallationTeamMemberEntity();
        member.setTenantId(tenantId);
        member.setTeamId(teamId);
        member.setFullName(req.fullName().trim());
        member.setRole(normalizeTeamRole(req.role()));
        member.setPhone(req.phone());
        member.setEmail(req.email());
        return teamMemberRepository.saveAndFlush(member);
    }

    @Transactional
    public InstallationTeamMemberEntity updateTeamMember(UUID memberId, UpdateTeamMemberRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        InstallationTeamMemberEntity member = teamMemberRepository.findByIdAndTenantId(memberId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Team member not found"));
        if (req.fullName() != null && !req.fullName().isBlank()) member.setFullName(req.fullName().trim());
        if (req.role() != null && !req.role().isBlank()) member.setRole(normalizeTeamRole(req.role()));
        if (req.phone() != null) member.setPhone(req.phone());
        if (req.email() != null) member.setEmail(req.email());
        if (req.active() != null) member.setActive(req.active());
        return teamMemberRepository.saveAndFlush(member);
    }

    private String normalizeTeamRole(String role) {
        String normalized = role != null && !role.isBlank() ? role.trim().toUpperCase() : "INSTALLER";
        if (!TEAM_ROLES.contains(normalized)) {
            throw new IllegalArgumentException("Invalid team role: " + normalized + ". Allowed: " + TEAM_ROLES);
        }
        return normalized;
    }

    // ---- Project Handover Checklist ----

    @Transactional(readOnly = true)
    public List<HandoverChecklistEntity> listHandovers(UUID projectId) {
        return handoverRepository.findByTenantIdAndProjectIdOrderByCreatedAtDesc(TenantContext.currentOrDefault(), projectId);
    }

    @Transactional
    public HandoverChecklistEntity createHandover(UUID projectId, CreateHandoverRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        projectRepository.findById(projectId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        HandoverChecklistEntity checklist = new HandoverChecklistEntity();
        checklist.setTenantId(tenantId);
        checklist.setProjectId(projectId);
        checklist.setChecklistNo("HOV-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        checklist.setTitle(req.title() != null && !req.title().isBlank() ? req.title().trim() : "Project Handover Checklist");
        checklist.setStatus("DRAFT");
        checklist.setHandoverDate(req.handoverDate());
        checklist.setNotes(req.notes());
        HandoverChecklistEntity saved = handoverRepository.saveAndFlush(checklist);
        if (req.seedDefaultItems() == null || req.seedDefaultItems()) {
            seedDefaultHandoverItems(tenantId, saved.getId());
        }
        return saved;
    }

    private void seedDefaultHandoverItems(UUID tenantId, UUID checklistId) {
        List<String[]> defaults = List.of(
                new String[]{"DOCUMENTATION", "As-built drawings & glass schedules handed over"},
                new String[]{"DOCUMENTATION", "O&M manuals and warranty certificates provided"},
                new String[]{"KEYS_ACCESS", "All keys, access cards and remote controls handed over"},
                new String[]{"WARRANTIES", "Glass and hardware warranty documents signed"},
                new String[]{"TRAINING", "Customer walkthrough / operation training completed"},
                new String[]{"CLEANING", "Final site cleaning and glass polishing completed"},
                new String[]{"SNAG_CLEARANCE", "All snags verified and closed (zero open snags)"},
                new String[]{"FINAL_INSPECTION", "Final joint inspection and silicone seal check"},
                new String[]{"FINAL_INSPECTION", "Hardware operation check (doors, locks, handles)"},
                new String[]{"SIGNOFF", "Customer representative sign-off obtained"}
        );
        int order = 0;
        for (String[] item : defaults) {
            HandoverChecklistItemEntity entity = new HandoverChecklistItemEntity();
            entity.setTenantId(tenantId);
            entity.setChecklistId(checklistId);
            entity.setCategory(item[0]);
            entity.setItemName(item[1]);
            entity.setRequired(true);
            entity.setSortOrder(order++);
            handoverItemRepository.save(entity);
        }
    }

    @Transactional(readOnly = true)
    public HandoverDetailView getHandover(UUID checklistId) {
        UUID tenantId = TenantContext.currentOrDefault();
        HandoverChecklistEntity checklist = handoverRepository.findByIdAndTenantId(checklistId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover checklist not found"));
        List<HandoverChecklistItemEntity> items = handoverItemRepository
                .findByTenantIdAndChecklistIdOrderBySortOrderAscCreatedAtAsc(tenantId, checklistId);
        int completed = (int) items.stream().filter(i -> "COMPLETED".equals(i.getStatus()) || "WAIVED".equals(i.getStatus())).count();
        int requiredPending = (int) items.stream()
                .filter(i -> i.isRequired() && "PENDING".equals(i.getStatus())).count();
        return new HandoverDetailView(checklist, items, items.size(), completed, requiredPending);
    }

    @Transactional
    public HandoverChecklistEntity updateHandover(UUID checklistId, UpdateHandoverRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        HandoverChecklistEntity checklist = handoverRepository.findByIdAndTenantId(checklistId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover checklist not found"));
        if (req.title() != null && !req.title().isBlank()) checklist.setTitle(req.title().trim());
        if (req.handoverDate() != null) checklist.setHandoverDate(req.handoverDate());
        if (req.notes() != null) checklist.setNotes(req.notes());
        if (req.status() != null && !req.status().isBlank()) {
            String next = req.status().trim().toUpperCase();
            if (!List.of("DRAFT", "IN_PROGRESS", "READY_FOR_SIGNOFF", "SIGNED_OFF", "CLOSED").contains(next)) {
                throw new IllegalArgumentException("Invalid handover status: " + next);
            }
            checklist.setStatus(next);
        }
        return handoverRepository.saveAndFlush(checklist);
    }

    @Transactional
    public HandoverChecklistItemEntity addHandoverItem(UUID checklistId, CreateHandoverItemRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        handoverRepository.findByIdAndTenantId(checklistId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover checklist not found"));
        if (req.itemName() == null || req.itemName().isBlank()) {
            throw new IllegalArgumentException("itemName is required");
        }
        HandoverChecklistItemEntity item = new HandoverChecklistItemEntity();
        item.setTenantId(tenantId);
        item.setChecklistId(checklistId);
        item.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "GENERAL");
        item.setItemName(req.itemName().trim());
        item.setDescription(req.description());
        item.setRequired(req.required() == null || req.required());
        item.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 0);
        return handoverItemRepository.saveAndFlush(item);
    }

    @Transactional
    public HandoverChecklistItemEntity updateHandoverItem(UUID itemId, UpdateHandoverItemRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        HandoverChecklistItemEntity item = handoverItemRepository.findByIdAndTenantId(itemId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover checklist item not found"));
        if (req.status() != null && !req.status().isBlank()) {
            String next = req.status().trim().toUpperCase();
            if (!List.of("PENDING", "COMPLETED", "WAIVED").contains(next)) {
                throw new IllegalArgumentException("Invalid item status: " + next);
            }
            item.setStatus(next);
            if ("COMPLETED".equals(next) || "WAIVED".equals(next)) {
                item.setCompletedAt(Instant.now());
                item.setCompletedBy(req.completedBy());
            } else {
                item.setCompletedAt(null);
                item.setCompletedBy(null);
            }
        } else if (req.completedBy() != null) {
            item.setCompletedBy(req.completedBy());
        }
        if (req.category() != null && !req.category().isBlank()) item.setCategory(req.category().trim().toUpperCase());
        if (req.itemName() != null && !req.itemName().isBlank()) item.setItemName(req.itemName().trim());
        if (req.description() != null) item.setDescription(req.description());
        if (req.required() != null) item.setRequired(req.required());
        HandoverChecklistItemEntity saved = handoverItemRepository.saveAndFlush(item);
        refreshHandoverStatus(item.getChecklistId());
        return saved;
    }

    private void refreshHandoverStatus(UUID checklistId) {
        UUID tenantId = TenantContext.currentOrDefault();
        HandoverChecklistEntity checklist = handoverRepository.findByIdAndTenantId(checklistId, tenantId).orElse(null);
        if (checklist == null) return;
        List<HandoverChecklistItemEntity> items = handoverItemRepository
                .findByTenantIdAndChecklistIdOrderBySortOrderAscCreatedAtAsc(tenantId, checklistId);
        boolean anyProgress = items.stream().anyMatch(i -> !"PENDING".equals(i.getStatus()));
        boolean allRequiredDone = items.stream()
                .filter(HandoverChecklistItemEntity::isRequired)
                .allMatch(i -> "COMPLETED".equals(i.getStatus()) || "WAIVED".equals(i.getStatus()));
        if ("SIGNED_OFF".equals(checklist.getStatus()) || "CLOSED".equals(checklist.getStatus())) {
            return;
        }
        if (allRequiredDone && !items.isEmpty()) {
            checklist.setStatus("READY_FOR_SIGNOFF");
        } else if (anyProgress && "DRAFT".equals(checklist.getStatus())) {
            checklist.setStatus("IN_PROGRESS");
        }
        handoverRepository.save(checklist);
    }

    @Transactional
    public HandoverChecklistEntity handoverSignoff(UUID checklistId, HandoverSignoffRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        HandoverChecklistEntity checklist = handoverRepository.findByIdAndTenantId(checklistId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover checklist not found"));
        if (req.signoffName() == null || req.signoffName().isBlank()) {
            throw new IllegalArgumentException("signoffName is required");
        }
        String type = req.signoffType() != null ? req.signoffType().trim().toUpperCase() : "CUSTOMER";
        Instant now = Instant.now();
        if ("CUSTOMER".equals(type)) {
            checklist.setCustomerSignoffName(req.signoffName().trim());
            checklist.setCustomerSignoffAt(now);
        } else if ("PM".equals(type) || "PROJECT_MANAGER".equals(type)) {
            checklist.setPmSignoffName(req.signoffName().trim());
            checklist.setPmSignoffAt(now);
        } else {
            throw new IllegalArgumentException("signoffType must be CUSTOMER or PM");
        }
        if (checklist.getCustomerSignoffAt() != null && checklist.getPmSignoffAt() != null
                && !"CLOSED".equals(checklist.getStatus())) {
            checklist.setStatus("SIGNED_OFF");
        }
        return handoverRepository.saveAndFlush(checklist);
    }

    // ---- Site Material Consumption Correlation ----

    @Transactional(readOnly = true)
    public List<SiteMaterialConsumptionEntity> listMaterialConsumptions(UUID projectId) {
        return consumptionRepository.findByTenantIdAndProjectIdOrderByConsumptionDateDescCreatedAtDesc(
                TenantContext.currentOrDefault(), projectId);
    }

    @Transactional(readOnly = true)
    public List<MaterialConsumptionSummary> materialConsumptionSummary(UUID projectId) {
        List<SiteMaterialConsumptionEntity> entries = listMaterialConsumptions(projectId);
        Map<String, List<SiteMaterialConsumptionEntity>> grouped = entries.stream()
                .collect(Collectors.groupingBy(SiteMaterialConsumptionEntity::getMaterialName));
        List<MaterialConsumptionSummary> summaries = new ArrayList<>();
        for (Map.Entry<String, List<SiteMaterialConsumptionEntity>> e : grouped.entrySet()) {
            List<SiteMaterialConsumptionEntity> list = e.getValue();
            BigDecimal total = list.stream()
                    .map(SiteMaterialConsumptionEntity::getQuantity)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            summaries.add(new MaterialConsumptionSummary(
                    e.getKey(), list.get(0).getUnit(), total, list.size()));
        }
        return summaries;
    }

    @Transactional
    public SiteMaterialConsumptionEntity createMaterialConsumption(UUID projectId, CreateMaterialConsumptionRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        projectRepository.findById(projectId)
                .filter(p -> p.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found"));
        if (req.materialName() == null || req.materialName().isBlank()) {
            throw new IllegalArgumentException("materialName is required");
        }
        if (req.quantity() == null || req.quantity().signum() <= 0) {
            throw new IllegalArgumentException("quantity must be greater than zero");
        }
        if (req.taskId() != null) {
            taskRepository.findByIdAndTenantId(req.taskId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Installation task not found"));
        }
        SiteMaterialConsumptionEntity entry = new SiteMaterialConsumptionEntity();
        entry.setTenantId(tenantId);
        entry.setProjectId(projectId);
        entry.setTaskId(req.taskId());
        entry.setRawMaterialId(req.rawMaterialId());
        entry.setMaterialName(req.materialName().trim());
        entry.setQuantity(req.quantity());
        entry.setUnit(req.unit() != null && !req.unit().isBlank() ? req.unit().trim().toUpperCase() : "PCS");
        entry.setConsumptionDate(req.consumptionDate());
        entry.setNotes(req.notes());
        entry.setRecordedBy(req.recordedBy());
        return consumptionRepository.saveAndFlush(entry);
    }

    @Transactional
    public void deleteMaterialConsumption(UUID consumptionId) {
        UUID tenantId = TenantContext.currentOrDefault();
        SiteMaterialConsumptionEntity entry = consumptionRepository.findByIdAndTenantId(consumptionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Material consumption record not found"));
        consumptionRepository.delete(entry);
    }
}
