package com.project.modules.authorization.domain.model;

/**
 * Record-level authorization scopes for fine-grained access control.
 */
public enum RecordScope {
    /** Access granted to all records within the user's tenant */
    COMPANY,

    /** Access restricted to user's branch */
    BRANCH,

    /** Access restricted to user's department */
    DEPARTMENT,

    /** Access restricted to records assigned to a specific user */
    ASSIGNED,

    /** Access restricted to records owned by a specific user */
    OWN,

    /** No specific record-level access - use permission only */
    NONE
}
