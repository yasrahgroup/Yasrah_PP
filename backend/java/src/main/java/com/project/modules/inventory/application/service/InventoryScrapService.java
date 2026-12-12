package com.project.modules.inventory.application.service;

import com.project.modules.inventory.api.InventoryScrapPort;
import com.project.modules.inventory.application.dto.GlassRemnantDtos.ScrapRemnantRequest;
import com.project.modules.inventory.application.dto.RawMaterialDtos.RawMaterialMovementCreate;
import com.project.modules.inventory.domain.model.MovementType;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
public class InventoryScrapService implements InventoryScrapPort {

    private final RawMaterialService rawMaterialService;
    private final GlassRemnantService glassRemnantService;

    public InventoryScrapService(
            RawMaterialService rawMaterialService,
            GlassRemnantService glassRemnantService
    ) {
        this.rawMaterialService = rawMaterialService;
        this.glassRemnantService = glassRemnantService;
    }

    @Override
    @Transactional
    public void recordScrap(ScrapPostingCommand command) {
        if (command == null) {
            throw new BusinessRuleException("Scrap command is required");
        }
        if (command.remnantId() != null) {
            String reason = command.notes() != null && !command.notes().isBlank()
                    ? command.notes()
                    : "Quality scrap auto-posting";
            glassRemnantService.scrap(
                    command.remnantId(),
                    new ScrapRemnantRequest(reason)
            );
        }
        if (command.materialId() != null && command.quantity() != null
                && command.quantity().compareTo(BigDecimal.ZERO) > 0) {
            rawMaterialService.createMovement(
                    new RawMaterialMovementCreate(
                            command.materialId(),
                            null,
                            MovementType.SCRAP.name(),
                            command.quantity(),
                            null,
                            command.referenceType() != null ? command.referenceType() : "NCR_SCRAP",
                            command.referenceId(),
                            command.referenceNo(),
                            command.location() != null && !command.location().isBlank() ? command.location() : "MAIN",
                            null,
                            command.batchNo(),
                            command.notes() != null ? command.notes() : "Quality scrap auto-posting"
                    ),
                    command.actorId()
            );
        }
    }
}
