package com.project.modules.procurement.domain.exception;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;

public class InvalidPurchaseOrderStateException extends BusinessRuleException {

    public InvalidPurchaseOrderStateException(String message) {
        super("PROCUREMENT_INVALID_STATE", message);
    }
}
