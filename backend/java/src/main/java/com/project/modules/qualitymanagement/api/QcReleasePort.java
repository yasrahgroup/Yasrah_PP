package com.project.modules.qualitymanagement.api;

import java.util.UUID;

/**
 * Port enforced before finished goods can be dispatched.
 */
public interface QcReleasePort {
    void assertJobCardQualityApproved(UUID jobCardId, UUID tenantId);
}
