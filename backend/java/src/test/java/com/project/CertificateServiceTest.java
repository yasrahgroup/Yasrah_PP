package com.project;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.sales.web.controller.OrderController;
import com.project.modules.qualitymanagement.application.service.CertificateService;
import com.project.modules.production.application.service.JobCardService;
import com.project.modules.sales.application.service.OrderService;
import com.project.modules.qualitymanagement.application.service.QcService;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CertificateServiceTest {

    @Test
    void createsPdfWithConformanceAndOrderDetailsForCompletedLockedOrder() throws Exception {
        ProductionOrderRepository orders = mock(ProductionOrderRepository.class);
        CustomerRepository customers = mock(CustomerRepository.class);
        ProjectRepository projects = mock(ProjectRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        JobCardRepository jobCards = mock(JobCardRepository.class);
        RoutingStepRepository steps = mock(RoutingStepRepository.class);
        WorkCenterRepository workCenters = mock(WorkCenterRepository.class);
        QcInspectionRepository inspections = mock(QcInspectionRepository.class);
        QcService qcService = mock(QcService.class);

        UUID orderId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setId(orderId);
        order.setOrderNo("PO-2026-001");
        order.setCustomerId(customerId);
        order.setProductId(productId);
        order.setGlassSpec("6mm clear / 12mm air / 6mm low-e");
        order.setWidthMm(new BigDecimal("1200.00"));
        order.setHeightMm(new BigDecimal("1800.00"));
        order.setQuantity(5);
        order.setAreaM2(new BigDecimal("10.800"));
        order.setDeliveryDate(LocalDate.of(2026, 12, 31));
        order.setStatus(OrderStatus.COMPLETED);

        CustomerEntity customer = new CustomerEntity();
        customer.setName("Sample Customer");
        customer.setCode("CUST-01");
        ProductEntity product = new ProductEntity();
        product.setName("Insulated Glass Unit");
        product.setCode("IGU");
        JobCardEntity jobCard = new JobCardEntity();
        jobCard.setId(UUID.randomUUID());
        jobCard.setJobCardNo("JC-2026-001");
        jobCard.setStatus(JobCardStatus.LOCKED);
        jobCard.setClosedAt(Instant.parse("2026-11-25T10:00:00Z"));

        when(orders.findById(orderId)).thenReturn(Optional.of(order));
        when(customers.findById(customerId)).thenReturn(Optional.of(customer));
        when(products.findById(productId)).thenReturn(Optional.of(product));
        when(jobCards.findByProductionOrderId(orderId)).thenReturn(Optional.of(jobCard));
        when(steps.findByJobCardIdOrderBySequenceAsc(jobCard.getId())).thenReturn(List.of());

        CertificateService service = new CertificateService(
                orders, customers, projects, products, jobCards, steps, workCenters, inspections, qcService);
        CertificateService.CertificatePdf pdf = service.generate(orderId);

        assertTrue(pdf.bytes().length > 500);
        try (var document = Loader.loadPDF(pdf.bytes())) {
            assertEquals(1, document.getNumberOfPages());
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("CERTIFICATE OF CONFORMANCE"));
            assertTrue(text.contains("PO-2026-001"));
            assertTrue(text.contains("Sample Customer"));
            assertTrue(text.contains("Insulated Glass Unit"));
        }
    }

    @Test
    void refusesToCertifyAnIncompleteOrder() {
        ProductionOrderRepository orders = mock(ProductionOrderRepository.class);
        ProductionOrderEntity order = new ProductionOrderEntity();
        order.setId(UUID.randomUUID());
        order.setStatus(OrderStatus.IN_PRODUCTION);
        when(orders.findById(order.getId())).thenReturn(Optional.of(order));
        CertificateService service = new CertificateService(
                orders, mock(CustomerRepository.class), mock(ProjectRepository.class),
                mock(ProductRepository.class), mock(JobCardRepository.class),
                mock(RoutingStepRepository.class), mock(WorkCenterRepository.class),
                mock(QcInspectionRepository.class), mock(QcService.class));

        assertThrows(BusinessRuleException.class, () -> service.generate(order.getId()));
    }

    @Test
    void certificateDownloadHasPdfAttachmentHeaders() {
        CertificateService service = mock(CertificateService.class);
        UUID orderId = UUID.randomUUID();
        byte[] bytes = "%PDF-test".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        when(service.generate(orderId)).thenReturn(new CertificateService.CertificatePdf("PO/42", bytes));
        OrderController controller = new OrderController(
                mock(OrderService.class), mock(JobCardService.class), service);

        var response = controller.getCertificate(orderId);

        assertEquals(MediaType.APPLICATION_PDF, response.getHeaders().getContentType());
        assertTrue(response.getHeaders().getContentDisposition().isAttachment());
        assertEquals(bytes.length, response.getHeaders().getContentLength());
        assertEquals("nosniff", response.getHeaders().getFirst("X-Content-Type-Options"));
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
        assertArrayEquals(bytes, response.getBody());
    }
}
