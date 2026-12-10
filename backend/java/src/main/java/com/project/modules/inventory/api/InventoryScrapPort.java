package com.project.modules.inventory.api;

import java.math.BigDecimal;
import java.util.UUID;

public interface InventoryScrapPort {

    record ScrapPostingCommand(
            UUID materialId,
            UUID remnantId,
            BigDecimal quantity,
            String location,
            String batchNo,
            String referenceType,
            UUID referenceId,
            String referenceNo,
            UUID actorId,
            String notes
    ) {}

    void recordScrap(ScrapPostingCommand command);
}
