package com.project.modules.glassengineering.api;

import java.util.UUID;

public interface ApprovedDesignRevisionPort {
    boolean isApprovedCurrentRevision(UUID revisionId);
}
