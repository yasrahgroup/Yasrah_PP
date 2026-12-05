package com.project.modules.projects.web.controller;

import com.project.modules.projects.application.service.ProjectManagementService;
import com.project.modules.projects.application.service.ProjectManagementService.*;
import com.project.modules.projects.domain.model.HandoverChecklistEntity;
import com.project.modules.projects.domain.model.HandoverChecklistItemEntity;
import com.project.modules.projects.domain.model.InstallationTaskEntity;
import com.project.modules.projects.domain.model.InstallationTeamEntity;
import com.project.modules.projects.domain.model.InstallationTeamMemberEntity;
import com.project.modules.projects.domain.model.ProjectSnagEntity;
import com.project.modules.projects.domain.model.ProjectSnagPhotoEntity;
import com.project.modules.projects.domain.model.SiteMaterialConsumptionEntity;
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
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public ProjectDetailsView getDetails(@PathVariable UUID projectId) {
        return projectManagementService.getProjectDetails(projectId);
    }

    @PatchMapping("/{projectId}/details")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public ProjectDetailsView updateDetails(
            @PathVariable UUID projectId,
            @RequestBody UpdateProjectDetailsRequest request
    ) {
        return projectManagementService.updateProjectDetails(projectId, request);
    }

    @GetMapping("/teams")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<InstallationTeamEntity> listTeams() {
        return projectManagementService.listTeams();
    }

    @PostMapping("/teams")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public InstallationTeamEntity createTeam(@RequestBody CreateTeamRequest request) {
        return projectManagementService.createTeam(request);
    }

    @GetMapping("/{projectId}/tasks")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<InstallationTaskEntity> listTasks(@PathVariable UUID projectId) {
        return projectManagementService.listTasks(projectId);
    }

    @PostMapping("/{projectId}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public InstallationTaskEntity createTask(
            @PathVariable UUID projectId,
            @RequestBody CreateTaskRequest request
    ) {
        return projectManagementService.createTask(projectId, request);
    }

    @PatchMapping("/tasks/{taskId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public InstallationTaskEntity updateTask(
            @PathVariable UUID taskId,
            @RequestBody UpdateTaskRequest request
    ) {
        return projectManagementService.updateTask(taskId, request);
    }

    @GetMapping("/{projectId}/snags")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<ProjectSnagEntity> listSnags(@PathVariable UUID projectId) {
        return projectManagementService.listSnags(projectId);
    }

    @PostMapping("/{projectId}/snags")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public ProjectSnagEntity createSnag(
            @PathVariable UUID projectId,
            @RequestBody CreateSnagRequest request
    ) {
        return projectManagementService.createSnag(projectId, request);
    }

    @PatchMapping("/snags/{snagId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public ProjectSnagEntity updateSnag(
            @PathVariable UUID snagId,
            @RequestBody UpdateSnagRequest request
    ) {
        return projectManagementService.updateSnag(snagId, request);
    }

    // ---- Site Team Members (extended roles) ----

    @GetMapping("/teams/{teamId}/members")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<InstallationTeamMemberEntity> listTeamMembers(@PathVariable UUID teamId) {
        return projectManagementService.listTeamMembers(teamId);
    }

    @GetMapping("/team-members")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<InstallationTeamMemberEntity> listAllTeamMembers() {
        return projectManagementService.listAllTeamMembers();
    }

    @PostMapping("/teams/{teamId}/members")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public InstallationTeamMemberEntity createTeamMember(
            @PathVariable UUID teamId,
            @RequestBody CreateTeamMemberRequest request
    ) {
        return projectManagementService.createTeamMember(teamId, request);
    }

    @PatchMapping("/team-members/{memberId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public InstallationTeamMemberEntity updateTeamMember(
            @PathVariable UUID memberId,
            @RequestBody UpdateTeamMemberRequest request
    ) {
        return projectManagementService.updateTeamMember(memberId, request);
    }

    // ---- Snag workflow, photo evidence & sign-off ----

    @GetMapping("/snags/{snagId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public SnagDetailView getSnag(@PathVariable UUID snagId) {
        return projectManagementService.getSnag(snagId);
    }

    @PostMapping("/snags/{snagId}/transition")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public ProjectSnagEntity transitionSnag(
            @PathVariable UUID snagId,
            @RequestParam String action,
            @RequestParam(required = false) String actor
    ) {
        return projectManagementService.transitionSnag(snagId, action, actor);
    }

    @PostMapping("/snags/{snagId}/photos")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public ProjectSnagPhotoEntity addSnagPhoto(
            @PathVariable UUID snagId,
            @RequestBody AddSnagPhotoRequest request
    ) {
        return projectManagementService.addSnagPhoto(snagId, request);
    }

    @PostMapping("/snags/{snagId}/signoff")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE') or @authz.hasPermission(authentication, 'QUALITY.INSPECT')")
    public ProjectSnagEntity snagCustomerSignoff(
            @PathVariable UUID snagId,
            @RequestBody SnagSignoffRequest request
    ) {
        return projectManagementService.snagCustomerSignoff(snagId, request);
    }

    // ---- Project Handover Checklist ----

    @GetMapping("/{projectId}/handovers")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<HandoverChecklistEntity> listHandovers(@PathVariable UUID projectId) {
        return projectManagementService.listHandovers(projectId);
    }

    @PostMapping("/{projectId}/handovers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public HandoverChecklistEntity createHandover(
            @PathVariable UUID projectId,
            @RequestBody CreateHandoverRequest request
    ) {
        return projectManagementService.createHandover(projectId, request);
    }

    @GetMapping("/handovers/{checklistId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public HandoverDetailView getHandover(@PathVariable UUID checklistId) {
        return projectManagementService.getHandover(checklistId);
    }

    @PatchMapping("/handovers/{checklistId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public HandoverChecklistEntity updateHandover(
            @PathVariable UUID checklistId,
            @RequestBody UpdateHandoverRequest request
    ) {
        return projectManagementService.updateHandover(checklistId, request);
    }

    @PostMapping("/handovers/{checklistId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public HandoverChecklistItemEntity addHandoverItem(
            @PathVariable UUID checklistId,
            @RequestBody CreateHandoverItemRequest request
    ) {
        return projectManagementService.addHandoverItem(checklistId, request);
    }

    @PatchMapping("/handover-items/{itemId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public HandoverChecklistItemEntity updateHandoverItem(
            @PathVariable UUID itemId,
            @RequestBody UpdateHandoverItemRequest request
    ) {
        return projectManagementService.updateHandoverItem(itemId, request);
    }

    @PostMapping("/handovers/{checklistId}/signoff")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public HandoverChecklistEntity handoverSignoff(
            @PathVariable UUID checklistId,
            @RequestBody HandoverSignoffRequest request
    ) {
        return projectManagementService.handoverSignoff(checklistId, request);
    }

    // ---- Site Material Consumption Correlation ----

    @GetMapping("/{projectId}/material-consumption")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<SiteMaterialConsumptionEntity> listMaterialConsumptions(@PathVariable UUID projectId) {
        return projectManagementService.listMaterialConsumptions(projectId);
    }

    @GetMapping("/{projectId}/material-consumption/summary")
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.VIEW')")
    public List<MaterialConsumptionSummary> materialConsumptionSummary(@PathVariable UUID projectId) {
        return projectManagementService.materialConsumptionSummary(projectId);
    }

    @PostMapping("/{projectId}/material-consumption")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.WRITE')")
    public SiteMaterialConsumptionEntity createMaterialConsumption(
            @PathVariable UUID projectId,
            @RequestBody CreateMaterialConsumptionRequest request
    ) {
        return projectManagementService.createMaterialConsumption(projectId, request);
    }

    @DeleteMapping("/material-consumption/{consumptionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'PROJECTS.MANAGE')")
    public void deleteMaterialConsumption(@PathVariable UUID consumptionId) {
        projectManagementService.deleteMaterialConsumption(consumptionId);
    }
}
