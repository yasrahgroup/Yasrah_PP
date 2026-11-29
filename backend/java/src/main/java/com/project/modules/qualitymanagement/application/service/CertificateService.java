package com.project.modules.qualitymanagement.application.service;

import com.project.modules.crm.domain.model.CustomerEntity;
import com.project.modules.crm.infrastructure.repository.CustomerRepository;
import com.project.modules.glassengineering.domain.model.ProductEntity;
import com.project.modules.glassengineering.infrastructure.repository.ProductRepository;
import com.project.modules.organization.domain.model.StageEnum;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.domain.model.JobCardEntity;
import com.project.modules.production.domain.model.JobCardStatus;
import com.project.modules.production.domain.model.RoutingStepEntity;
import com.project.modules.production.infrastructure.repository.JobCardRepository;
import com.project.modules.production.infrastructure.repository.RoutingStepRepository;
import com.project.modules.projects.domain.model.ProjectEntity;
import com.project.modules.projects.infrastructure.repository.ProjectRepository;
import com.project.modules.qualitymanagement.domain.model.QcInspectionEntity;
import com.project.modules.qualitymanagement.infrastructure.repository.QcInspectionRepository;
import com.project.modules.sales.domain.model.OrderStatus;
import com.project.modules.sales.domain.model.ProductionOrderEntity;
import com.project.modules.sales.infrastructure.repository.ProductionOrderRepository;

