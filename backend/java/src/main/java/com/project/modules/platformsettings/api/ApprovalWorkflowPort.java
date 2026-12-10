package com.project.modules.platformsettings.api;

import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;

import java.util.List;
import java.util.Set;
import java.util.UUID;

public interface ApprovalWorkflowPort {
    ApprovalWorkflowDto createWorkflow(CreateApprovalWorkflowRequest request);
    List<ApprovalWorkflowDto> listWorkflows();
    ApprovalRequestDto submitRequest(SubmitApprovalRequest request, UUID actorUserId, String actorUsername);
    ApprovalRequestDto decide(UUID requestId, DecideApprovalRequest request, UUID actorUserId, String actorUsername, String actorRole, Set<String> actorPermissions);
    ApprovalRequestDto getRequest(UUID requestId);
    List<ApprovalRequestDto> listRequests(String entityType, UUID entityId, String status);
}
