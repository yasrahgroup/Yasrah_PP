package com.project.modules.reporting.api;

import com.project.modules.reporting.domain.model.SyncChangeEntity;
import com.project.modules.reporting.infrastructure.repository.SyncChangeRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
public class SyncChangePublisher {

    private final SyncChangeRepository syncChangeRepository;

    public SyncChangePublisher(SyncChangeRepository syncChangeRepository) {
        this.syncChangeRepository = syncChangeRepository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public SyncChangeEntity publishUpsert(String entityType, String entityId, Integer version) {
        return publish(entityType, entityId, version != null ? version : 1, "UPSERT");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public SyncChangeEntity publishDelete(String entityType, String entityId, Integer version) {
        return publish(entityType, entityId, version != null ? version : 1, "DELETE");
    }

    private SyncChangeEntity publish(String entityType, String entityId, Integer version, String operation) {
        SyncChangeEntity change = new SyncChangeEntity();
        change.setEntityType(entityType);
        change.setEntityId(entityId);
        change.setVersion(version);
        change.setOperation(operation);
        return syncChangeRepository.save(change);
    }
}
