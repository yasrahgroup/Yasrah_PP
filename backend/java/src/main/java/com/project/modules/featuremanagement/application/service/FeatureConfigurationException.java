package com.project.modules.featuremanagement.application.service;

import java.util.List;

public class FeatureConfigurationException extends RuntimeException {

    private final String featureKey;
    private final List<String> missingDependencies;

    public FeatureConfigurationException(String message, String featureKey, List<String> missingDependencies) {
        super(message);
        this.featureKey = featureKey;
        this.missingDependencies = missingDependencies == null ? List.of() : List.copyOf(missingDependencies);
    }

    public String getFeatureKey() {
        return featureKey;
    }

    public List<String> getMissingDependencies() {
        return missingDependencies;
    }
}
