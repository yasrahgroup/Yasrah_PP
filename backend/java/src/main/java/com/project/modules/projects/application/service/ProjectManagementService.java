package com.project.modules.projects.application.service;

import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import com.project.modules.projects.infrastructure.repository.InstallationTaskRepository;
import com.project.modules.projects.infrastructure.repository.InstallationTeamRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.projects.infrastructure.repository.ProjectSnagRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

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
            String reportedBy
    ) {}

    public record UpdateSnagRequest(
            String status,
            UUID assignedTeamId,
            String resolutionNotes
    ) {}

    private final ProjectRepository projectRepository;
    private final InstallationTeamRepository teamRepository;
    private final InstallationTaskRepository taskRepository;
    private final ProjectSnagRepository snagRepository;

    public ProjectManagementService(
            ProjectRepository projectRepository,
            InstallationTeamRepository teamRepository,
            InstallationTaskRepository taskRepository,
            ProjectSnagRepository snagRepository
    ) {
        this.projectRepository = projectRepository;
        this.teamRepository = teamRepository;
        this.taskRepository = taskRepository;
        this.snagRepository = snagRepository;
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
            snag.setStatus(next);
            if (("RESOLVED".equals(next) || "VERIFIED".equals(next)) && snag.getResolvedAt() == null) {
                snag.setResolvedAt(Instant.now());
            }
        }
        if (req.assignedTeamId() != null) snag.setAssignedTeamId(req.assignedTeamId());
        if (req.resolutionNotes() != null) snag.setResolutionNotes(req.resolutionNotes());
        return snagRepository.saveAndFlush(snag);
    }
}
