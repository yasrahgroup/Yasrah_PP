package com.project.modules.projects.web.controller;

import com.project.modules.projects.application.service.ProjectManagementService;
import com.project.modules.projects.application.service.ProjectManagementService.*;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects")
public class InstallationController {

    private final ProjectManagementService projectManagementService;

    public InstallationController(ProjectManagementService projectManagementService) {
        this.projectManagementService = projectManagementService;
    }

    @GetMapping("/{projectId}/details")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public ProjectDetailsView getDetails(@PathVariable UUID projectId) {
        return projectManagementService.getProjectDetails(projectId);
    }

    @PatchMapping("/{projectId}/details")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ProjectDetailsView updateDetails(
            @PathVariable UUID projectId,
            @RequestBody UpdateProjectDetailsRequest request
    ) {
        return projectManagementService.updateProjectDetails(projectId, request);
    }

    @GetMapping("/teams")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<InstallationTeamEntity> listTeams() {
        return projectManagementService.listTeams();
    }

    @PostMapping("/teams")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public InstallationTeamEntity createTeam(@RequestBody CreateTeamRequest request) {
        return projectManagementService.createTeam(request);
    }

    @GetMapping("/{projectId}/tasks")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<InstallationTaskEntity> listTasks(@PathVariable UUID projectId) {
        return projectManagementService.listTasks(projectId);
    }

    @PostMapping("/{projectId}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public InstallationTaskEntity createTask(
            @PathVariable UUID projectId,
            @RequestBody CreateTaskRequest request
    ) {
        return projectManagementService.createTask(projectId, request);
    }

    @PatchMapping("/tasks/{taskId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR')")
    public InstallationTaskEntity updateTask(
            @PathVariable UUID taskId,
            @RequestBody UpdateTaskRequest request
    ) {
        return projectManagementService.updateTask(taskId, request);
    }

    @GetMapping("/{projectId}/snags")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR','QC')")
    public List<ProjectSnagEntity> listSnags(@PathVariable UUID projectId) {
        return projectManagementService.listSnags(projectId);
    }

    @PostMapping("/{projectId}/snags")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR','QC')")
    public ProjectSnagEntity createSnag(
            @PathVariable UUID projectId,
            @RequestBody CreateSnagRequest request
    ) {
        return projectManagementService.createSnag(projectId, request);
    }

    @PatchMapping("/snags/{snagId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR','QC')")
    public ProjectSnagEntity updateSnag(
            @PathVariable UUID snagId,
            @RequestBody UpdateSnagRequest request
    ) {
        return projectManagementService.updateSnag(snagId, request);
    }
}
