package com.project.modules.reporting.web.controller;

import com.project.modules.sales.application.dto.OrderDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.sales.application.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/records")
@PreAuthorize("@authz.allow(authentication, 'PRODUCTION.ORDER.VIEW', 'PRODUCTION.WORK_ORDER')")
public class RecordController {

    private final OrderService orderService;

    public RecordController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public ProductionOrderListResponse list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "20") int pageSize
    ) {
        return orderService.listOrders(status, search, page, pageSize);
    }

    @GetMapping("/{id}")
    public ProductionOrderResponse get(@PathVariable UUID id) {
        return orderService.getOrder(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.CREATE')")
    public ProductionOrderResponse create(
            @Valid @RequestBody ProductionOrderCreate request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return orderService.createOrder(request, user.getId());
    }

    @PutMapping("/{id}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.UPDATE')")
    public ProductionOrderResponse update(
            @PathVariable UUID id,
            @Valid @RequestBody ProductionOrderUpdate request
    ) {
        return orderService.updateOrder(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.UPDATE')")
    public void delete(@PathVariable UUID id) {
        orderService.deleteOrder(id);
    }
}
