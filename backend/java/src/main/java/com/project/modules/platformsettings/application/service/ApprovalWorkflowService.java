package com.project.modules.platformsettings.application.service;

import com.project.modules.platformsettings.api.ApprovalWorkflowPort;
import com.project.modules.platformsettings.api.PlatformWorkflowDtos.*;
import com.project.modules.platformsettings.domain.exception.BadRequestException;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.platformsettings.domain.model.ApprovalRequestEntity;
import com.project.modules.platformsettings.domain.model.ApprovalStepEntity;
import com.project.modules.platformsettings.domain.model.ApprovalWorkflowEntity;
import com.project.modules.platformsettings.infrastructure.repository.ApprovalRequestRepository;
import com.project.modules.platformsettings.infrastructure.repository.ApprovalStepRepository;
import com.project.modules.platformsettings.infrastructure.repository.ApprovalWorkflowRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
public class ApprovalWorkflowService implements ApprovalWorkflowPort {

    private static final Set<String> ADMIN_OVERRIDE_ROLES = Set.of(
            "PLATFORM_SUPER_ADMIN", "COMPANY_OWNER", "COMPANY_SUPER_ADMIN", "COMPANY_ADMIN", "ADMIN"
    );

    private final ApprovalWorkflowRepository workflowRepository;
    private final ApprovalStepRepository stepRepository;
    private final ApprovalRequestRepository requestRepository;
    private final ApplicationEventPublisher eventPublisher;

    public ApprovalWorkflowService(
            ApprovalWorkflowRepository workflowRepository,
            ApprovalStepRepository stepRepository,
            ApprovalRequestRepository requestRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.workflowRepository = workflowRepository;
        this.stepRepository = stepRepository;
        this.requestRepository = requestRepository;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional
    public ApprovalWorkflowDto createWorkflow(CreateApprovalWorkflowRequest request) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = request.workflowCode().trim().toUpperCase(Locale.ROOT);
        if (workflowRepository.findByTenantIdAndWorkflowCode(tenantId, code).isPresent()) {
            throw new ConflictException("Approval workflow already exists with code: " + code);
        }

        Set<Integer> seenOrders = new HashSet<>();
        for (ApprovalStepInput step : request.steps()) {
            if (!seenOrders.add(step.stepOrder())) {
                throw new BadRequestException("Duplicate step_order in approval workflow: " + step.stepOrder());
            }
        }

        ApprovalWorkflowEntity workflow = new ApprovalWorkflowEntity();
        workflow.setTenantId(tenantId);
        workflow.setWorkflowCode(code);
        workflow.setName(request.name().trim());
        workflow.setModuleKey(request.moduleKey().trim().toUpperCase(Locale.ROOT));
        workflow.setEntityType(request.entityType().trim().toUpperCase(Locale.ROOT));
        workflow.setActive(true);
        ApprovalWorkflowEntity savedWorkflow = workflowRepository.saveAndFlush(workflow);

        List<ApprovalStepEntity> savedSteps = request.steps().stream()
                .sorted(Comparator.comparingInt(ApprovalStepInput::stepOrder))
                .map(in -> {
                    ApprovalStepEntity step = new ApprovalStepEntity();
                    step.setTenantId(tenantId);
                    step.setWorkflowId(savedWorkflow.getId());
                    step.setStepOrder(in.stepOrder());
                    step.setStepName(in.stepName().trim());
                    step.setRequiredRole(in.requiredRole() != null ? in.requiredRole().trim().toUpperCase(Locale.ROOT) : null);
                    step.setRequiredPermission(in.requiredPermission() != null ? in.requiredPermission().trim().toUpperCase(Locale.ROOT) : null);
                    step.setMinAmount(in.minAmount());
                    step.setMaxAmount(in.maxAmount());
                    step.setAllowSelfApproval(in.allowSelfApproval());
                    return stepRepository.save(step);
                })
                .toList();

        return toWorkflowDto(savedWorkflow, savedSteps);
    }

    @Override
    public List<ApprovalWorkflowDto> listWorkflows() {
        UUID tenantId = TenantContext.currentOrDefault();
        return workflowRepository.findByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(wf -> toWorkflowDto(wf, stepRepository.findByTenantIdAndWorkflowIdOrderByStepOrderAsc(tenantId, wf.getId())))
                .toList();
    }

