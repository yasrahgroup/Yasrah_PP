package com.project.modules.glass3dstudio.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import com.project.modules.glass3dstudio.application.service.Glass3dGlbMeshBuilder.EngineeringMetrics;
import com.project.modules.glass3dstudio.application.service.Glass3dGlbMeshBuilder.ParsedCustomProps;
import com.project.modules.glass3dstudio.application.service.Glass3dGlbMeshBuilder.ResolvedLayer;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Production export service for Glass 3D Studio:
 * - Properly serialized JSON (via Jackson ObjectMapper)
 * - RFC-4180 escaped CSV with formula neutralization and multi-layer engineering metrics
 * - Real binary GLB 2.0 export (from stored tenant asset or parametric multi-layer mesh engine)
 * - Formatted engineering specification PDF report (via Apache PDFBox) with vector cross-section
 *   and clear distinction between exact geometric/mass values and preliminary non-certified estimates
 */
@Service
public class Glass3dExportService {

    private final Glass3dConfigurationService configurationService;
    private final Glass3dModelService modelService;
    private final ObjectMapper objectMapper;
    private final Glass3dGlbMeshBuilder glbMeshBuilder;

    @Autowired
    public Glass3dExportService(
            Glass3dConfigurationService configurationService,
            Glass3dModelService modelService,
            ObjectMapper objectMapper,
            Glass3dGlbMeshBuilder glbMeshBuilder
    ) {
        this.configurationService = configurationService;
        this.modelService = modelService;
        this.objectMapper = objectMapper;
        this.glbMeshBuilder = glbMeshBuilder != null ? glbMeshBuilder : new Glass3dGlbMeshBuilder(objectMapper);
    }

    public Glass3dExportService(
            Glass3dConfigurationService configurationService,
            Glass3dModelService modelService,
            ObjectMapper objectMapper
    ) {
        this(configurationService, modelService, objectMapper, new Glass3dGlbMeshBuilder(objectMapper));
    }

