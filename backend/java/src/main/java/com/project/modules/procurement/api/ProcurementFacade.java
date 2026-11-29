package com.project.modules.procurement.api;

import java.util.Map;

/**
 * Approved public interface for the Procurement module.
 * Other modules must interact through this facade or domain events rather than repositories.
 */
public interface ProcurementFacade {

    Map<String, Object> getProcurementSummary();
}