    @Override
    @Transactional
    public ApprovalRequestDto submitRequest(SubmitApprovalRequest request, UUID actorUserId, String actorUsername) {
        UUID tenantId = TenantContext.currentOrDefault();
        String code = request.workflowCode().trim().toUpperCase(Locale.ROOT);
        ApprovalWorkflowEntity workflow = workflowRepository.findByTenantIdAndWorkflowCode(tenantId, code)
                .filter(ApprovalWorkflowEntity::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("Active approval workflow not found: " + code));

        List<ApprovalStepEntity> allSteps = stepRepository.findByTenantIdAndWorkflowIdOrderByStepOrderAsc(tenantId, workflow.getId());
        List<ApprovalStepEntity> applicableSteps = filterApplicableSteps(allSteps, request.amount());
        if (applicableSteps.isEmpty()) {
            throw new BusinessRuleException("NO_APPLICABLE_STEPS",
                    "No approval steps apply to workflow " + code + " for amount " + request.amount());
        }

        ApprovalRequestEntity entity = new ApprovalRequestEntity();
        entity.setTenantId(tenantId);
        entity.setWorkflowId(workflow.getId());
        entity.setEntityType(request.entityType().trim().toUpperCase(Locale.ROOT));
        entity.setEntityId(request.entityId());
        entity.setCurrentStepOrder(applicableSteps.get(0).getStepOrder());
        entity.setStatus("PENDING");
        entity.setRequestedByUserId(actorUserId);
        entity.setRequestedByUsername(actorUsername);
        entity.setAmount(request.amount());
        entity.setPayloadSummary(request.payloadSummary());

        return toRequestDto(requestRepository.saveAndFlush(entity));
    }

    @Override
    @Transactional
    public ApprovalRequestDto decide(
            UUID requestId,
            DecideApprovalRequest request,
            UUID actorUserId,
            String actorUsername,
            String actorRole,
            Set<String> actorPermissions
    ) {
        UUID tenantId = TenantContext.currentOrDefault();
        ApprovalRequestEntity entity = requestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval request not found"));

        if (!"PENDING".equals(entity.getStatus())) {
            throw new ConflictException("Approval request is already " + entity.getStatus());
        }

        String decision = request.decision().trim().toUpperCase(Locale.ROOT);
        if (!"APPROVED".equals(decision) && !"REJECTED".equals(decision)) {
            throw new BadRequestException("Decision must be APPROVED or REJECTED");
        }

        List<ApprovalStepEntity> allSteps = stepRepository.findByTenantIdAndWorkflowIdOrderByStepOrderAsc(tenantId, entity.getWorkflowId());
        List<ApprovalStepEntity> applicableSteps = filterApplicableSteps(allSteps, entity.getAmount());
        ApprovalStepEntity currentStep = applicableSteps.stream()
                .filter(s -> Objects.equals(s.getStepOrder(), entity.getCurrentStepOrder()))
                .findFirst()
                .orElseThrow(() -> new BusinessRuleException("INVALID_WORKFLOW_STEP", "Current approval step configuration is missing"));

        if (!currentStep.isAllowSelfApproval()) {
            boolean sameUserId = actorUserId != null && actorUserId.equals(entity.getRequestedByUserId());
            boolean sameUsername = actorUsername != null && actorUsername.equalsIgnoreCase(entity.getRequestedByUsername());
            if (sameUserId || sameUsername) {
                throw new ConflictException("Self-approval is not permitted for step '" + currentStep.getStepName() + "'");
            }
        }

        if (!isAuthorizedForStep(currentStep, actorRole, actorPermissions)) {
            throw new AccessDeniedException("User is not authorized to decide step '" + currentStep.getStepName() + "'");
        }

        Instant now = Instant.now();
        entity.setLastDecisionByUserId(actorUserId);
        entity.setLastDecisionByUsername(actorUsername);
        entity.setLastDecisionComment(request.comment());

        if ("REJECTED".equals(decision)) {
            entity.setStatus("REJECTED");
            entity.setDecidedAt(now);
            ApprovalRequestEntity saved = requestRepository.saveAndFlush(entity);
            publishDecisionEvent(saved);
            return toRequestDto(saved);
        }

        Optional<ApprovalStepEntity> nextStep = applicableSteps.stream()
                .filter(s -> s.getStepOrder() > currentStep.getStepOrder())
                .findFirst();

        if (nextStep.isPresent()) {
            entity.setCurrentStepOrder(nextStep.get().getStepOrder());
            entity.setStatus("PENDING");
            return toRequestDto(requestRepository.saveAndFlush(entity));
        }

        entity.setStatus("APPROVED");
        entity.setDecidedAt(now);
        ApprovalRequestEntity saved = requestRepository.saveAndFlush(entity);
        publishDecisionEvent(saved);
        return toRequestDto(saved);
    }