import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class CertificateService {
    private static final float LEFT = 54;
    private static final float LINE_WIDTH = PDRectangle.A4.getWidth() - 108;
    private static final float LEADING = 16;

    private final ProductionOrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProjectRepository projectRepository;
    private final ProductRepository productRepository;
    private final JobCardRepository jobCardRepository;
    private final RoutingStepRepository routingStepRepository;
    private final WorkCenterRepository workCenterRepository;
    private final QcInspectionRepository qcInspectionRepository;
    private final QcService qcService;

    public CertificateService(
            ProductionOrderRepository orderRepository,
            CustomerRepository customerRepository,
            ProjectRepository projectRepository,
            ProductRepository productRepository,
            JobCardRepository jobCardRepository,
            RoutingStepRepository routingStepRepository,
            WorkCenterRepository workCenterRepository,
            QcInspectionRepository qcInspectionRepository,
            QcService qcService) {
        this.orderRepository = orderRepository;
        this.customerRepository = customerRepository;
        this.projectRepository = projectRepository;
        this.productRepository = productRepository;
        this.jobCardRepository = jobCardRepository;
        this.routingStepRepository = routingStepRepository;
        this.workCenterRepository = workCenterRepository;
        this.qcInspectionRepository = qcInspectionRepository;
        this.qcService = qcService;
    }

    @Transactional(readOnly = true)
    public CertificatePdf generate(UUID orderId) {
        ProductionOrderEntity order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found"));
        if (order.getStatus() != OrderStatus.COMPLETED) {
            throw new BusinessRuleException("A certificate is available only after the production order is completed");
        }
        JobCardEntity jobCard = jobCardRepository.findByProductionOrderId(orderId)
                .filter(card -> card.getStatus() == JobCardStatus.LOCKED && card.getClosedAt() != null)
                .orElseThrow(() -> new BusinessRuleException("A completed and locked job card is required"));

        CustomerEntity customer = customerRepository.findById(order.getCustomerId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        ProductEntity product = productRepository.findById(order.getProductId())
                .orElseThrow(() -> new ResourceNotFoundException("Product not found"));
        ProjectEntity project = order.getProjectId() == null ? null
                : projectRepository.findById(order.getProjectId()).orElse(null);

        List<RoutingStepEntity> steps = routingStepRepository.findByJobCardIdOrderBySequenceAsc(jobCard.getId());
        RoutingStepEntity qcStep = steps.stream().filter(step -> step.getStage() == StageEnum.QC).findFirst()
                .orElse(null);
        List<QcInspectionEntity> inspections = qcStep == null ? List.of()
                : qcInspectionRepository.findByRoutingStepIdOrderByInspectedAtAsc(qcStep.getId());
        int checked = inspections.stream().mapToInt(QcInspectionEntity::getCheckedQty).sum();
        int approved = inspections.stream().mapToInt(QcInspectionEntity::getApprovedQty).sum();
        int held = inspections.stream().mapToInt(QcInspectionEntity::getHoldQty).sum();
        int released = qcStep == null ? 0 : qcService.calculateTotalReleasedQty(qcStep.getId());

        List<String> lines = new ArrayList<>();
        lines.add("CERTIFICATE OF CONFORMANCE");
        lines.add("Certificate: COC-" + order.getOrderNo());
        lines.add("Issued: " + LocalDate.now(ZoneOffset.UTC).format(DateTimeFormatter.ISO_DATE));
        lines.add("");
        lines.add("We certify that the finished goods listed below were manufactured to the");
        lines.add("production order specification, passed final quality reconciliation, and");
        lines.add("were released and packed in accordance with the recorded production checks.");
        lines.add("");
        lines.add("PRODUCTION ORDER");
        lines.add("Order number: " + order.getOrderNo());
        lines.add("Job card: " + jobCard.getJobCardNo());
        lines.add("Customer: " + customer.getName()
                + (customer.getCode() == null ? "" : " (" + customer.getCode() + ")"));
        lines.add("Project: " + (project == null ? "N/A" : project.getName()));
        lines.add("Product: " + product.getName() + " (" + product.getCode() + ")");
        lines.add("Glass specification: " + order.getGlassSpec());
        lines.add("Dimensions (mm): " + order.getWidthMm() + " x " + order.getHeightMm());
        lines.add("Quantity: " + order.getQuantity());
        lines.add("Area (m2): " + order.getAreaM2());
        lines.add("Drawing reference: " + (order.getDrawingRef() == null ? "N/A" : order.getDrawingRef()));
        lines.add("Required delivery date: " + order.getDeliveryDate());
        lines.add("Production closed (UTC): " + jobCard.getClosedAt());
        lines.add("");
        lines.add("FINAL QUALITY RECORD");
        lines.add("Inspections: " + inspections.size() + "; checked: " + checked
                + "; initially approved: " + approved + "; held: " + held + "; total released: " + released);
        if (!inspections.isEmpty()) {
            int nonConformant = checked - approved;
            lines.add("QC Status: " + (nonConformant == 0 ? "PASSED FULL INSPECTION (Zero Defects)" : "CONFORMANT (" + nonConformant + " defect(s) re-worked/reconciled)"));
        }
        lines.add("");
        lines.add("COMPLETED ROUTING");
        for (RoutingStepEntity step : steps) {
            WorkCenterEntity workCenter = workCenterRepository.findById(step.getWorkCenterId()).orElse(null);
            lines.add(step.getSequence() + ". " + step.getStage().name() + " - "
                    + (workCenter == null ? "Work center unavailable"
                            : workCenter.getCode() + " / " + workCenter.getName())
                    + " - " + step.getStatus().name());
        }
        lines.add("");
        lines.add("This certificate reflects the production and quality records held by Yasrah.");

        return new CertificatePdf(order.getOrderNo(), render(lines));
    }

    private byte[] render(List<String> lines) {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            PDType1Font normal = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            PDPageContentStream stream = new PDPageContentStream(document, page);
            try {
                float y = page.getMediaBox().getHeight() - 60;
                for (int i = 0; i < lines.size(); i++) {
                    String line = ascii(lines.get(i));
                    boolean title = i == 0;
                    boolean section = line.equals("PRODUCTION ORDER")
                            || line.equals("FINAL QUALITY RECORD") || line.equals("COMPLETED ROUTING");
                    PDType1Font font = title || section ? bold : normal;
                    float fontSize = title ? 17 : section ? 11 : 9.5f;
                    if (line.isEmpty()) {
                        y -= LEADING / 2;
                        continue;
                    }
                    for (String wrapped : wrap(line, font, fontSize, LINE_WIDTH)) {
                        if (y < 54) {
                            stream.close();
                            page = new PDPage(PDRectangle.A4);
                            document.addPage(page);
                            stream = new PDPageContentStream(document, page);
                            y = page.getMediaBox().getHeight() - 54;
                        }
                        stream.beginText();
                        stream.setFont(font, fontSize);
                        stream.newLineAtOffset(LEFT, y);
                        stream.showText(wrapped);
                        stream.endText();
                        y -= title ? 26 : LEADING;
                    }
                    if (section)
                        y -= 3;
                }
            } finally {
                stream.close();
            }
            document.save(output);
            return output.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Could not generate certificate PDF", ex);
        }
    }

    private List<String> wrap(String value, PDType1Font font, float fontSize, float maxWidth) throws IOException {
        List<String> result = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String word : value.split("\\s+")) {
            String candidate = current.isEmpty() ? word : current + " " + word;
            if (font.getStringWidth(candidate) * fontSize / 1000 > maxWidth && !current.isEmpty()) {
                result.add(current.toString());
                current = new StringBuilder(word);
            } else {
                current = new StringBuilder(candidate);
            }
        }
        if (!current.isEmpty())
            result.add(current.toString());
        return result;
    }

    private String ascii(String value) {
        return value.replaceAll("[^\\x20-\\x7E]", "?");
    }

    public record CertificatePdf(String orderNo, byte[] bytes) {
    }
}
