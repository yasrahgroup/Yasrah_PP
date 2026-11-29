package com.project.modules.authorization.domain.model;

import java.util.UUID;

/**
 * Request model for record-level authorization checks.
 */
public record RecordAccessRequest(
        String permissionCode,
        com.project.modules.authorization.domain.model.RecordScope scope,
        UUID recordId,
        UUID recordTenantId,
        UUID recordBranchId,
        UUID recordDepartmentId,
        UUID recordOwnerId,
        UUID recordAssignedToId
) {}