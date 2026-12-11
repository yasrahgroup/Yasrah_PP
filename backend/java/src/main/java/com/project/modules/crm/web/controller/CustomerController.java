package com.project.modules.crm.web.controller;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.application.dto.MasterDataDtos.*;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.reporting.api.SyncChangePublisher;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/customers")
public class CustomerController {

    private final CustomerRepository customerRepository;
    private final SyncChangePublisher syncChangePublisher;
    private final EntitlementPort entitlementPort;

    public CustomerController(CustomerRepository customerRepository, SyncChangePublisher syncChangePublisher,
            EntitlementPort entitlementPort) {
        this.customerRepository = customerRepository;
        this.syncChangePublisher = syncChangePublisher;
        this.entitlementPort = entitlementPort;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    @Transactional
    public CustomerResponse create(@Valid @RequestBody CustomerCreate req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.code() != null && !req.code().isBlank()
                && customerRepository.findByTenantIdAndCode(tenantId, req.code()).isPresent()) {
            throw new ConflictException("Customer code already exists");
        }
        entitlementPort.consumeQuota(tenantId, "CRM_CUSTOMERS",
                "crm-customer:" + (req.code() != null && !req.code().isBlank() ? req.code() : req.name()),
                "CRM_CUSTOMER");
        CustomerEntity entity = new CustomerEntity();
        entity.setTenantId(tenantId);
        entity.setName(req.name());
        entity.setCode(req.code());
        CustomerEntity saved = customerRepository.saveAndFlush(entity);
        syncChangePublisher.publishUpsert("customer", saved.getId().toString(), saved.getVersion());
        return toResponse(saved);
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CustomerResponse> list(@RequestParam(required = false) String search) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<CustomerEntity> list = (search != null && !search.isBlank())
                ? customerRepository.findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(tenantId, search.trim())
                : customerRepository.findByTenantIdAndDeletedAtIsNullOrderByNameAsc(tenantId);
        return list.stream().map(this::toResponse).toList();
    }

    @GetMapping("/{customerId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerResponse get(@PathVariable UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity entity = customerRepository.findByIdAndTenantId(customerId, tenantId)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        return toResponse(entity);
    }

    @DeleteMapping("/{customerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.DELETE', 'CRM.CUSTOMER_MANAGEMENT')")
    @Transactional
    public void delete(@PathVariable UUID customerId) {
        UUID tenantId = TenantContext.currentOrDefault();
        CustomerEntity entity = customerRepository.findByIdAndTenantId(customerId, tenantId)
                .filter(c -> c.getDeletedAt() == null)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        entity.setDeletedAt(Instant.now());
        CustomerEntity saved = customerRepository.saveAndFlush(entity);
        syncChangePublisher.publishDelete("customer", saved.getId().toString(), saved.getVersion());
    }

    private CustomerResponse toResponse(CustomerEntity c) {
        return new CustomerResponse(c.getId(), c.getName(), c.getCode(), c.getCreatedAt(), c.getVersion());
    }
}
