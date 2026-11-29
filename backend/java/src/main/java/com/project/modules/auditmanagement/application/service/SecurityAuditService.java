package com.project.modules.auditmanagement.application.service;

import com.project.modules.auditmanagement.domain.model.SecurityAuditLogEntity;
import com.project.modules.auditmanagement.infrastructure.repository.SecurityAuditLogRepository;
import org.slf4j.MDC;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.UUID;

@Service
public class SecurityAuditService {

    public record AuditEventRequest(
            UUID userId,
            String username,
            String actorRole,
            UUID companyId,
            String moduleName,
            String featureKey,
            String previousValue,
            String newValue,
            String correlationId,
            String reason,
            String actionSource,
            String outcome,
            String eventType,
            String ipAddress,
            Map<String, Object> details
    ) {}

    private final SecurityAuditLogRepository auditLogRepository;

    public SecurityAuditService(SecurityAuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordEvent(
            UUID userId,
            String username,
            String eventType,
            String ipAddress,
            Map<String, Object> details
    ) {
        String outcome = eventType != null && eventType.endsWith("_FAILED") ? "FAILURE" : "SUCCESS";
        recordAudit(new AuditEventRequest(
                userId, username, null, null, null, null,
                null, null, null, null, "API", outcome, eventType, ipAddress, details
        ));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public SecurityAuditLogEntity recordAudit(AuditEventRequest req) {
        SecurityAuditLogEntity log = new SecurityAuditLogEntity();
        log.setUserId(req.userId());
        log.setUsername(limitLength(req.username(), 80));
        log.setActorRole(limitLength(resolveRole(req.actorRole()), 40));
        log.setCompanyId(req.companyId());
        log.setModuleName(limitLength(req.moduleName(), 60));
        log.setFeatureKey(limitLength(req.featureKey(), 120));
        log.setPreviousValue(req.previousValue());
        log.setNewValue(req.newValue());
        log.setCorrelationId(limitLength(resolveCorrelationId(req.correlationId()), 80));
        log.setReason(limitLength(req.reason(), 500));
        log.setActionSource(limitLength(req.actionSource() != null ? req.actionSource() : "API", 40));
        log.setOutcome(limitLength(req.outcome() != null ? req.outcome() : "SUCCESS", 20));
        log.setEventType(limitLength(req.eventType(), 60));
        log.setIpAddress(limitLength(req.ipAddress(), 64));
        log.setDetails(req.details());
        return auditLogRepository.save(log);
    }

    private String resolveRole(String explicitRole) {
        if (explicitRole != null && !explicitRole.isBlank()) {
            return explicitRole;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null) {
            return auth.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .filter(a -> a.startsWith("ROLE_"))
                    .map(a -> a.substring(5))
                    .findFirst()
                    .orElse(null);
        }
        return null;
    }

    private String resolveCorrelationId(String explicitCorrelationId) {
        if (explicitCorrelationId != null && !explicitCorrelationId.isBlank()) {
            return explicitCorrelationId;
        }
        String mdc = MDC.get("correlationId");
        return mdc != null && !mdc.isBlank() ? mdc : UUID.randomUUID().toString();
    }

    private String limitLength(String value, int maximumLength) {
        return value != null && value.length() > maximumLength
                ? value.substring(0, maximumLength)
                : value;
    }
}
