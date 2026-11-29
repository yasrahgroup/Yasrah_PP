package com.project.modules.authorization.api;

import java.util.List;
import java.util.UUID;

/**
 * Port allowing the authorization module to resolve custom company role permissions
 * without coupling directly to companymanagement internals.
 */
public interface CompanyRoleLookupPort {
    List<String> findRolePermissions(UUID companyRoleId, UUID tenantId);
}
