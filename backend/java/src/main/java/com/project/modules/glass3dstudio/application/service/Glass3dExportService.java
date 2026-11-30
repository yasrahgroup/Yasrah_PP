package com.project.modules.glass3dstudio.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Production export service for Glass 3D Studio:
 * - Properly serialized JSON (via Jackson ObjectMapper)
 * - RFC-4180 escaped CSV with formula neutralization
 * - Real binary GLB 2.0 export (from stored asset or parametrically synthesized glTF 2.0 binary)
 * - Formatted engineering specification PDF report (via Apache PDFBox) with vector cross-section
 */
@Service
public class Glass3dExportService {

    private static final int GLB_MAGIC = 0x46546C67; // "glTF"
    private static final int GLB_VERSION = 2;
    private static final int CHUNK_TYPE_JSON = 0x4E4F534A; // "JSON"
    private static final int CHUNK_TYPE_BIN = 0x004E4942;  // "BIN\0"

    private final Glass3dConfigurationService configurationService;
    private final Glass3dModelService modelService;
    private final ObjectMapper objectMapper;

    public Glass3dExportService(
            Glass3dConfigurationService configurationService,
            Glass3dModelService modelService,
            ObjectMapper objectMapper
    ) {
        this.configurationService = configurationService;
        this.modelService = modelService;
        this.objectMapper = objectMapper;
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
        appendCsvRow(csv, "Thickness (mm)", config.getThicknessMm());
        appendCsvRow(csv, "Corner Radius (mm)", config.getCornerRadiusMm());
        appendCsvRow(csv, "Edge Type", config.getEdgeType());
        appendCsvRow(csv, "Surface Treatment", config.getSurfaceTreatment());
        appendCsvRow(csv, "Interlayer Type", config.getInterlayerType());
        appendCsvRow(csv, "Spacer Thickness (mm)", config.getSpacerThicknessMm());
        appendCsvRow(csv, "Number of Layers", config.getNumLayers());
        appendCsvRow(csv, "Color Hex", config.getColorHex());
        appendCsvRow(csv, "Transparency", config.getTransparency());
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
     * Generates a valid, spec-compliant binary glTF 2.0 (.glb) 3D mesh for a glass configuration
     * using its real configured dimensions (meters) and glass PBR optical properties.
     */
    public byte[] exportConfigurationAsGlb(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);
        float w = toPositiveFloat(config.getWidthMm(), 1000f) * 0.001f;
        float h = toPositiveFloat(config.getHeightMm(), 1500f) * 0.001f;
        float t = Math.max(0.004f, toPositiveFloat(config.getThicknessMm(), 10f) * 0.001f);
        return buildValidBoxGlb(
                config.getCode() != null ? config.getCode() : "GlassPanel",
                w,
                h,
                t,
                config.getColorHex(),
                toPositiveFloat(config.getTransparency(), 0.85f)
        );
    }

