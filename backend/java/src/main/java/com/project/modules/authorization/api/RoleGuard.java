package com.project.modules.authorization.api;

import com.project.modules.identity.domain.model.UserRole;
import org.springframework.security.access.AccessDeniedException;

/**
 * Shared role enforcement helper for service-layer actions outside controller annotations.
 */
public final class RoleGuard {

    private RoleGuard() {
    }

    public static void requireAnyRole(UserRole actual, UserRole... allowed) {
        for (UserRole role : allowed) {
            if (role == actual) {
                return;
            }
        }
        throw new AccessDeniedException("Role " + actual + " is not authorized for this operation");
    }
}
