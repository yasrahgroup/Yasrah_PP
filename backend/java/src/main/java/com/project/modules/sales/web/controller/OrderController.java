package com.project.modules.sales.web.controller;

import com.project.modules.production.application.dto.JobCardDtos.JobCardResponse;
import com.project.modules.production.application.dto.JobCardDtos.QrResponse;
import com.project.modules.sales.application.dto.OrderDtos.*;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.sales.application.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private final OrderService orderService;
    private final JobCardService jobCardService;
    private final com.project.modules.qualitymanagement.application.service.CertificateService certificateService;

    public OrderController(
            OrderService orderService,
            JobCardService jobCardService,
            com.project.modules.qualitymanagement.application.service.CertificateService certificateService
    ) {
        this.orderService = orderService;
        this.jobCardService = jobCardService;
        this.certificateService = certificateService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.CREATE')")
    public ProductionOrderResponse create(
            @Valid @RequestBody ProductionOrderCreate req,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return orderService.createOrder(req, user.getId());
    }

    @GetMapping
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public ProductionOrderListResponse list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "20") int pageSize
    ) {
        return orderService.listOrders(status, search, page, pageSize);
    }

    @GetMapping("/{orderId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public ProductionOrderResponse get(@PathVariable UUID orderId) {
        return orderService.getOrder(orderId);
    }

    @PutMapping("/{orderId}")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.UPDATE')")
    public ProductionOrderResponse update(
            @PathVariable UUID orderId,
            @Valid @RequestBody ProductionOrderUpdate req
    ) {
        return orderService.updateOrder(orderId, req);
    }

    @DeleteMapping("/{orderId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.UPDATE')")
    public void delete(@PathVariable UUID orderId) {
        orderService.deleteOrder(orderId);
    }

    @PostMapping("/{orderId}/job-card")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.CREATE')")
    public JobCardResponse generateJobCard(@PathVariable UUID orderId) {
        return orderService.generateJobCard(orderId);
    }

    @GetMapping("/{orderId}/job-card/qr")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public QrResponse getJobCardQr(@PathVariable UUID orderId) {
        return jobCardService.getQrForOrder(orderId);
    }

    @GetMapping("/{orderId}/certificate.pdf")
    @PreAuthorize("@authz.hasPermission(authentication, 'PRODUCTION.ORDER.VIEW')")
    public ResponseEntity<byte[]> getCertificate(@PathVariable UUID orderId) {
        com.project.modules.qualitymanagement.application.service.CertificateService.CertificatePdf certificate = certificateService.generate(orderId);
        String safeOrderNo = Pattern.compile("[^A-Za-z0-9._-]").matcher(certificate.orderNo()).replaceAll("-");
        String filename = "certificate-of-conformance-" + safeOrderNo + ".pdf";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(filename, StandardCharsets.UTF_8)
                .build());
        headers.setCacheControl(CacheControl.noStore());
        headers.setContentLength(certificate.bytes().length);
        headers.set("X-Content-Type-Options", "nosniff");
        return new ResponseEntity<>(certificate.bytes(), headers, HttpStatus.OK);
    }
}
