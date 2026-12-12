package com.project.modules.crm.web.controller;

import com.project.modules.crm.application.dto.CrmDtos.CustomerCreateRequest;
import com.project.modules.crm.application.dto.CrmDtos.CustomerProfileResponse;
import com.project.modules.crm.application.service.CrmService;
import com.project.modules.glassengineering.application.dto.MasterDataDtos.CustomerCreate;
import com.project.modules.glassengineering.application.dto.MasterDataDtos.CustomerResponse;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Legacy compatibility facade for customer endpoints (CRM REM-04).
 *
 * @deprecated Use the canonical CRM customer API under {@code /api/v1/crm/customers}.
 * All business rules, quota accounting, and soft-delete logic are delegated to {@link CrmService}.
 */
@Deprecated
@RestController
@RequestMapping("/api/v1/customers")
public class CustomerController {

    private static final String CANONICAL_LINK = "</api/v1/crm/customers>; rel=\"successor-version\"";

    private final CrmService crmService;

    public CustomerController(CrmService crmService) {
        this.crmService = crmService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.CREATE', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerResponse create(@Valid @RequestBody CustomerCreate req, HttpServletResponse response) {
        markDeprecated(response);
        CustomerProfileResponse created = crmService.createCustomer(new CustomerCreateRequest(
                req.name(), req.code(), null, null, null, null, null, null, null, null, null
        ));
        return toLegacyResponse(created);
    }

    @GetMapping
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public List<CustomerResponse> list(@RequestParam(required = false) String search, HttpServletResponse response) {
        markDeprecated(response);
        return crmService.listCustomerProfiles(search).stream().map(this::toLegacyResponse).toList();
    }

    @GetMapping("/{customerId}")
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.VIEW', 'CRM.CUSTOMER_MANAGEMENT')")
    public CustomerResponse get(@PathVariable UUID customerId, HttpServletResponse response) {
        markDeprecated(response);
        return toLegacyResponse(crmService.getCustomerProfile(customerId));
    }

    @DeleteMapping("/{customerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.allow(authentication, 'CRM.CUSTOMER.DELETE', 'CRM.CUSTOMER_MANAGEMENT')")
    public void delete(@PathVariable UUID customerId, HttpServletResponse response) {
        markDeprecated(response);
        crmService.deleteCustomer(customerId);
    }

    private static void markDeprecated(HttpServletResponse response) {
        response.setHeader("Deprecation", "true");
        response.setHeader("Link", CANONICAL_LINK);
    }

    private CustomerResponse toLegacyResponse(CustomerProfileResponse c) {
        return new CustomerResponse(c.id(), c.name(), c.code(), c.createdAt(), c.version());
    }
}
