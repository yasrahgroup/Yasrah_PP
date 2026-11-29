package com.project.modules.platformsettings.domain.exception;

import java.util.Map;

public class ConflictException extends RuntimeException {
    private final Map<String, Object> conflictDetails;

    public ConflictException(String message) {
        super(message);
        this.conflictDetails = null;
    }

    public ConflictException(String message, Map<String, Object> conflictDetails) {
        super(message);
        this.conflictDetails = conflictDetails;
    }

    public Map<String, Object> getConflictDetails() {
        return conflictDetails;
    }
}
