package com.project.modules.production.internal;

import com.project.modules.production.domain.model.ScanAction;
import com.project.modules.production.domain.model.ScanEventEntity;
import com.project.modules.production.infrastructure.repository.ScanEventRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
public class ScanAuditHelper {

    private final ScanEventRepository scanEventRepository;

    public ScanAuditHelper(ScanEventRepository scanEventRepository) {
        this.scanEventRepository = scanEventRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ScanEventEntity recordRejected(
            UUID jobCardId,
            UUID routingStepId,
            UUID workCenterId,
            UUID operatorId,
            ScanAction action,
            String reason,
            Map<String, Object> metadata
    ) {
        ScanEventEntity event = new ScanEventEntity();
        event.setJobCardId(jobCardId);
        event.setRoutingStepId(routingStepId);
        event.setWorkCenterId(workCenterId);
        event.setOperatorId(operatorId);
        event.setAction(action);
        event.setScannedAt(Instant.now());
        event.setAccepted(false);
        event.setReason(reason);
        event.setMetadata(metadata != null ? metadata : Map.of());
        event.setScanMetadata(List.of());
        return scanEventRepository.save(event);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public ScanEventEntity recordAccepted(
            UUID jobCardId,
            UUID routingStepId,
            UUID workCenterId,
            UUID operatorId,
            ScanAction action,
            Map<String, Object> metadata
    ) {
        ScanEventEntity event = new ScanEventEntity();
        event.setJobCardId(jobCardId);
        event.setRoutingStepId(routingStepId);
        event.setWorkCenterId(workCenterId);
        event.setOperatorId(operatorId);
        event.setAction(action);
        event.setScannedAt(Instant.now());
        event.setAccepted(true);
        event.setReason(null);
        event.setMetadata(metadata != null ? metadata : Map.of());
        event.setScanMetadata(List.of());
        return scanEventRepository.save(event);
    }
}