    /**
     * Generates a formatted PDF engineering technical report using Apache PDFBox 3.0.5,
     * including dimensions, optical estimates, approval metadata, vector elevation/section
     * schematic, and layer-by-layer breakdown.
     */
    public byte[] generateTechnicalReport(UUID configId) {
        Glass3dConfigurationDto config = configurationService.getConfigurationById(configId);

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
                cs.setFont(bold, 15);
                cs.newLineAtOffset(margin + 14, y - 22);
                cs.showText("GLASS 3D STUDIO - TECHNICAL ENGINEERING SPECIFICATION");
                cs.endText();

                cs.beginText();
                cs.setNonStrokingColor(new Color(203, 213, 225));
                cs.setFont(regular, 9);
                cs.newLineAtOffset(margin + 14, y - 38);
                cs.showText(ascii("Configuration: " + safe(config.getCode()) + "  |  Status: " + safe(config.getStatus())
                        + "  |  Generated: " + Instant.now()));
                cs.endText();

                y -= 66;

                // Specification Grid
                double widthMm = config.getWidthMm() != null ? config.getWidthMm().doubleValue() : 0.0;
                double heightMm = config.getHeightMm() != null ? config.getHeightMm().doubleValue() : 0.0;
                double thicknessMm = config.getThicknessMm() != null ? config.getThicknessMm().doubleValue() : 0.0;
                double areaM2 = (widthMm / 1000.0) * (heightMm / 1000.0);
                double approxWeightKg = areaM2 * (thicknessMm / 1000.0) * 2500.0;

                cs.setNonStrokingColor(new Color(15, 23, 42));
                y = drawSectionHeading(cs, bold, margin, y, "1. PRODUCT & DIMENSIONAL SPECIFICATION");

                String[][] specs = {
                        {"Name", safe(config.getName()), "Code", safe(config.getCode())},
                        {"Glass Type", safe(config.getGlassType()), "Shape", safe(config.getShape())},
                        {"Width (mm)", formatNum(config.getWidthMm()), "Height (mm)", formatNum(config.getHeightMm())},
                        {"Total Thickness (mm)", formatNum(config.getThicknessMm()), "Corner Radius (mm)", formatNum(config.getCornerRadiusMm())},
                        {"Edge Profile", safe(config.getEdgeType()), "Surface Treatment", safe(config.getSurfaceTreatment())},
                        {"Interlayer", safe(config.getInterlayerType()), "Spacer Cavity (mm)", formatNum(config.getSpacerThicknessMm())},
                        {"Computed Area (m2)", String.format("%.3f", areaM2), "Approx. Mass (kg)", String.format("%.2f", approxWeightKg)},
                        {"Status", safe(config.getStatus()), "Approved At", config.getApprovedAt() != null ? config.getApprovedAt().toString() : "Pending"}
                };

                for (String[] row : specs) {
                    cs.beginText();
                    cs.setFont(bold, 9);
                    cs.newLineAtOffset(margin, y);
                    cs.showText(ascii(row[0] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 9);
                    cs.newLineAtOffset(margin + 115, y);
                    cs.showText(ascii(row[1]));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(bold, 9);
                    cs.newLineAtOffset(margin + 260, y);
                    cs.showText(ascii(row[2] + ":"));
                    cs.endText();

                    cs.beginText();
                    cs.setFont(regular, 9);
                    cs.newLineAtOffset(margin + 375, y);
                    cs.showText(ascii(row[3]));
                    cs.endText();
                    y -= 15;
                }

                y -= 10;
                y = drawSectionHeading(cs, bold, margin, y, "2. ENGINEERING ELEVATION & CROSS-SECTION SCHEMATIC");

                // Draw Elevation box (left) and Layer Cross-Section (right)
                float boxTop = y - 8;
                float boxHeight = 130f;
                float boxBottom = boxTop - boxHeight;

                // Elevation frame
                double aspect = (heightMm > 0 && widthMm > 0) ? (widthMm / heightMm) : 0.75;
                float drawH = 100f;
                float drawW = (float) Math.max(45.0, Math.min(180.0, drawH * aspect));
                float elevX = margin + 40;
                float elevY = boxBottom + 18;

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

                // Cross-section diagram on right showing each layer cleanly without overlap
                float secX = margin + 290;
                List<Glass3dLayerDto> layers = config.getLayers();
                int layerCount = (layers != null && !layers.isEmpty()) ? layers.size() : 1;
                float totalSecW = 140f;
                double totalMm = (layers != null && !layers.isEmpty())
                        ? layers.stream().mapToDouble(l -> l.getThicknessMm() != null ? l.getThicknessMm().doubleValue() : 6.0).sum()
                        : Math.max(4.0, thicknessMm);
                if (totalMm <= 0) totalMm = 10.0;

                float curX = secX;
                for (int i = 0; i < layerCount; i++) {
                    Glass3dLayerDto l = (layers != null && !layers.isEmpty()) ? layers.get(i) : null;
                    String lType = l != null && l.getLayerType() != null ? l.getLayerType() : "GLASS";
                    double lMm = l != null && l.getThicknessMm() != null ? l.getThicknessMm().doubleValue() : totalMm;
                    float sliceW = Math.max(10f, (float) ((lMm / totalMm) * totalSecW));

                    if ("AIR_GAP".equalsIgnoreCase(lType) || "SPACER".equalsIgnoreCase(lType)) {
                        cs.setNonStrokingColor(new Color(241, 245, 249));
                        cs.addRect(curX, elevY, sliceW, drawH);
                        cs.fill();
                        // Draw top & bottom spacer caps
                        cs.setNonStrokingColor(new Color(71, 85, 105));
                        cs.addRect(curX, elevY, sliceW, 12);
                        cs.addRect(curX, elevY + drawH - 12, sliceW, 12);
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
                cs.showText(ascii("Cross-Section Stack: " + String.format("%.2f mm (%d layers)", totalMm, layerCount)));
                cs.endText();

                y = boxBottom - 16;

                // Layer Table
                y = drawSectionHeading(cs, bold, margin, y, "3. STRUCTURAL LAYER SCHEDULE");
                cs.setNonStrokingColor(new Color(15, 23, 42));
                cs.beginText();
                cs.setFont(bold, 9);
                cs.newLineAtOffset(margin, y);
                cs.showText("Seq   Layer Type        Glass / Material        Thickness (mm)   Color");
                cs.endText();
                y -= 14;

                if (layers != null && !layers.isEmpty()) {
                    for (Glass3dLayerDto layer : layers) {
                        if (y < 60) break;
                        String line = String.format(
                                "%-5s %-17s %-23s %-16s %s",
                                layer.getLayerSequence(),
                                safe(layer.getLayerType()),
                                safe(layer.getGlassType()),
                                formatNum(layer.getThicknessMm()),
                                safe(layer.getColorHex())
                        );
                        cs.beginText();
                        cs.setFont(mono, 8.5f);
                        cs.newLineAtOffset(margin, y);
                        cs.showText(ascii(line));
                        cs.endText();
                        y -= 13;
                    }
                } else {
                    cs.beginText();
                    cs.setFont(regular, 9);
                    cs.newLineAtOffset(margin, y);
                    cs.showText("Monolithic single-layer configuration.");
                    cs.endText();
                }

                // Footer
                cs.beginText();
                cs.setNonStrokingColor(new Color(100, 116, 139));
                cs.setFont(regular, 8);
                cs.newLineAtOffset(margin, 32);
                cs.showText("Generated by Glass 3D Studio ERP Engineering Module. Verify final tolerances prior to cutting.");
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
        cs.setFont(bold, 10.5f);
        cs.newLineAtOffset(x, y);
        cs.showText(ascii(title));
        cs.endText();

        cs.setStrokingColor(new Color(203, 213, 225));
        cs.setLineWidth(0.75f);
        cs.moveTo(x, y - 4);
        cs.lineTo(PDRectangle.A4.getWidth() - x, y - 4);
        cs.stroke();
        return y - 18;
    }

    /**
     * Synthesizes a valid glTF 2.0 binary (.glb) buffer representing a 3D glass prism of dimensions (w, h, t).
     */
    private byte[] buildValidBoxGlb(String name, float w, float h, float t, String colorHex, float transparency) {
        float hw = w / 2f;
        float hh = h / 2f;
        float ht = t / 2f;

        // 8 vertices of the glass prism
        float[] positions = {
                -hw, -hh,  ht,
                 hw, -hh,  ht,
                 hw,  hh,  ht,
                -hw,  hh,  ht,
                -hw, -hh, -ht,
                 hw, -hh, -ht,
                 hw,  hh, -ht,
                -hw,  hh, -ht
        };
        short[] indices = {
                0, 1, 2, 0, 2, 3, // front
                5, 4, 7, 5, 7, 6, // back
                4, 0, 3, 4, 3, 7, // left
                1, 5, 6, 1, 6, 2, // right
                3, 2, 6, 3, 6, 7, // top
                4, 5, 1, 4, 1, 0  // bottom
        };

        int posBytesLen = positions.length * 4;
        int idxBytesLen = indices.length * 2;
        int binLength = ((posBytesLen + idxBytesLen + 3) / 4) * 4;

        ByteBuffer binBuf = ByteBuffer.allocate(binLength).order(ByteOrder.LITTLE_ENDIAN);
        for (float v : positions) binBuf.putFloat(v);
        for (short s : indices) binBuf.putShort(s);
        byte[] binChunk = binBuf.array();

        double[] rgba = parseColorRgba(colorHex, transparency);

        Map<String, Object> gltf = new LinkedHashMap<>();
        gltf.put("asset", Map.of("version", "2.0", "generator", "Glass 3D Studio ERP"));
        gltf.put("scene", 0);
        gltf.put("scenes", List.of(Map.of("nodes", List.of(0))));
        gltf.put("nodes", List.of(Map.of("mesh", 0, "name", name)));
        gltf.put("materials", List.of(Map.of(
                "name", "GlassMaterial",
                "alphaMode", "BLEND",
                "doubleSided", true,
                "pbrMetallicRoughness", Map.of(
                        "baseColorFactor", rgba,
                        "metallicFactor", 0.05,
                        "roughnessFactor", 0.08
                )
        )));
        gltf.put("meshes", List.of(Map.of(
                "name", name,
                "primitives", List.of(Map.of(
                        "attributes", Map.of("POSITION", 0),
                        "indices", 1,
                        "material", 0
                ))
        )));
        gltf.put("buffers", List.of(Map.of("byteLength", binLength)));
        gltf.put("bufferViews", List.of(
                Map.of("buffer", 0, "byteOffset", 0, "byteLength", posBytesLen, "target", 34962),
                Map.of("buffer", 0, "byteOffset", posBytesLen, "byteLength", idxBytesLen, "target", 34963)
        ));
        gltf.put("accessors", List.of(
                Map.of(
                        "bufferView", 0,
                        "componentType", 5126,
                        "count", 8,
                        "type", "VEC3",
                        "min", List.of(-hw, -hh, -ht),
                        "max", List.of(hw, hh, ht)
                ),
                Map.of(
                        "bufferView", 1,
                        "componentType", 5123,
                        "count", indices.length,
                        "type", "SCALAR"
                )
        ));

        byte[] rawJson;
        try {
            rawJson = objectMapper.writeValueAsBytes(gltf);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to serialize glTF JSON chunk", e);
        }

        int paddedJsonLen = ((rawJson.length + 3) / 4) * 4;
        byte[] jsonChunk = new byte[paddedJsonLen];
        System.arraycopy(rawJson, 0, jsonChunk, 0, rawJson.length);
        for (int i = rawJson.length; i < paddedJsonLen; i++) {
            jsonChunk[i] = 0x20; // space padding per glTF 2.0 spec
        }

        int totalLen = 12 + 8 + paddedJsonLen + 8 + binLength;
        ByteBuffer glb = ByteBuffer.allocate(totalLen).order(ByteOrder.LITTLE_ENDIAN);
        glb.putInt(GLB_MAGIC);
        glb.putInt(GLB_VERSION);
        glb.putInt(totalLen);

        glb.putInt(paddedJsonLen);
        glb.putInt(CHUNK_TYPE_JSON);
        glb.put(jsonChunk);

        glb.putInt(binLength);
        glb.putInt(CHUNK_TYPE_BIN);
        glb.put(binChunk);
        return glb.array();
    }

    private double[] parseColorRgba(String hex, float transparency) {
        double r = 0.80, g = 0.91, b = 0.95;
        if (hex != null && hex.matches("^#[0-9a-fA-F]{6}$")) {
            r = Integer.parseInt(hex.substring(1, 3), 16) / 255.0;
            g = Integer.parseInt(hex.substring(3, 5), 16) / 255.0;
            b = Integer.parseInt(hex.substring(5, 7), 16) / 255.0;
        }
        double alpha = Math.max(0.2, Math.min(0.92, 1.0 - Math.max(0.1, Math.min(0.95, transparency)) * 0.55));
        return new double[]{r, g, b, alpha};
    }

    private float toPositiveFloat(BigDecimal val, float fallback) {
        return (val != null && val.floatValue() > 0f) ? val.floatValue() : fallback;
    }

    private void appendCsvRow(StringBuilder sb, String key, Object value) {
        sb.append(escapeCsv(key)).append(",").append(escapeCsv(value)).append("\n");
    }

    private String escapeCsv(Object value) {
        if (value == null) return "";
        String str = String.valueOf(value);
        // Prevent CSV formula injection in spreadsheet clients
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
