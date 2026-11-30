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

    // ---- Site Team Members (extended roles) ----

    @GetMapping("/teams/{teamId}/members")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<InstallationTeamMemberEntity> listTeamMembers(@PathVariable UUID teamId) {
        return projectManagementService.listTeamMembers(teamId);
    }

    @GetMapping("/team-members")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<InstallationTeamMemberEntity> listAllTeamMembers() {
        return projectManagementService.listAllTeamMembers();
    }

    @PostMapping("/teams/{teamId}/members")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public InstallationTeamMemberEntity createTeamMember(
            @PathVariable UUID teamId,
            @RequestBody CreateTeamMemberRequest request
    ) {
        return projectManagementService.createTeamMember(teamId, request);
    }

    @PatchMapping("/team-members/{memberId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public InstallationTeamMemberEntity updateTeamMember(
            @PathVariable UUID memberId,
            @RequestBody UpdateTeamMemberRequest request
    ) {
        return projectManagementService.updateTeamMember(memberId, request);
    }

    // ---- Snag workflow, photo evidence & sign-off ----

    @GetMapping("/snags/{snagId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR','QC')")
    public SnagDetailView getSnag(@PathVariable UUID snagId) {
        return projectManagementService.getSnag(snagId);
    }

    @PostMapping("/snags/{snagId}/transition")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR','QC')")
    public ProjectSnagEntity transitionSnag(
            @PathVariable UUID snagId,
            @RequestParam String action,
            @RequestParam(required = false) String actor
    ) {
        return projectManagementService.transitionSnag(snagId, action, actor);
    }

    @PostMapping("/snags/{snagId}/photos")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR','QC')")
    public ProjectSnagPhotoEntity addSnagPhoto(
            @PathVariable UUID snagId,
            @RequestBody AddSnagPhotoRequest request
    ) {
        return projectManagementService.addSnagPhoto(snagId, request);
    }

    @PostMapping("/snags/{snagId}/signoff")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','QC')")
    public ProjectSnagEntity snagCustomerSignoff(
            @PathVariable UUID snagId,
            @RequestBody SnagSignoffRequest request
    ) {
        return projectManagementService.snagCustomerSignoff(snagId, request);
    }

    // ---- Project Handover Checklist ----

    @GetMapping("/{projectId}/handovers")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<HandoverChecklistEntity> listHandovers(@PathVariable UUID projectId) {
        return projectManagementService.listHandovers(projectId);
    }

    @PostMapping("/{projectId}/handovers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public HandoverChecklistEntity createHandover(
            @PathVariable UUID projectId,
            @RequestBody CreateHandoverRequest request
    ) {
        return projectManagementService.createHandover(projectId, request);
    }

    @GetMapping("/handovers/{checklistId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public HandoverDetailView getHandover(@PathVariable UUID checklistId) {
        return projectManagementService.getHandover(checklistId);
    }

    @PatchMapping("/handovers/{checklistId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public HandoverChecklistEntity updateHandover(
            @PathVariable UUID checklistId,
            @RequestBody UpdateHandoverRequest request
    ) {
        return projectManagementService.updateHandover(checklistId, request);
    }

    @PostMapping("/handovers/{checklistId}/items")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR')")
    public HandoverChecklistItemEntity addHandoverItem(
            @PathVariable UUID checklistId,
            @RequestBody CreateHandoverItemRequest request
    ) {
        return projectManagementService.addHandoverItem(checklistId, request);
    }

    @PatchMapping("/handover-items/{itemId}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR')")
    public HandoverChecklistItemEntity updateHandoverItem(
            @PathVariable UUID itemId,
            @RequestBody UpdateHandoverItemRequest request
    ) {
        return projectManagementService.updateHandoverItem(itemId, request);
    }

    @PostMapping("/handovers/{checklistId}/signoff")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public HandoverChecklistEntity handoverSignoff(
            @PathVariable UUID checklistId,
            @RequestBody HandoverSignoffRequest request
    ) {
        return projectManagementService.handoverSignoff(checklistId, request);
    }

    // ---- Site Material Consumption Correlation ----

    @GetMapping("/{projectId}/material-consumption")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<SiteMaterialConsumptionEntity> listMaterialConsumptions(@PathVariable UUID projectId) {
        return projectManagementService.listMaterialConsumptions(projectId);
    }

    @GetMapping("/{projectId}/material-consumption/summary")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','AUDITOR','OPERATOR')")
    public List<MaterialConsumptionSummary> materialConsumptionSummary(@PathVariable UUID projectId) {
        return projectManagementService.materialConsumptionSummary(projectId);
    }

    @PostMapping("/{projectId}/material-consumption")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','OPERATOR')")
    public SiteMaterialConsumptionEntity createMaterialConsumption(
            @PathVariable UUID projectId,
            @RequestBody CreateMaterialConsumptionRequest request
    ) {
        return projectManagementService.createMaterialConsumption(projectId, request);
    }

    @DeleteMapping("/material-consumption/{consumptionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public void deleteMaterialConsumption(@PathVariable UUID consumptionId) {
        projectManagementService.deleteMaterialConsumption(consumptionId);
    }
}