    @Override
    public ApprovalRequestDto getRequest(UUID requestId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ApprovalRequestEntity entity = requestRepository.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Approval request not found"));
        return toRequestDto(entity);
    }

    @Override
    public List<ApprovalRequestDto> listRequests(String entityType, UUID entityId, String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ApprovalRequestEntity> entities;
        if (entityType != null && !entityType.isBlank() && entityId != null) {
            entities = requestRepository.findByTenantIdAndEntityTypeAndEntityIdOrderByCreatedAtDesc(
                    tenantId, entityType.trim().toUpperCase(Locale.ROOT), entityId);
        } else if (status != null && !status.isBlank()) {
            entities = requestRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(
                    tenantId, status.trim().toUpperCase(Locale.ROOT));
        } else {
            entities = requestRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        }
        return entities.stream().map(this::toRequestDto).toList();
    }

    private List<ApprovalStepEntity> filterApplicableSteps(List<ApprovalStepEntity> allSteps, BigDecimal amount) {
        return allSteps.stream()
                .filter(step -> {
                    if (amount == null) return true;
                    boolean minOk = step.getMinAmount() == null || amount.compareTo(step.getMinAmount()) >= 0;
                    boolean maxOk = step.getMaxAmount() == null || amount.compareTo(step.getMaxAmount()) <= 0;
                    return minOk && maxOk;
                })
                .toList();
    }

    private boolean isAuthorizedForStep(ApprovalStepEntity step, String actorRole, Set<String> actorPermissions) {
        if (actorRole != null && ADMIN_OVERRIDE_ROLES.contains(actorRole.toUpperCase(Locale.ROOT))) {
            return true;
        }
        if (step.getRequiredPermission() != null && !step.getRequiredPermission().isBlank()) {
            if (actorPermissions == null || !actorPermissions.contains(step.getRequiredPermission().toUpperCase(Locale.ROOT))) {
                return false;
            }
        }
        if (step.getRequiredRole() != null && !step.getRequiredRole().isBlank()) {
            return actorRole != null && step.getRequiredRole().equalsIgnoreCase(actorRole.trim());
        }
        return true;
    }

    private void publishDecisionEvent(ApprovalRequestEntity saved) {
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new ApprovalRequestDecidedEvent(
                    saved.getTenantId(),
                    saved.getId(),
                    saved.getWorkflowId(),
                    saved.getEntityType(),
                    saved.getEntityId(),
                    saved.getStatus(),
                    saved.getLastDecisionByUserId(),
                    saved.getLastDecisionByUsername(),
                    saved.getDecidedAt()
            ));
        }
    }

    private ApprovalWorkflowDto toWorkflowDto(ApprovalWorkflowEntity wf, List<ApprovalStepEntity> steps) {
        return new ApprovalWorkflowDto(
                wf.getId(),
                wf.getWorkflowCode(),
                wf.getName(),
                wf.getModuleKey(),
                wf.getEntityType(),
                wf.isActive(),
                wf.getCreatedAt(),
                steps.stream().map(s -> new ApprovalStepDto(
                        s.getId(),
                        s.getStepOrder(),
                        s.getStepName(),
                        s.getRequiredRole(),
                        s.getRequiredPermission(),
                        s.getMinAmount(),
                        s.getMaxAmount(),
                        s.isAllowSelfApproval()
                )).toList()
        );
    }

    private ApprovalRequestDto toRequestDto(ApprovalRequestEntity e) {
        return new ApprovalRequestDto(
                e.getId(),
                e.getWorkflowId(),
                e.getEntityType(),
                e.getEntityId(),
                e.getCurrentStepOrder(),
                e.getStatus(),
                e.getRequestedByUserId(),
                e.getRequestedByUsername(),
                e.getAmount(),
                e.getPayloadSummary(),
                e.getLastDecisionByUserId(),
                e.getLastDecisionByUsername(),
                e.getLastDecisionComment(),
                e.getDecidedAt(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt()
        );
    }
}