    public byte[] exportConfigurationAsJson(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);
        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(config);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to serialize configuration to JSON", e);
        }
    }

    public byte[] exportConfigurationAsCsv(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);
        EngineeringMetrics metrics = glbMeshBuilder.computeMetrics(config);

        StringBuilder csv = new StringBuilder();
        csv.append("Property,Value\n");
        appendCsvRow(csv, "ID", config.getId());
        appendCsvRow(csv, "Code", config.getCode());
        appendCsvRow(csv, "Name", config.getName());
        appendCsvRow(csv, "Description", config.getDescription());
        appendCsvRow(csv, "Status", config.getStatus());
        appendCsvRow(csv, "Glass Type", config.getGlassType());
        appendCsvRow(csv, "Shape", config.getShape());
        appendCsvRow(csv, "Width (mm)", config.getWidthMm());
        appendCsvRow(csv, "Height (mm)", config.getHeightMm());
        appendCsvRow(csv, "Configured Thickness (mm)", config.getThicknessMm());
        appendCsvRow(csv, "Total Stack Thickness (mm)", metrics.totalThicknessMm());
        appendCsvRow(csv, "Glass Thickness Sum (mm)", metrics.glassThicknessMm());
        appendCsvRow(csv, "Corner Radius (mm)", config.getCornerRadiusMm());
        appendCsvRow(csv, "Edge Type", config.getEdgeType());
        appendCsvRow(csv, "Surface Treatment", config.getSurfaceTreatment());
        appendCsvRow(csv, "Interlayer Type", config.getInterlayerType());
        appendCsvRow(csv, "Spacer Thickness (mm)", config.getSpacerThicknessMm());
        appendCsvRow(csv, "Number of Layers", config.getNumLayers());
        appendCsvRow(csv, "Color Hex", config.getColorHex());
        appendCsvRow(csv, "Transparency", config.getTransparency());
        appendCsvRow(csv, "Computed Net Area (m2) [Exact Geometry]", metrics.areaM2());
        appendCsvRow(csv, "Computed Perimeter (m) [Exact Geometry]", metrics.perimeterM());
        appendCsvRow(csv, "Nominal Multi-Layer Mass (kg) [Exact Mass Model]", metrics.estimatedWeightKg());
        appendCsvRow(csv, "Preliminary U-Value Estimate (W/m2K) [Non-Certified]", metrics.uValueWm2K());
        appendCsvRow(csv, "Preliminary Visible Transmittance (%) [Non-Certified]", metrics.visibleTransmittancePct());
        appendCsvRow(csv, "Preliminary Reflectance (%) [Non-Certified]", metrics.reflectancePct());
        appendCsvRow(csv, "Preliminary SHGC Estimate [Non-Certified]", metrics.shgc());
        appendCsvRow(csv, "Disclaimer", metrics.disclaimer());
        appendCsvRow(csv, "Approved By", config.getApprovedBy());
        appendCsvRow(csv, "Approved At", config.getApprovedAt());

        if (config.getLayers() != null && !config.getLayers().isEmpty()) {
            csv.append("\nLayer Sequence,Layer Type,Glass Type,Thickness (mm),Color Hex,Transparency\n");
            for (Glass3dLayerDto layer : config.getLayers()) {
                csv.append(escapeCsv(layer.getLayerSequence())).append(",")
                        .append(escapeCsv(layer.getLayerType())).append(",")
                        .append(escapeCsv(layer.getGlassType())).append(",")
                        .append(escapeCsv(layer.getThicknessMm())).append(",")
                        .append(escapeCsv(layer.getColorHex())).append(",")
                        .append(escapeCsv(layer.getTransparency())).append("\n");
            }
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    /**
     * Returns the real stored binary GLB/glTF asset for the given tenant-owned model.
     */
    public byte[] exportModelAsGlb(UUID modelId) {
        return modelService.downloadModelFile(modelId);
    }

    /**
     * Generates a valid, spec-compliant binary glTF 2.0 (.glb) multi-layer 3D assembly matching
     * the frontend engineering geometry engine (all shapes, curvature, interlayers, IGU spacers,
     * cavities, drill holes, real dimensions in meters, and PBR optical materials).
     */
    public byte[] exportConfigurationAsGlb(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);
        return glbMeshBuilder.buildConfigurationGlb(config);
    }

    /**
     * Generates a formatted PDF engineering technical report using Apache PDFBox 3.0.5,
     * clearly separating exact geometric/nominal mass calculations from preliminary
     * non-certified analytical thermal/optical estimates.
     */
    public byte[] generateTechnicalReport(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);
        EngineeringMetrics metrics = glbMeshBuilder.computeMetrics(config);
        ParsedCustomProps custom = glbMeshBuilder.parseCustomProperties(config.getCustomProperties(), config.getGlassType());
        List<ResolvedLayer> resolvedLayers = glbMeshBuilder.resolveLayers(config, custom);

        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage(PDRectangle.A4);
            doc.addPage(page);

            PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDType1Font mono = new PDType1Font(Standard14Fonts.FontName.COURIER);

            float margin = 48f;
            float pageW = page.getMediaBox().getWidth();
            float y = page.getMediaBox().getHeight() - margin;

            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                // Header banner
                cs.setNonStrokingColor(new Color(15, 23, 42));
                cs.addRect(margin, y - 48, pageW - 2 * margin, 48);
                cs.fill();

                cs.beginText();
                cs.setNonStrokingColor(Color.WHITE);
                cs.setFont(bold, 14);
                cs.newLineAtOffset(margin + 14, y - 22);
                cs.showText("GLASS 3D STUDIO - TECHNICAL ENGINEERING SPECIFICATION");
                cs.endText();

                cs.beginText();
                cs.setNonStrokingColor(new Color(203, 213, 225));
                cs.setFont(regular, 8.5f);
                cs.newLineAtOffset(margin + 14, y - 38);
                cs.showText(ascii("Configuration: " + safe(config.getCode()) + "  |  Status: " + safe(config.getStatus())
                        + "  |  Generated: " + Instant.now()));
                cs.endText();

                y -= 64;

                double widthMm = config.getWidthMm() != null ? config.getWidthMm().doubleValue() : 1000.0;
                double heightMm = config.getHeightMm() != null ? config.getHeightMm().doubleValue() : 1500.0;

                cs.setNonStrokingColor(new Color(15, 23, 42));
                y = drawSectionHeading(cs, bold, margin, y, "1. GEOMETRIC & NOMINAL MASS SPECIFICATION (EXACT CALCULATIONS)");

                String[][] specs = {
                        {"Name", safe(config.getName()), "Code", safe(config.getCode())},
                        {"Glass Type", safe(config.getGlassType()), "Shape", safe(config.getShape())
                                + ("CUSTOM".equalsIgnoreCase(config.getShape()) ? " (" + custom.customShapePreset() + ")" : "")},
                        {"Width (mm)", formatNum(config.getWidthMm()), "Height (mm)", formatNum(config.getHeightMm())},
                        {"Glass Sum (mm)", String.format("%.2f", metrics.glassThicknessMm()), "Total Stack (mm)", String.format("%.2f", metrics.totalThicknessMm())},
                        {"Net Area (m2)", String.format("%.3f", metrics.areaM2()), "Perimeter (m)", String.format("%.3f", metrics.perimeterM())},
                        {"Nominal Mass (kg)", String.format("%.2f", metrics.estimatedWeightKg()), "Drill Holes", String.valueOf(metrics.validDrillHoleCount())},
                        {"Edge Profile", safe(config.getEdgeType()), "Surface Treatment", safe(config.getSurfaceTreatment())},
                        {"Interlayer", safe(config.getInterlayerType()), "Curved Geometry", metrics.curved()
                                ? String.format("R=%.0fmm / %.0f deg", custom.bendRadiusMm(), custom.arcAngleDeg()) : "Flat"},
                        {"Status", safe(config.getStatus()), "Approved At", config.getApprovedAt() != null ? config.getApprovedAt().toString() : "Pending"}
                };

                for (String[] row : specs) {
                    cs.beginText();
                    cs.setFont(bold, 8.5f);
                    cs.newLineAtOffset(margin, y);
                    cs.showText(ascii(row[0] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 8.5f);
                    cs.newLineAtOffset(margin + 105, y);
                    cs.showText(ascii(row[1]));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(bold, 8.5f);
                    cs.newLineAtOffset(margin + 258, y);
                    cs.showText(ascii(row[2] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 8.5f);
                    cs.newLineAtOffset(margin + 365, y);
                    cs.showText(ascii(row[3]));
                    cs.endText();
                    y -= 14;
                }

                y -= 6;
                y = drawSectionHeading(cs, bold, margin, y, "2. PRELIMINARY THERMAL & OPTICAL ESTIMATES (NON-CERTIFIED)");

                String[][] estRows = {
                        {"Center-of-Glass U-Value", String.format("%.2f W/m2K (est.)", metrics.uValueWm2K()),
                                "Visible Transmittance", String.format("%.1f%% (est.)", metrics.visibleTransmittancePct())},
                        {"Exterior Reflectance", String.format("%.1f%% (est.)", metrics.reflectancePct()),
                                "Solar Heat Gain (SHGC)", String.format("%.2f (est.)", metrics.shgc())}
                };
                for (String[] row : estRows) {
                    cs.beginText();
                    cs.setFont(bold, 8.5f);
                    cs.newLineAtOffset(margin, y);
                    cs.showText(ascii(row[0] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 8.5f);
                    cs.newLineAtOffset(margin + 120, y);
                    cs.showText(ascii(row[1]));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(bold, 8.5f);
                    cs.newLineAtOffset(margin + 258, y);
                    cs.showText(ascii(row[2] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 8.5f);
                    cs.newLineAtOffset(margin + 375, y);
                    cs.showText(ascii(row[3]));
                    cs.endText();
                    y -= 14;
                }

                // Non-certified notice box
                cs.setNonStrokingColor(new Color(254, 243, 199));
                cs.addRect(margin, y - 20, pageW - 2 * margin, 22);
                cs.fill();
                cs.setStrokingColor(new Color(217, 119, 6));
                cs.setLineWidth(0.6f);
                cs.addRect(margin, y - 20, pageW - 2 * margin, 22);
                cs.stroke();

                cs.beginText();
                cs.setNonStrokingColor(new Color(146, 64, 14));
                cs.setFont(regular, 7.2f);
                cs.newLineAtOffset(margin + 6, y - 8);
                cs.showText("NOTE: Thermal & optical values are simplified 1D analytical estimates for preliminary design visualization only.");
                cs.endText();
                cs.beginText();
                cs.setFont(regular, 7.2f);
                cs.newLineAtOffset(margin + 6, y - 17);
                cs.showText("They are NOT certified to EN, ISO, or ASTM standards. Obtain accredited laboratory or certified glazing software verification.");
                cs.endText();

                y -= 34;
                y = drawSectionHeading(cs, bold, margin, y, "3. ENGINEERING ELEVATION & CROSS-SECTION SCHEMATIC");

                float boxTop = y - 6;
                float boxHeight = 116f;
                float boxBottom = boxTop - boxHeight;

                double aspect = (heightMm > 0 && widthMm > 0) ? (widthMm / heightMm) : 0.75;
                float drawH = 88f;
                float drawW = (float) Math.max(42.0, Math.min(165.0, drawH * aspect));
                float elevX = margin + 36;
                float elevY = boxBottom + 16;

                cs.setNonStrokingColor(new Color(219, 234, 254));
                cs.addRect(elevX, elevY, drawW, drawH);
                cs.fill();
                cs.setStrokingColor(new Color(37, 99, 235));
                cs.setLineWidth(1.2f);
                cs.addRect(elevX, elevY, drawW, drawH);
                cs.stroke();

                cs.beginText();
                cs.setNonStrokingColor(new Color(30, 41, 59));
                cs.setFont(mono, 8);
                cs.newLineAtOffset(elevX, elevY - 12);
                cs.showText(ascii("W = " + formatNum(config.getWidthMm()) + " mm"));
                cs.endText();

                cs.beginText();
                cs.setFont(mono, 8);
                cs.newLineAtOffset(elevX + drawW + 6, elevY + drawH / 2);
                cs.showText(ascii("H = " + formatNum(config.getHeightMm()) + " mm"));
                cs.endText();

                // Cross-section diagram showing resolved non-overlapping stack
                float secX = margin + 280;
                float totalSecW = 148f;
                double totalMm = Math.max(1.0, metrics.totalThicknessMm());

                float curX = secX;
                for (ResolvedLayer l : resolvedLayers) {
                    String lType = l.layerType();
                    float sliceW = Math.max(10f, (float) ((l.thicknessMm() / totalMm) * totalSecW));

                    if ("AIR_GAP".equalsIgnoreCase(lType) || "SPACER".equalsIgnoreCase(lType)) {
                        cs.setNonStrokingColor(new Color(241, 245, 249));
                        cs.addRect(curX, elevY, sliceW, drawH);
                        cs.fill();
                        cs.setNonStrokingColor(new Color(71, 85, 105));
                        cs.addRect(curX, elevY, sliceW, 11);
                        cs.addRect(curX, elevY + drawH - 11, sliceW, 11);
                        cs.fill();
                    } else if ("INTERLAYER".equalsIgnoreCase(lType)) {
                        cs.setNonStrokingColor(new Color(199, 210, 254));
                        cs.addRect(curX, elevY, sliceW, drawH);
                        cs.fill();
                    } else {
                        cs.setNonStrokingColor(new Color(186, 230, 253));
                        cs.addRect(curX, elevY, sliceW, drawH);
                        cs.fill();
                    }

                    cs.setStrokingColor(new Color(51, 65, 85));
                    cs.setLineWidth(0.8f);
                    cs.addRect(curX, elevY, sliceW, drawH);
                    cs.stroke();
                    curX += sliceW;
                }

                cs.beginText();
                cs.setNonStrokingColor(new Color(30, 41, 59));
                cs.setFont(mono, 8);
                cs.newLineAtOffset(secX, elevY - 12);
                cs.showText(ascii("Stack: " + String.format("%.2f mm (%d layers)", totalMm, resolvedLayers.size())));
                cs.endText();

                y = boxBottom - 12;

                // Layer Table
                y = drawSectionHeading(cs, bold, margin, y, "4. STRUCTURAL LAYER SCHEDULE");
                cs.setNonStrokingColor(new Color(15, 23, 42));
                cs.beginText();
                cs.setFont(bold, 8.5f);
                cs.newLineAtOffset(margin, y);
                cs.showText("Seq   Layer Type        Material / Spec         Thickness (mm)   Color");
                cs.endText();
                y -= 13;

                for (ResolvedLayer layer : resolvedLayers) {
                    if (y < 52) break;
                    String spec = "AIR_GAP".equals(layer.layerType())
                            ? (layer.gasFill() + " / " + layer.spacerMaterial())
                            : ("INTERLAYER".equals(layer.layerType()) ? safe(layer.interlayerType()) : safe(layer.glassType()));
                    String line = String.format(
                            "%-5s %-17s %-23s %-16s %s",
                            layer.sequence(),
                            safe(layer.layerType()),
                            spec,
                            String.format("%.2f", layer.thicknessMm()),
                            safe(layer.colorHex())
                    );
                    cs.beginText();
                    cs.setFont(mono, 8.2f);
                    cs.newLineAtOffset(margin, y);
                    cs.showText(ascii(line));
                    cs.endText();
                    y -= 12;
                }

                // Footer
                cs.beginText();
                cs.setNonStrokingColor(new Color(100, 116, 139));
                cs.setFont(regular, 7.8f);
                cs.newLineAtOffset(margin, 28);
                cs.showText("Generated by Glass 3D Studio ERP. Verify cutting tolerances and obtain certified thermal/structural approval before fabrication.");
                cs.endText();
            }

            doc.save(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to generate technical PDF report", e);
        }
    }

    private float drawSectionHeading(PDPageContentStream cs, PDType1Font bold, float x, float y, String title) throws IOException {
        cs.setNonStrokingColor(new Color(15, 23, 42));
        cs.beginText();
        cs.setFont(bold, 9.8f);
        cs.newLineAtOffset(x, y);
        cs.showText(ascii(title));
        cs.endText();

        cs.setStrokingColor(new Color(203, 213, 225));
        cs.setLineWidth(0.75f);
        cs.moveTo(x, y - 4);
        cs.lineTo(PDRectangle.A4.getWidth() - x, y - 4);
        cs.stroke();
        return y - 16;
    }

    private void appendCsvRow(StringBuilder sb, String key, Object value) {
        sb.append(escapeCsv(key)).append(",").append(escapeCsv(value)).append("\n");
    }

    private String escapeCsv(Object value) {
        if (value == null) return "";
        String str = String.valueOf(value);
        if (!str.isEmpty() && ("=+-@\t\r".indexOf(str.charAt(0)) >= 0)) {
            str = "'" + str;
        }
        if (str.contains(",") || str.contains("\"") || str.contains("\n") || str.contains("\r")) {
            return "\"" + str.replace("\"", "\"\"") + "\"";
        }
        return str;
    }

    private String safe(Object value) {
        return value == null ? "N/A" : String.valueOf(value);
    }

    private String formatNum(BigDecimal value) {
        return value == null ? "N/A" : value.stripTrailingZeros().toPlainString();
    }

    private String ascii(String value) {
        return value == null ? "" : value.replaceAll("[^\\x20-\\x7E]", "?");
    }
}
