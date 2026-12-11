package com.project.modules.glass3dstudio.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.project.modules.glass3dstudio.application.dto.Glass3dConfigurationDto;
import com.project.modules.glass3dstudio.application.dto.Glass3dLayerDto;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.*;

/**
 * Parametric glTF 2.0 binary (.glb) geometry generator and engineering calculator for Glass 3D Studio.
 * Generates multi-layer 3D assemblies matching the frontend Three.js engine:
 * - Shapes: RECTANGULAR (with corner radius fillets), CIRCULAR, OVAL, and CUSTOM profiles
 *   (ARCH_TOP, TRAPEZOID, NOTCHED_SHOWER, L_CUTOUT, OCTAGON)
 * - True concentric curved cylindrical geometry (bendRadiusMm / arcAngleDeg)
 * - Multi-layer stacks: laminated glass + PVB/SGP/EVA interlayers, double/triple IGU cavities + hollow perimeter spacers
 * - Through-drilling holes validated against actual 2D profile boundaries
 * - Valid glTF 2.0 binary output with POSITION + NORMAL accessors, exact bounding boxes, and distinct PBR materials
 */
@Component
public class Glass3dGlbMeshBuilder {

    private static final int GLB_MAGIC = 0x46546C67; // "glTF"
    private static final int GLB_VERSION = 2;
    private static final int CHUNK_TYPE_JSON = 0x4E4F534A; // "JSON"
    private static final int CHUNK_TYPE_BIN = 0x004E4942;  // "BIN\0"

    public static final String ESTIMATE_DISCLAIMER =
            "PRELIMINARY ANALYTICAL ESTIMATE (NON-CERTIFIED): Thermal and optical values are simplified 1D analytical estimates "
                    + "for early design visualization only and are NOT certified to EN, ISO, or ASTM glazing standards.";

    private static final double SODA_LIME_DENSITY_KG_M3 = 2500.0;
    private static final double GLASS_LAMBDA_W_MK = 1.0;
    private static final double INTERLAYER_LAMBDA_W_MK = 0.20;
    private static final double R_SE = 0.04; // m2K/W exterior surface resistance
    private static final double R_SI = 0.13; // m2K/W interior surface resistance

    private final ObjectMapper objectMapper;

    public Glass3dGlbMeshBuilder(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public record DrillHoleSpec(String id, double xMm, double yMm, double diameterMm) {}

    public record ParsedCustomProps(
            String customShapePreset,
            double bendRadiusMm,
            double arcAngleDeg,
            double interlayerThicknessMm,
            String spacerMaterial,
            String gasFill,
            List<DrillHoleSpec> drillHoles
    ) {}

    public record ResolvedLayer(
            int sequence,
            String layerType,
            String glassType,
            String interlayerType,
            String spacerMaterial,
            String gasFill,
            double thicknessMm,
            String colorHex,
            double transparency,
            String label
    ) {}

    public record PositionedLayer(ResolvedLayer layer, double zCenterM, double zMinM, double zMaxM) {}

    public record EngineeringMetrics(
            double areaM2,
            double perimeterM,
            double glassThicknessMm,
            double totalThicknessMm,
            double estimatedWeightKg,
            double uValueWm2K,
            double visibleTransmittancePct,
            double reflectancePct,
            double shgc,
            int validDrillHoleCount,
            boolean curved,
            String disclaimer
    ) {}

    private static final class MeshGeometry {
        final String name;
        final String layerType;
        final float[] positions;
        final float[] normals;
        final int[] indices;
        final double[] baseColorRgba;
        final double metallicFactor;
        final double roughnessFactor;
        final String alphaMode;
        final Map<String, Object> extras;

        MeshGeometry(
                String name,
                String layerType,
                float[] positions,
                float[] normals,
                int[] indices,
                double[] baseColorRgba,
                double metallicFactor,
                double roughnessFactor,
                String alphaMode,
                Map<String, Object> extras
        ) {
            this.name = name;
            this.layerType = layerType;
            this.positions = positions;
            this.normals = normals;
            this.indices = indices;
            this.baseColorRgba = baseColorRgba;
            this.metallicFactor = metallicFactor;
            this.roughnessFactor = roughnessFactor;
            this.alphaMode = alphaMode;
            this.extras = extras;
        }
    }

    /**
     * Generates a valid glTF 2.0 binary (.glb) assembly representing the full glass configuration.
     */
    public byte[] buildConfigurationGlb(Glass3dConfigurationDto config) {
        double wMm = toPositiveDouble(config.getWidthMm(), 1000.0);
        double hMm = toPositiveDouble(config.getHeightMm(), 1500.0);
        double wM = wMm * 0.001;
        double hM = hMm * 0.001;
        double cornerRadiusM = Math.max(0.0, toNonNegativeDouble(config.getCornerRadiusMm(), 0.0) * 0.001);
        String shape = normalizeShape(config.getShape());
        String glassType = config.getGlassType() != null ? config.getGlassType().toUpperCase(Locale.ROOT) : "TEMPERED";

        ParsedCustomProps custom = parseCustomProperties(config.getCustomProperties(), glassType);
        List<ResolvedLayer> layers = resolveLayers(config, custom);
        List<PositionedLayer> positioned = computeLayerLayout(layers);

        boolean isCurved = "CURVED".equals(glassType) || custom.arcAngleDeg() >= 10.0;
        validateCurvedInputs(isCurved, custom, layers);
        double arcDeg = isCurved ? custom.arcAngleDeg() : 0.0;
        double bendRadiusM = custom.bendRadiusMm() * 0.001;

        List<double[]> outerContour = buildOuterContour(shape, custom.customShapePreset(), wM, hM, cornerRadiusM);
        List<List<double[]>> validHoles = new ArrayList<>();
        if (!isCurved) {
            for (DrillHoleSpec hole : custom.drillHoles()) {
                double cx = hole.xMm() * 0.001;
                double cy = hole.yMm() * 0.001;
                double r = Math.max(0.002, (hole.diameterMm() * 0.001) / 2.0);
                if (isDrillHoleInsideProfile(shape, custom.customShapePreset(), wM, hM, cornerRadiusM, cx, cy, r)) {
                    validHoles.add(buildCircleContour(cx, cy, r, 24, true)); // clockwise for hole
                }
            }
        }

        List<MeshGeometry> meshes = new ArrayList<>();
        String baseName = config.getCode() != null && !config.getCode().isBlank() ? config.getCode() : "GlassPanel";

        for (PositionedLayer pl : positioned) {
            ResolvedLayer layer = pl.layer();
            String lType = layer.layerType();
            double tM = Math.max(0.0005, layer.thicknessMm() * 0.001);

            if ("AIR_GAP".equals(lType) || "SPACER".equals(lType)) {
                double spacerInset = Math.min(0.014, Math.min(wM, hM) * 0.08);
                double spacerBarW = Math.min(0.012, Math.min(wM, hM) * 0.06);
                double[] spacerRgba = spacerColorRgba(layer.spacerMaterial());
                double spacerMetal = "WARM_EDGE".equalsIgnoreCase(layer.spacerMaterial()) ? 0.15 : 0.82;
                double spacerRough = "WARM_EDGE".equalsIgnoreCase(layer.spacerMaterial()) ? 0.55 : 0.25;

                if (isCurved) {
                    MeshGeometry curvedSpacer = buildCurvedSpacerFrame(
                            baseName + "_L" + layer.sequence() + "_Spacer",
                            wM, hM, tM, pl.zCenterM(), bendRadiusM, arcDeg, spacerInset, spacerBarW,
                            spacerRgba, spacerMetal, spacerRough, layer
                    );
                    meshes.add(curvedSpacer);

                    // Translucent gas cavity shell
                    MeshGeometry curvedCavity = buildCurvedShell(
                            baseName + "_L" + layer.sequence() + "_Cavity_" + layer.gasFill(),
                            "AIR_GAP",
                            Math.max(0.05, wM - 2 * (spacerInset + spacerBarW)),
                            Math.max(0.05, hM - 2 * (spacerInset + spacerBarW)),
                            Math.max(0.001, tM * 0.92),
                            pl.zCenterM(),
                            bendRadiusM,
                            arcDeg * Math.max(0.2, (wM - 2 * (spacerInset + spacerBarW)) / Math.max(0.05, wM)),
                            gasCavityRgba(layer.gasFill()),
                            0.0,
                            0.1,
                            "BLEND",
                            layer
                    );
                    meshes.add(curvedCavity);
                } else {
                    List<double[]> spacerOuter = insetPolygon(outerContour, spacerInset);
                    List<double[]> spacerInner = insetPolygon(outerContour, spacerInset + spacerBarW);
                    if (spacerOuter.size() >= 3 && spacerInner.size() >= 3) {
                        List<double[]> innerHoleCw = ensureWinding(spacerInner, false); // CW hole
                        meshes.add(buildExtrudedMesh(
                                baseName + "_L" + layer.sequence() + "_Spacer",
                                "SPACER",
                                ensureWinding(spacerOuter, true),
                                List.of(innerHoleCw),
                                pl.zMinM(),
                                pl.zMaxM(),
                                spacerRgba,
                                spacerMetal,
                                spacerRough,
                                "OPAQUE",
                                layer
                        ));
                        // Translucent cavity volume inside spacer frame
                        meshes.add(buildExtrudedMesh(
                                baseName + "_L" + layer.sequence() + "_Cavity_" + layer.gasFill(),
                                "AIR_GAP",
                                ensureWinding(spacerInner, true),
                                List.of(),
                                pl.zMinM() + tM * 0.04,
                                pl.zMaxM() - tM * 0.04,
                                gasCavityRgba(layer.gasFill()),
                                0.0,
                                0.1,
                                "BLEND",
                                layer
                        ));
                    }
                }
            } else if ("INTERLAYER".equals(lType)) {
                double[] rgba = parseColorRgba(
                        layer.colorHex() != null ? layer.colorHex() : "#e6eff7",
                        layer.transparency(),
                        0.45
                );
                if (isCurved) {
                    meshes.add(buildCurvedShell(
                            baseName + "_L" + layer.sequence() + "_Interlayer_" + layer.interlayerType(),
                            "INTERLAYER",
                            wM * 0.996, hM * 0.996, tM, pl.zCenterM(), bendRadiusM, arcDeg,
                            rgba, 0.02, 0.28, "BLEND", layer
                    ));
                } else {
                    meshes.add(buildExtrudedMesh(
                            baseName + "_L" + layer.sequence() + "_Interlayer_" + layer.interlayerType(),
                            "INTERLAYER",
                            outerContour,
                            validHoles,
                            pl.zMinM(),
                            pl.zMaxM(),
                            rgba,
                            0.02,
                            0.28,
                            "BLEND",
                            layer
                    ));
                }
            } else {
                // GLASS or COATING pane
                String paneType = layer.glassType() != null ? layer.glassType() : glassType;
                double[] rgba = glassPaneRgba(paneType, layer.colorHex(), layer.transparency());
                double metal = "REFLECTIVE".equalsIgnoreCase(paneType) ? 0.35
                        : "LOW_E".equalsIgnoreCase(paneType) ? 0.12 : 0.04;
                double rough = "FROSTED".equalsIgnoreCase(paneType) ? 0.62
                        : "REFLECTIVE".equalsIgnoreCase(paneType) ? 0.04 : 0.07;

                if (isCurved) {
                    meshes.add(buildCurvedShell(
                            baseName + "_L" + layer.sequence() + "_" + paneType,
                            "GLASS",
                            wM, hM, tM, pl.zCenterM(), bendRadiusM, arcDeg,
                            rgba, metal, rough, "BLEND", layer
                    ));
                } else {
                    meshes.add(buildExtrudedMesh(
                            baseName + "_L" + layer.sequence() + "_" + paneType,
                            "GLASS",
                            outerContour,
                            validHoles,
                            pl.zMinM(),
                            pl.zMaxM(),
                            rgba,
                            metal,
                            rough,
                            "BLEND",
                            layer
                    ));
                }
            }
        }

        EngineeringMetrics metrics = computeMetrics(config);
        return assembleGlb(baseName, shape, custom, metrics, meshes);
    }

    /**
     * Computes exact geometric & nominal mass figures plus non-certified preliminary analytical
     * thermal/optical estimates consistent with the frontend engineering engine.
     */
    public EngineeringMetrics computeMetrics(Glass3dConfigurationDto config) {
        double wMm = toPositiveDouble(config.getWidthMm(), 1000.0);
        double hMm = toPositiveDouble(config.getHeightMm(), 1500.0);
        double wM = wMm * 0.001;
        double hM = hMm * 0.001;
        double cornerRadiusM = Math.max(0.0, toNonNegativeDouble(config.getCornerRadiusMm(), 0.0) * 0.001);
        String shape = normalizeShape(config.getShape());
        String glassType = config.getGlassType() != null ? config.getGlassType().toUpperCase(Locale.ROOT) : "TEMPERED";

        ParsedCustomProps custom = parseCustomProperties(config.getCustomProperties(), glassType);
        List<ResolvedLayer> layers = resolveLayers(config, custom);
        boolean isCurved = "CURVED".equals(glassType) || custom.arcAngleDeg() >= 10.0;
        validateCurvedInputs(isCurved, custom, layers);

        // 1. Exact geometric surface area (m2)
        double rawArea = computeRawShapeAreaM2(shape, custom.customShapePreset(), wM, hM, cornerRadiusM);
        int validHoles = 0;
        double holeArea = 0.0;
        if (!isCurved) {
            for (DrillHoleSpec hole : custom.drillHoles()) {
                double cx = hole.xMm() * 0.001;
                double cy = hole.yMm() * 0.001;
                double r = Math.max(0.002, (hole.diameterMm() * 0.001) / 2.0);
                if (isDrillHoleInsideProfile(shape, custom.customShapePreset(), wM, hM, cornerRadiusM, cx, cy, r)) {
                    validHoles++;
                    holeArea += Math.PI * r * r;
                }
            }
        }
        double areaM2 = Math.max(0.001, rawArea - holeArea);
        if (isCurved) {
            double arcRad = Math.toRadians(custom.arcAngleDeg());
            double midRadiusM = Math.max(custom.bendRadiusMm() * 0.001, wM / arcRad);
            areaM2 *= (midRadiusM * arcRad) / wM;
        }

        // 2. Exact perimeter (m)
        double perimeterM = computeShapePerimeterM(shape, custom.customShapePreset(), wM, hM, cornerRadiusM);

        // 3. Exact stack thickness & nominal multi-layer mass (kg)
        double glassThicknessMm = 0.0;
        double totalThicknessMm = 0.0;
        double totalMassKg = 0.0;
        int cavityCount = 0;
        boolean hasLowE = "LOW_E".equals(glassType) || "LOW_E".equalsIgnoreCase(config.getSurfaceTreatment());

        double rTotal = R_SE + R_SI;
        int glassPaneCount = 0;
        double opticalTransmittance = 1.0;

        for (ResolvedLayer layer : layers) {
            totalThicknessMm += layer.thicknessMm();
            if ("GLASS".equals(layer.layerType())) {
                glassPaneCount++;
                glassThicknessMm += layer.thicknessMm();
                totalMassKg += areaM2 * (layer.thicknessMm() * 0.001) * SODA_LIME_DENSITY_KG_M3;
                rTotal += (layer.thicknessMm() * 0.001) / GLASS_LAMBDA_W_MK;

                String lt = layer.glassType() != null ? layer.glassType().toUpperCase(Locale.ROOT) : glassType;
                if ("LOW_E".equals(lt)) hasLowE = true;
                double paneAlpha = absorptionCoeffPerM(lt);
                double paneT = 0.92 * Math.exp(-paneAlpha * (layer.thicknessMm() * 0.001));
                opticalTransmittance *= paneT;
            } else if ("INTERLAYER".equals(layer.layerType())) {
                double density = interlayerDensity(layer.interlayerType());
                totalMassKg += areaM2 * (layer.thicknessMm() * 0.001) * density;
                rTotal += (layer.thicknessMm() * 0.001) / INTERLAYER_LAMBDA_W_MK;
                opticalTransmittance *= 0.985;
            } else if ("AIR_GAP".equals(layer.layerType()) || "SPACER".equals(layer.layerType())) {
                cavityCount++;
                double linearDensity = spacerLinearDensityKgPerM(layer.spacerMaterial());
                totalMassKg += perimeterM * linearDensity;
                rTotal += computeCavityThermalResistance(layer.thicknessMm(), layer.gasFill(), hasLowE);
            }
        }

        // 4. Preliminary analytical thermal/optical estimates (non-certified)
        double uValue = round2(1.0 / Math.max(0.12, rTotal));
        double vtPct = round1(Math.max(8.0, Math.min(92.0, opticalTransmittance * 100.0)));
        double baseReflectance = "REFLECTIVE".equals(glassType) ? 34.0
                : hasLowE ? 13.0
                : "TINTED".equals(glassType) ? 6.5 : 8.0;
        double reflPct = round1(Math.min(55.0, baseReflectance + Math.max(0, glassPaneCount - 1) * 4.0));
        double shgc = round2(Math.max(0.18, Math.min(0.88,
                (vtPct / 100.0) * (hasLowE ? 0.68 : "REFLECTIVE".equals(glassType) ? 0.72 : 0.88)
                        - cavityCount * 0.04)));

        return new EngineeringMetrics(
                round3(areaM2),
                round3(perimeterM),
                round2(glassThicknessMm),
                round2(totalThicknessMm),
                round2(totalMassKg),
                uValue,
                vtPct,
                reflPct,
                shgc,
                validHoles,
                isCurved,
                ESTIMATE_DISCLAIMER
        );
    }

    public List<ResolvedLayer> resolveLayers(Glass3dConfigurationDto config, ParsedCustomProps custom) {
        String glassType = config.getGlassType() != null ? config.getGlassType().toUpperCase(Locale.ROOT) : "TEMPERED";
        String colorHex = config.getColorHex() != null ? config.getColorHex() : "#d4eef7";
        double transparency = config.getTransparency() != null ? config.getTransparency().doubleValue() : 0.88;

        if (config.getLayers() != null && !config.getLayers().isEmpty()) {
            List<Glass3dLayerDto> sorted = new ArrayList<>(config.getLayers());
            sorted.sort(Comparator.comparingInt(l -> l.getLayerSequence() != null ? l.getLayerSequence() : 0));
            List<ResolvedLayer> out = new ArrayList<>();
            int seq = 1;
            for (Glass3dLayerDto dto : sorted) {
                String lType = dto.getLayerType() != null ? dto.getLayerType().toUpperCase(Locale.ROOT) : "GLASS";
                if (dto.getThicknessMm() == null || !Double.isFinite(dto.getThicknessMm().doubleValue())
                        || dto.getThicknessMm().doubleValue() <= 0.0) {
                    throw new IllegalArgumentException("Every configured layer must have a finite positive thickness.");
                }
                double t = dto.getThicknessMm().doubleValue();
                String propsJson = dto.getProperties();
                String interlayer = config.getInterlayerType() != null ? config.getInterlayerType() : "PVB";
                String spacerMat = custom.spacerMaterial();
                String gas = custom.gasFill();
                if (propsJson != null && !propsJson.isBlank()) {
                    try {
                        JsonNode node = objectMapper.readTree(propsJson);
                        if (node.hasNonNull("interlayerType")) interlayer = node.get("interlayerType").asText();
                        if (node.hasNonNull("spacerMaterial")) spacerMat = node.get("spacerMaterial").asText();
                        if (node.hasNonNull("gasFill")) gas = node.get("gasFill").asText();
                    } catch (Exception ignored) {
                        // ignore malformed layer properties
                    }
                }
                out.add(new ResolvedLayer(
                        dto.getLayerSequence() != null ? dto.getLayerSequence() : seq,
                        lType,
                        dto.getGlassType() != null ? dto.getGlassType().toUpperCase(Locale.ROOT) : glassType,
                        interlayer,
                        spacerMat,
                        gas,
                        t,
                        dto.getColorHex() != null ? dto.getColorHex() : colorHex,
                        dto.getTransparency() != null ? dto.getTransparency().doubleValue() : transparency,
                        lType + " " + seq
                ));
                seq++;
            }
            return out;
        }

        double thicknessMm = toPositiveDouble(config.getThicknessMm(), 10.0);
        double spacerMm = toPositiveDouble(config.getSpacerThicknessMm(), 12.0);
        String interlayerType = config.getInterlayerType() != null && !"NONE".equalsIgnoreCase(config.getInterlayerType())
                ? config.getInterlayerType().toUpperCase(Locale.ROOT)
                : "PVB";

        if ("LAMINATED".equals(glassType)) {
            double interlayerT = custom.interlayerThicknessMm() > 0 ? custom.interlayerThicknessMm() : 1.52;
            double paneT = round2((thicknessMm - interlayerT) / 2.0);
            if (paneT <= 0.0) {
                throw new IllegalArgumentException("Laminated solid stack thickness must exceed its interlayer thickness.");
            }
            return List.of(
                    new ResolvedLayer(1, "GLASS", "TEMPERED", null, null, null, paneT, colorHex, transparency, "Outer Glass Lite"),
                    new ResolvedLayer(2, "INTERLAYER", null, interlayerType, null, null, interlayerT, "#e6eff7", 0.65, interlayerType + " Interlayer"),
                    new ResolvedLayer(3, "GLASS", "TEMPERED", null, null, null, paneT, colorHex, transparency, "Inner Glass Lite")
            );
        }

        if ("DOUBLE_GLAZED".equals(glassType) || "IGU".equals(glassType)) {
            double paneT = round2(thicknessMm / 2.0);
            return List.of(
                    new ResolvedLayer(1, "GLASS", "LOW_E", null, null, null, paneT, colorHex, transparency, "Outer Glass Lite"),
                    new ResolvedLayer(2, "AIR_GAP", null, null, custom.spacerMaterial(), custom.gasFill(), spacerMm, "#94a3b8", 0.12, custom.gasFill() + " Cavity"),
                    new ResolvedLayer(3, "GLASS", "CLEAR_FLOAT", null, null, null, paneT, "#d8edf5", 0.89, "Inner Glass Lite")
            );
        }

        if ("TRIPLE_GLAZED".equals(glassType)) {
            double paneT = round2(thicknessMm / 3.0);
            return List.of(
                    new ResolvedLayer(1, "GLASS", "LOW_E", null, null, null, paneT, colorHex, transparency, "Outer Lite"),
                    new ResolvedLayer(2, "AIR_GAP", null, null, custom.spacerMaterial(), custom.gasFill(), spacerMm, "#94a3b8", 0.12, "Outer Cavity"),
                    new ResolvedLayer(3, "GLASS", "CLEAR_FLOAT", null, null, null, paneT, "#d8edf5", 0.89, "Center Lite"),
                    new ResolvedLayer(4, "AIR_GAP", null, null, custom.spacerMaterial(), custom.gasFill(), spacerMm, "#94a3b8", 0.12, "Inner Cavity"),
                    new ResolvedLayer(5, "GLASS", "LOW_E", null, null, null, paneT, colorHex, transparency, "Inner Lite")
            );
        }

        return List.of(
                new ResolvedLayer(1, "GLASS", glassType, null, null, null, thicknessMm, colorHex, transparency, "Monolithic Glass Lite")
        );
    }

    private void validateCurvedInputs(boolean curved, ParsedCustomProps custom, List<ResolvedLayer> layers) {
        if (!curved) return;
        if (!Double.isFinite(custom.bendRadiusMm()) || custom.bendRadiusMm() <= 0.0) {
            throw new IllegalArgumentException("Curved glass bend radius must be a finite positive value in millimeters.");
        }
        if (!Double.isFinite(custom.arcAngleDeg()) || custom.arcAngleDeg() < 10.0 || custom.arcAngleDeg() > 150.0) {
            throw new IllegalArgumentException("Curved glass arc angle must be between 10 and 150 degrees.");
        }
        double maximumLayerThicknessMm = layers.stream().mapToDouble(ResolvedLayer::thicknessMm).max().orElse(0.0);
        if (custom.bendRadiusMm() <= maximumLayerThicknessMm / 2.0) {
            throw new IllegalArgumentException("Curved glass bend radius must exceed half of every layer thickness.");
        }
    }

    public List<PositionedLayer> computeLayerLayout(List<ResolvedLayer> layers) {
        if (layers.stream().anyMatch(l -> !Double.isFinite(l.thicknessMm()) || l.thicknessMm() <= 0.0)) {
            throw new IllegalArgumentException("Every configured layer must have a finite positive thickness.");
        }
        double totalM = layers.stream().mapToDouble(l -> l.thicknessMm() * 0.001).sum();
        double cursorZ = -totalM / 2.0;
        List<PositionedLayer> out = new ArrayList<>();
        for (ResolvedLayer l : layers) {
            double tM = l.thicknessMm() * 0.001;
            double zMin = cursorZ;
            double zMax = cursorZ + tM;
            double zCenter = cursorZ + tM / 2.0;
            out.add(new PositionedLayer(l, zCenter, zMin, zMax));
            cursorZ = zMax;
        }
        return out;
    }

    public ParsedCustomProps parseCustomProperties(String customJson, String glassType) {
        String preset = "ARCH_TOP";
        double bendRadiusMm = 1600.0;
        double arcAngleDeg = "CURVED".equalsIgnoreCase(glassType) ? 32.0 : 0.0;
        double interlayerThicknessMm = 1.52;
        String spacerMaterial = "WARM_EDGE";
        String gasFill = "ARGON";
        List<DrillHoleSpec> holes = new ArrayList<>();

        if (customJson != null && !customJson.isBlank()) {
            try {
                JsonNode root = objectMapper.readTree(customJson);
                if (root != null && root.isObject()) {
                    if (root.hasNonNull("customShapePreset")) preset = root.get("customShapePreset").asText().toUpperCase(Locale.ROOT);
                    if (root.hasNonNull("bendRadiusMm")) bendRadiusMm = root.get("bendRadiusMm").asDouble(1600.0);
                    if (root.hasNonNull("arcAngleDeg")) arcAngleDeg = root.get("arcAngleDeg").asDouble(arcAngleDeg);
                    if (root.hasNonNull("interlayerThicknessMm")) interlayerThicknessMm = root.get("interlayerThicknessMm").asDouble(1.52);
                    if (root.hasNonNull("spacerMaterial")) spacerMaterial = root.get("spacerMaterial").asText().toUpperCase(Locale.ROOT);
                    if (root.hasNonNull("gasFill")) gasFill = root.get("gasFill").asText().toUpperCase(Locale.ROOT);
                    if (root.has("drillHoles") && root.get("drillHoles").isArray()) {
                        int idx = 1;
                        for (JsonNode h : root.get("drillHoles")) {
                            if (h.isObject()) {
                                String id = h.hasNonNull("id") ? h.get("id").asText() : ("H" + idx);
                                double x = h.hasNonNull("xMm") ? h.get("xMm").asDouble(0.0) : 0.0;
                                double y = h.hasNonNull("yMm") ? h.get("yMm").asDouble(0.0) : 0.0;
                                double d = h.hasNonNull("diameterMm") ? h.get("diameterMm").asDouble(20.0) : 20.0;
                                if (d >= 4.0 && d <= 300.0) {
                                    holes.add(new DrillHoleSpec(id, x, y, d));
                                }
                                idx++;
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
                // Fall back to safe defaults
            }
        }

        return new ParsedCustomProps(preset, bendRadiusMm, arcAngleDeg, interlayerThicknessMm, spacerMaterial, gasFill, holes);
    }

    // ==================== 2D PROFILE & CONTAINMENT ====================

    private List<double[]> buildOuterContour(String shape, String preset, double wM, double hM, double cornerRadiusM) {
        double hw = wM / 2.0;
        double hh = hM / 2.0;

        if ("CIRCULAR".equals(shape)) {
            double r = Math.min(hw, hh);
            return buildCircleContour(0.0, 0.0, r, 64, false);
        }

        if ("OVAL".equals(shape)) {
            List<double[]> pts = new ArrayList<>(64);
            for (int i = 0; i < 64; i++) {
                double a = (2.0 * Math.PI * i) / 64.0;
                pts.add(new double[]{hw * Math.cos(a), hh * Math.sin(a)});
            }
            return pts;
        }

        if ("CUSTOM".equals(shape)) {
            return switch (preset != null ? preset : "ARCH_TOP") {
                case "TRAPEZOID" -> {
                    double topHalf = hw * 0.72;
                    yield List.of(
                            new double[]{-hw, -hh},
                            new double[]{hw, -hh},
                            new double[]{topHalf, hh},
                            new double[]{-topHalf, hh}
                    );
                }
                case "NOTCHED_SHOWER" -> {
                    double notchW = wM * 0.14;
                    double notchH = hM * 0.18;
                    yield List.of(
                            new double[]{-hw, -hh},
                            new double[]{hw, -hh},
                            new double[]{hw, hh - notchH},
                            new double[]{hw - notchW, hh - notchH},
                            new double[]{hw - notchW, hh},
                            new double[]{-hw, hh}
                    );
                }
                case "L_CUTOUT" -> {
                    double cutW = wM * 0.35;
                    double cutH = hM * 0.35;
                    yield List.of(
                            new double[]{-hw, -hh},
                            new double[]{hw, -hh},
                            new double[]{hw, hh - cutH},
                            new double[]{hw - cutW, hh - cutH},
                            new double[]{hw - cutW, hh},
                            new double[]{-hw, hh}
                    );
                }
                case "OCTAGON" -> {
                    double c = Math.min(wM, hM) * 0.22;
                    yield List.of(
                            new double[]{-hw + c, -hh},
                            new double[]{hw - c, -hh},
                            new double[]{hw, -hh + c},
                            new double[]{hw, hh - c},
                            new double[]{hw - c, hh},
                            new double[]{-hw + c, hh},
                            new double[]{-hw, hh - c},
                            new double[]{-hw, -hh + c}
                    );
                }
                default -> { // ARCH_TOP (elliptical arch bounded strictly within [-hw, hw] x [-hh, hh])
                    double archR = Math.min(hw, hM * 0.45);
                    double springY = hh - archR;
                    List<double[]> pts = new ArrayList<>();
                    pts.add(new double[]{-hw, -hh});
                    pts.add(new double[]{hw, -hh});
                    int segs = 36;
                    for (int i = 0; i <= segs; i++) {
                        double a = (Math.PI * i) / segs;
                        pts.add(new double[]{hw * Math.cos(a), springY + archR * Math.sin(a)});
                    }
                    yield pts;
                }
            };
        }

        // RECTANGULAR (with optional rounded corners)
        double r = Math.min(Math.max(0.0, cornerRadiusM), Math.min(hw, hh) * 0.48);
        if (r > 0.0005) {
            List<double[]> pts = new ArrayList<>();
            int cornerSegs = 8;
            // Bottom-right corner (-pi/2 to 0)
            appendArc(pts, hw - r, -hh + r, r, -Math.PI / 2.0, 0.0, cornerSegs);
            // Top-right corner (0 to pi/2)
            appendArc(pts, hw - r, hh - r, r, 0.0, Math.PI / 2.0, cornerSegs);
            // Top-left corner (pi/2 to pi)
            appendArc(pts, -hw + r, hh - r, r, Math.PI / 2.0, Math.PI, cornerSegs);
            // Bottom-left corner (pi to 3pi/2)
            appendArc(pts, -hw + r, -hh + r, r, Math.PI, 1.5 * Math.PI, cornerSegs);
            return pts;
        }

        return List.of(
                new double[]{-hw, -hh},
                new double[]{hw, -hh},
                new double[]{hw, hh},
                new double[]{-hw, hh}
        );
    }

    private void appendArc(List<double[]> pts, double cx, double cy, double r, double startAngle, double endAngle, int segments) {
        for (int i = 0; i <= segments; i++) {
            double a = startAngle + (endAngle - startAngle) * ((double) i / segments);
            double x = cx + r * Math.cos(a);
            double y = cy + r * Math.sin(a);
            if (!pts.isEmpty()) {
                double[] prev = pts.get(pts.size() - 1);
                if (Math.hypot(x - prev[0], y - prev[1]) < 1e-6) continue;
            }
            pts.add(new double[]{x, y});
        }
    }

    private List<double[]> buildCircleContour(double cx, double cy, double r, int segments, boolean clockwise) {
        List<double[]> pts = new ArrayList<>(segments);
        for (int i = 0; i < segments; i++) {
            double a = (2.0 * Math.PI * i) / segments;
            if (clockwise) a = -a;
            pts.add(new double[]{cx + r * Math.cos(a), cy + r * Math.sin(a)});
        }
        return pts;
    }

    public static boolean isDrillHoleInsideProfile(
            String shape,
            String preset,
            double wM,
            double hM,
            double cornerRadiusM,
            double cx,
            double cy,
            double r
    ) {
        double hw = wM / 2.0;
        double hh = hM / 2.0;
        double margin = Math.max(0.008, r * 0.15);
        double effR = r + margin;

        if (Math.abs(cx) + effR > hw || Math.abs(cy) + effR > hh) {
            return false;
        }

        if ("CIRCULAR".equals(shape)) {
            double radius = Math.min(hw, hh);
            return Math.hypot(cx, cy) + effR <= radius;
        }

        if ("OVAL".equals(shape)) {
            // Check 12 points around expanded hole perimeter against ellipse equation
            for (int i = 0; i < 12; i++) {
                double a = (2.0 * Math.PI * i) / 12.0;
                double px = cx + effR * Math.cos(a);
                double py = cy + effR * Math.sin(a);
                double val = (px * px) / (hw * hw) + (py * py) / (hh * hh);
                if (val > 1.0) return false;
            }
            return true;
        }

        if ("CUSTOM".equals(shape)) {
            String p = preset != null ? preset : "ARCH_TOP";
            if ("ARCH_TOP".equals(p)) {
                double archR = Math.min(hw, hM * 0.45);
                double springY = hh - archR;
                for (int i = 0; i < 12; i++) {
                    double a = (2.0 * Math.PI * i) / 12.0;
                    double px = cx + effR * Math.cos(a);
                    double py = cy + effR * Math.sin(a);
                    if (py > springY) {
                        double dy = py - springY;
                        if ((px * px) / (hw * hw) + (dy * dy) / (archR * archR) > 1.0) return false;
                    }
                }
                return true;
            }
            if ("TRAPEZOID".equals(p)) {
                double topHalf = hw * 0.72;
                for (int i = 0; i < 12; i++) {
                    double a = (2.0 * Math.PI * i) / 12.0;
                    double px = cx + effR * Math.cos(a);
                    double py = cy + effR * Math.sin(a);
                    double t = (py + hh) / Math.max(1e-6, hM);
                    double allowedHalf = hw + (topHalf - hw) * t;
                    if (Math.abs(px) > allowedHalf) return false;
                }
                return true;
            }
            if ("NOTCHED_SHOWER".equals(p)) {
                double notchW = wM * 0.14;
                double notchH = hM * 0.18;
                return !(cx + effR > hw - notchW && cy + effR > hh - notchH);
            }
            if ("L_CUTOUT".equals(p)) {
                double cutW = wM * 0.35;
                double cutH = hM * 0.35;
                return !(cx + effR > hw - cutW && cy + effR > hh - cutH);
            }
            if ("OCTAGON".equals(p)) {
                double c = Math.min(wM, hM) * 0.22;
                double limit = hw + hh - c;
                for (int i = 0; i < 12; i++) {
                    double a = (2.0 * Math.PI * i) / 12.0;
                    double px = cx + effR * Math.cos(a);
                    double py = cy + effR * Math.sin(a);
                    if (Math.abs(px) + Math.abs(py) > limit) return false;
                }
                return true;
            }
        }

        // RECTANGULAR corner radius check
        double cr = Math.min(Math.max(0.0, cornerRadiusM), Math.min(hw, hh) * 0.48);
        if (cr > 0.001) {
            double ax = Math.abs(cx);
            double ay = Math.abs(cy);
            if (ax > hw - cr && ay > hh - cr) {
                double dx = ax - (hw - cr);
                double dy = ay - (hh - cr);
                return Math.hypot(dx, dy) + effR <= cr;
            }
        }
        return true;
    }

    private List<double[]> insetPolygon(List<double[]> poly, double inset) {
        if (poly.size() < 3) return List.of();
        double cx = 0, cy = 0;
        double minX = Double.POSITIVE_INFINITY, maxX = Double.NEGATIVE_INFINITY;
        double minY = Double.POSITIVE_INFINITY, maxY = Double.NEGATIVE_INFINITY;
        for (double[] p : poly) {
            cx += p[0];
            cy += p[1];
            minX = Math.min(minX, p[0]);
            maxX = Math.max(maxX, p[0]);
            minY = Math.min(minY, p[1]);
            maxY = Math.max(maxY, p[1]);
        }
        cx /= poly.size();
        cy /= poly.size();
        double halfW = Math.max(1e-4, (maxX - minX) / 2.0);
        double halfH = Math.max(1e-4, (maxY - minY) / 2.0);
        double sx = Math.max(0.15, (halfW - inset) / halfW);
        double sy = Math.max(0.15, (halfH - inset) / halfH);

        List<double[]> out = new ArrayList<>(poly.size());
        for (double[] p : poly) {
            out.add(new double[]{cx + (p[0] - cx) * sx, cy + (p[1] - cy) * sy});
        }
        return out;
    }

    // ==================== POLYGON-WITH-HOLES EXTRUSION ====================

    private MeshGeometry buildExtrudedMesh(
            String name,
            String layerType,
            List<double[]> outerRaw,
            List<List<double[]>> holesRaw,
            double zMin,
            double zMax,
            double[] rgba,
            double metallic,
            double roughness,
            String alphaMode,
            ResolvedLayer layer
    ) {
        List<double[]> outer = ensureWinding(outerRaw, true);
        List<List<double[]>> holes = new ArrayList<>();
        for (List<double[]> h : holesRaw) {
            holes.add(ensureWinding(h, false));
        }

        // Bridge holes into outer polygon for 2D cap triangulation
        List<double[]> mergedPoly = mergeHolesIntoPolygon(outer, holes);
        List<int[]> capTris = earClipTriangulate(mergedPoly);

        List<Float> pos = new ArrayList<>();
        List<Float> norm = new ArrayList<>();
        List<Integer> idx = new ArrayList<>();

        // 1. Front cap (z = zMax, normal +Z)
        int frontBase = pos.size() / 3;
        for (double[] p : mergedPoly) {
            pos.add((float) p[0]);
            pos.add((float) p[1]);
            pos.add((float) zMax);
            norm.add(0f);
            norm.add(0f);
            norm.add(1f);
        }
        for (int[] tri : capTris) {
            idx.add(frontBase + tri[0]);
            idx.add(frontBase + tri[1]);
            idx.add(frontBase + tri[2]);
        }

        // 2. Back cap (z = zMin, normal -Z, reversed winding)
        int backBase = pos.size() / 3;
        for (double[] p : mergedPoly) {
            pos.add((float) p[0]);
            pos.add((float) p[1]);
            pos.add((float) zMin);
            norm.add(0f);
            norm.add(0f);
            norm.add(-1f);
        }
        for (int[] tri : capTris) {
            idx.add(backBase + tri[0]);
            idx.add(backBase + tri[2]);
            idx.add(backBase + tri[1]);
        }

        // 3. Outer perimeter side walls (CCW loop -> outward normal)
        appendWallLoop(outer, zMin, zMax, pos, norm, idx);

        // 4. Inner hole bore walls (CW loop -> inward normal facing hole center)
        for (List<double[]> hole : holes) {
            appendWallLoop(hole, zMin, zMax, pos, norm, idx);
        }

        return new MeshGeometry(
                name,
                layerType,
                toFloatArray(pos),
                toFloatArray(norm),
                toIntArray(idx),
                rgba,
                metallic,
                roughness,
                alphaMode,
                layerExtras(layer)
        );
    }

    private void appendWallLoop(
            List<double[]> loop,
            double zMin,
            double zMax,
            List<Float> pos,
            List<Float> norm,
            List<Integer> idx
    ) {
        int n = loop.size();
        for (int i = 0; i < n; i++) {
            double[] a = loop.get(i);
            double[] b = loop.get((i + 1) % n);
            double dx = b[0] - a[0];
            double dy = b[1] - a[1];
            double len = Math.hypot(dx, dy);
            if (len < 1e-7) continue;
            // Right-hand normal of CCW edge (dx, dy) is (+dy, -dx) pointing outward.
            // For CW hole edge, (+dy, -dx) points inward into the hole!
            float nx = (float) (dy / len);
            float ny = (float) (-dx / len);

            int base = pos.size() / 3;
            // v0: a, zMin
            pos.add((float) a[0]); pos.add((float) a[1]); pos.add((float) zMin);
            norm.add(nx); norm.add(ny); norm.add(0f);
            // v1: b, zMin
            pos.add((float) b[0]); pos.add((float) b[1]); pos.add((float) zMin);
            norm.add(nx); norm.add(ny); norm.add(0f);
            // v2: b, zMax
            pos.add((float) b[0]); pos.add((float) b[1]); pos.add((float) zMax);
            norm.add(nx); norm.add(ny); norm.add(0f);
            // v3: a, zMax
            pos.add((float) a[0]); pos.add((float) a[1]); pos.add((float) zMax);
            norm.add(nx); norm.add(ny); norm.add(0f);

            idx.add(base); idx.add(base + 1); idx.add(base + 2);
            idx.add(base); idx.add(base + 2); idx.add(base + 3);
        }
    }

    // ==================== CURVED CYLINDRICAL SHELLS ====================

    private MeshGeometry buildCurvedShell(
            String name,
            String layerType,
            double wM,
            double hM,
            double tM,
            double zCenterM,
            double bendRadiusM,
            double arcAngleDeg,
            double[] rgba,
            double metallic,
            double roughness,
            String alphaMode,
            ResolvedLayer layer
    ) {
        double arcRad = Math.toRadians(arcAngleDeg);
        double baseR = Math.max(bendRadiusM, wM / arcRad);
        double rInner = Math.max(0.05, baseR + zCenterM - tM / 2.0);
        double rOuter = rInner + tM;
        double hh = hM / 2.0;

        int segU = 36;
        int segV = 12;

        List<Float> pos = new ArrayList<>();
        List<Float> norm = new ArrayList<>();
        List<Integer> idx = new ArrayList<>();

        // Outer curved surface (facing +radial)
        int outerBase = pos.size() / 3;
        for (int iv = 0; iv <= segV; iv++) {
            double y = -hh + hM * ((double) iv / segV);
            for (int iu = 0; iu <= segU; iu++) {
                double theta = -arcRad / 2.0 + arcRad * ((double) iu / segU);
                double sinT = Math.sin(theta);
                double cosT = Math.cos(theta);
                pos.add((float) (rOuter * sinT));
                pos.add((float) y);
                pos.add((float) (rOuter * cosT - baseR));
                norm.add((float) sinT);
                norm.add(0f);
                norm.add((float) cosT);
            }
        }
        for (int iv = 0; iv < segV; iv++) {
            for (int iu = 0; iu < segU; iu++) {
                int a = outerBase + iv * (segU + 1) + iu;
                int b = a + 1;
                int c = a + (segU + 1);
                int d = c + 1;
                idx.add(a); idx.add(b); idx.add(d);
                idx.add(a); idx.add(d); idx.add(c);
            }
        }

        // Inner curved surface (facing -radial)
        int innerBase = pos.size() / 3;
        for (int iv = 0; iv <= segV; iv++) {
            double y = -hh + hM * ((double) iv / segV);
            for (int iu = 0; iu <= segU; iu++) {
                double theta = -arcRad / 2.0 + arcRad * ((double) iu / segU);
                double sinT = Math.sin(theta);
                double cosT = Math.cos(theta);
                pos.add((float) (rInner * sinT));
                pos.add((float) y);
                pos.add((float) (rInner * cosT - baseR));
                norm.add((float) (-sinT));
                norm.add(0f);
                norm.add((float) (-cosT));
            }
        }
        for (int iv = 0; iv < segV; iv++) {
            for (int iu = 0; iu < segU; iu++) {
                int a = innerBase + iv * (segU + 1) + iu;
                int b = a + 1;
                int c = a + (segU + 1);
                int d = c + 1;
                idx.add(a); idx.add(d); idx.add(b);
                idx.add(a); idx.add(c); idx.add(d);
            }
        }

        // Top & bottom curved edge caps
        appendCurvedHorizontalCap(pos, norm, idx, segU, arcRad, baseR, rInner, rOuter, hh, true);
        appendCurvedHorizontalCap(pos, norm, idx, segU, arcRad, baseR, rInner, rOuter, -hh, false);

        // Left & right vertical edge caps
        appendCurvedVerticalCap(pos, norm, idx, segV, -arcRad / 2.0, baseR, rInner, rOuter, -hh, hh, true);
        appendCurvedVerticalCap(pos, norm, idx, segV, arcRad / 2.0, baseR, rInner, rOuter, -hh, hh, false);

        return new MeshGeometry(
                name,
                layerType,
                toFloatArray(pos),
                toFloatArray(norm),
                toIntArray(idx),
                rgba,
                metallic,
                roughness,
                alphaMode,
                layerExtras(layer)
        );
    }

    private MeshGeometry buildCurvedSpacerFrame(
            String name,
            double wM,
            double hM,
            double tM,
            double zCenterM,
            double bendRadiusM,
            double arcAngleDeg,
            double insetM,
            double barWM,
            double[] rgba,
            double metallic,
            double roughness,
            ResolvedLayer layer
    ) {
        double arcRad = Math.toRadians(arcAngleDeg);
        double baseR = Math.max(bendRadiusM, wM / arcRad);
        double rInner = Math.max(0.05, baseR + zCenterM - tM / 2.0);
        double rOuter = rInner + tM;
        double hh = hM / 2.0;

        double angleInset = insetM / Math.max(0.1, baseR);
        double angleBar = barWM / Math.max(0.1, baseR);
        double thetaMin = -arcRad / 2.0 + angleInset;
        double thetaMax = arcRad / 2.0 - angleInset;
        double yBottom = -hh + insetM;
        double yTop = hh - insetM;

        List<Float> pos = new ArrayList<>();
        List<Float> norm = new ArrayList<>();
        List<Integer> idx = new ArrayList<>();

        // Top curved bar
        appendCurvedBar(pos, norm, idx, thetaMin, thetaMax, yTop - barWM, yTop, rInner, rOuter, baseR, 28);
        // Bottom curved bar
        appendCurvedBar(pos, norm, idx, thetaMin, thetaMax, yBottom, yBottom + barWM, rInner, rOuter, baseR, 28);
        // Left vertical curved bar
        appendCurvedBar(pos, norm, idx, thetaMin, thetaMin + angleBar, yBottom + barWM, yTop - barWM, rInner, rOuter, baseR, 4);
        // Right vertical curved bar
        appendCurvedBar(pos, norm, idx, thetaMax - angleBar, thetaMax, yBottom + barWM, yTop - barWM, rInner, rOuter, baseR, 4);

        return new MeshGeometry(
                name,
                "SPACER",
                toFloatArray(pos),
                toFloatArray(norm),
                toIntArray(idx),
                rgba,
                metallic,
                roughness,
                "OPAQUE",
                layerExtras(layer)
        );
    }

    private void appendCurvedBar(
            List<Float> pos, List<Float> norm, List<Integer> idx,
            double t0, double t1, double y0, double y1,
            double rInner, double rOuter, double baseR, int segs
    ) {
        if (t1 <= t0 || y1 <= y0) return;
        for (int i = 0; i < segs; i++) {
            double a0 = t0 + (t1 - t0) * ((double) i / segs);
            double a1 = t0 + (t1 - t0) * ((double) (i + 1) / segs);
            double s0 = Math.sin(a0), c0 = Math.cos(a0);
            double s1 = Math.sin(a1), c1 = Math.cos(a1);

            float[] o00 = {(float) (rOuter * s0), (float) y0, (float) (rOuter * c0 - baseR)};
            float[] o10 = {(float) (rOuter * s1), (float) y0, (float) (rOuter * c1 - baseR)};
            float[] o11 = {(float) (rOuter * s1), (float) y1, (float) (rOuter * c1 - baseR)};
            float[] o01 = {(float) (rOuter * s0), (float) y1, (float) (rOuter * c0 - baseR)};

            float[] i00 = {(float) (rInner * s0), (float) y0, (float) (rInner * c0 - baseR)};
            float[] i10 = {(float) (rInner * s1), (float) y0, (float) (rInner * c1 - baseR)};
            float[] i11 = {(float) (rInner * s1), (float) y1, (float) (rInner * c1 - baseR)};
            float[] i01 = {(float) (rInner * s0), (float) y1, (float) (rInner * c0 - baseR)};

            double mid = (a0 + a1) * 0.5;
            float rnx = (float) Math.sin(mid), rnz = (float) Math.cos(mid);

            addQuad(pos, norm, idx, o00, o10, o11, o01, rnx, 0f, rnz);
            addQuad(pos, norm, idx, i10, i00, i01, i11, -rnx, 0f, -rnz);
            addQuad(pos, norm, idx, o01, o11, i11, i01, 0f, 1f, 0f);
            addQuad(pos, norm, idx, i00, i10, o10, o00, 0f, -1f, 0f);
            if (i == 0) addQuad(pos, norm, idx, i00, o00, o01, i01, (float) (-c0), 0f, (float) s0);
            if (i == segs - 1) addQuad(pos, norm, idx, o10, i10, i11, o11, (float) c1, 0f, (float) (-s1));
        }
    }

    private void appendCurvedHorizontalCap(
            List<Float> pos, List<Float> norm, List<Integer> idx,
            int segU, double arcRad, double baseR, double rInner, double rOuter, double y, boolean isTop
    ) {
        float ny = isTop ? 1f : -1f;
        for (int iu = 0; iu < segU; iu++) {
            double a0 = -arcRad / 2.0 + arcRad * ((double) iu / segU);
            double a1 = -arcRad / 2.0 + arcRad * ((double) (iu + 1) / segU);
            float[] o0 = {(float) (rOuter * Math.sin(a0)), (float) y, (float) (rOuter * Math.cos(a0) - baseR)};
            float[] o1 = {(float) (rOuter * Math.sin(a1)), (float) y, (float) (rOuter * Math.cos(a1) - baseR)};
            float[] i1 = {(float) (rInner * Math.sin(a1)), (float) y, (float) (rInner * Math.cos(a1) - baseR)};
            float[] i0 = {(float) (rInner * Math.sin(a0)), (float) y, (float) (rInner * Math.cos(a0) - baseR)};
            if (isTop) {
                addQuad(pos, norm, idx, o0, o1, i1, i0, 0f, ny, 0f);
            } else {
                addQuad(pos, norm, idx, i0, i1, o1, o0, 0f, ny, 0f);
            }
        }
    }

    private void appendCurvedVerticalCap(
            List<Float> pos, List<Float> norm, List<Integer> idx,
            int segV, double theta, double baseR, double rInner, double rOuter, double yMin, double yMax, boolean isLeft
    ) {
        double sinT = Math.sin(theta);
        double cosT = Math.cos(theta);
        float nx = (float) (isLeft ? -cosT : cosT);
        float nz = (float) (isLeft ? sinT : -sinT);
        for (int iv = 0; iv < segV; iv++) {
            double y0 = yMin + (yMax - yMin) * ((double) iv / segV);
            double y1 = yMin + (yMax - yMin) * ((double) (iv + 1) / segV);
            float[] o0 = {(float) (rOuter * sinT), (float) y0, (float) (rOuter * cosT - baseR)};
            float[] o1 = {(float) (rOuter * sinT), (float) y1, (float) (rOuter * cosT - baseR)};
            float[] i1 = {(float) (rInner * sinT), (float) y1, (float) (rInner * cosT - baseR)};
            float[] i0 = {(float) (rInner * sinT), (float) y0, (float) (rInner * cosT - baseR)};
            if (isLeft) {
                addQuad(pos, norm, idx, i0, o0, o1, i1, nx, 0f, nz);
            } else {
                addQuad(pos, norm, idx, o0, i0, i1, o1, nx, 0f, nz);
            }
        }
    }

    private void addQuad(
            List<Float> pos, List<Float> norm, List<Integer> idx,
            float[] p0, float[] p1, float[] p2, float[] p3,
            float nx, float ny, float nz
    ) {
        int base = pos.size() / 3;
        for (float[] p : new float[][]{p0, p1, p2, p3}) {
            pos.add(p[0]); pos.add(p[1]); pos.add(p[2]);
            norm.add(nx); norm.add(ny); norm.add(nz);
        }
        idx.add(base); idx.add(base + 1); idx.add(base + 2);
        idx.add(base); idx.add(base + 2); idx.add(base + 3);
    }

    // ==================== HOLE BRIDGING & EAR-CLIPPING ====================

    private List<double[]> mergeHolesIntoPolygon(List<double[]> outer, List<List<double[]>> holes) {
        List<double[]> poly = new ArrayList<>(outer);
        if (holes == null || holes.isEmpty()) return poly;

        // Sort holes by rightmost X descending so bridges never cross unprocessed holes
        List<List<double[]>> sortedHoles = new ArrayList<>(holes);
        sortedHoles.sort((h1, h2) -> Double.compare(maxX(h2), maxX(h1)));

        for (List<double[]> hole : sortedHoles) {
            if (hole.size() < 3) continue;
            int holeRightIdx = rightmostVertexIndex(hole);
            double[] m = hole.get(holeRightIdx);

            // Find closest visible vertex on current outer polygon
            int bridgeIdx = findVisibleOuterVertex(poly, m);
            if (bridgeIdx < 0) continue;

            List<double[]> merged = new ArrayList<>(poly.size() + hole.size() + 2);
            for (int i = 0; i <= bridgeIdx; i++) {
                merged.add(poly.get(i));
            }
            for (int k = 0; k < hole.size(); k++) {
                merged.add(hole.get((holeRightIdx + k) % hole.size()));
            }
            merged.add(hole.get(holeRightIdx));
            merged.add(poly.get(bridgeIdx));
            for (int i = bridgeIdx + 1; i < poly.size(); i++) {
                merged.add(poly.get(i));
            }
            poly = merged;
        }
        return poly;
    }

    private int findVisibleOuterVertex(List<double[]> poly, double[] m) {
        int n = poly.size();
        // Ray cast +X from m to find closest edge intersection
        double bestT = Double.POSITIVE_INFINITY;
        int bestEdgeStart = -1;
        double[] intersection = null;

        for (int i = 0; i < n; i++) {
            double[] a = poly.get(i);
            double[] b = poly.get((i + 1) % n);
            if ((a[1] <= m[1] && b[1] > m[1]) || (b[1] <= m[1] && a[1] > m[1])) {
                double frac = (m[1] - a[1]) / (b[1] - a[1]);
                double ix = a[0] + frac * (b[0] - a[0]);
                if (ix >= m[0] - 1e-9 && ix < bestT) {
                    bestT = ix;
                    bestEdgeStart = i;
                    intersection = new double[]{ix, m[1]};
                }
            }
        }

        if (bestEdgeStart < 0 || intersection == null) {
            // Fallback: nearest vertex to m with x >= m[0]
            int fallback = 0;
            double bestDist = Double.POSITIVE_INFINITY;
            for (int i = 0; i < n; i++) {
                double d = Math.hypot(poly.get(i)[0] - m[0], poly.get(i)[1] - m[1]);
                if (d < bestDist) {
                    bestDist = d;
                    fallback = i;
                }
            }
            return fallback;
        }

        double[] ea = poly.get(bestEdgeStart);
        double[] eb = poly.get((bestEdgeStart + 1) % n);
        int candidateIdx = ea[0] >= eb[0] ? bestEdgeStart : (bestEdgeStart + 1) % n;
        double[] p = poly.get(candidateIdx);

        // Check if any reflex vertex lies inside triangle (m, intersection, p)
        double bestAngle = Double.POSITIVE_INFINITY;
        int chosen = candidateIdx;
        for (int i = 0; i < n; i++) {
            if (i == candidateIdx) continue;
            double[] v = poly.get(i);
            if (v[0] < m[0] - 1e-9) continue;
            if (pointInTriangle(v, m, intersection, p)) {
                double angle = Math.abs(Math.atan2(v[1] - m[1], v[0] - m[0]));
                if (angle < bestAngle) {
                    bestAngle = angle;
                    chosen = i;
                }
            }
        }
        return chosen;
    }

    private List<int[]> earClipTriangulate(List<double[]> poly) {
        int n = poly.size();
        List<int[]> tris = new ArrayList<>();
        if (n < 3) return tris;

        List<Integer> rem = new ArrayList<>(n);
        for (int i = 0; i < n; i++) rem.add(i);

        int guard = 0;
        int maxGuard = n * n * 2;
        while (rem.size() > 3 && guard < maxGuard) {
            guard++;
            boolean earFound = false;
            int m = rem.size();
            for (int i = 0; i < m; i++) {
                int iPrev = rem.get((i - 1 + m) % m);
                int iCurr = rem.get(i);
                int iNext = rem.get((i + 1) % m);

                double[] a = poly.get(iPrev);
                double[] b = poly.get(iCurr);
                double[] c = poly.get(iNext);

                if (cross2d(a, b, c) <= 1e-11) continue; // reflex or collinear

                boolean containsAny = false;
                for (int j = 0; j < m; j++) {
                    int idx = rem.get(j);
                    if (idx == iPrev || idx == iCurr || idx == iNext) continue;
                    double[] p = poly.get(idx);
                    // Ignore duplicate bridge vertices at exact triangle corners
                    if (samePoint(p, a) || samePoint(p, b) || samePoint(p, c)) continue;
                    if (pointInTriangle(p, a, b, c)) {
                        containsAny = true;
                        break;
                    }
                }
                if (!containsAny) {
                    tris.add(new int[]{iPrev, iCurr, iNext});
                    rem.remove(i);
                    earFound = true;
                    break;
                }
            }
            if (!earFound) {
                // Relax collinearity tolerance for bridged edges
                boolean clippedDegenerate = false;
                for (int i = 0; i < m; i++) {
                    int iPrev = rem.get((i - 1 + m) % m);
                    int iCurr = rem.get(i);
                    int iNext = rem.get((i + 1) % m);
                    if (Math.abs(cross2d(poly.get(iPrev), poly.get(iCurr), poly.get(iNext))) <= 1e-9) {
                        rem.remove(i);
                        clippedDegenerate = true;
                        break;
                    }
                }
                if (!clippedDegenerate) {
                    break;
                }
            }
        }

        if (rem.size() == 3) {
            tris.add(new int[]{rem.get(0), rem.get(1), rem.get(2)});
        }
        return tris;
    }

    private List<double[]> ensureWinding(List<double[]> pts, boolean ccw) {
        double area2 = signedArea2(pts);
        boolean isCcw = area2 > 0;
        if (isCcw == ccw) return new ArrayList<>(pts);
        List<double[]> rev = new ArrayList<>(pts);
        Collections.reverse(rev);
        return rev;
    }

    private double signedArea2(List<double[]> pts) {
        double sum = 0.0;
        int n = pts.size();
        for (int i = 0; i < n; i++) {
            double[] a = pts.get(i);
            double[] b = pts.get((i + 1) % n);
            sum += (a[0] * b[1] - b[0] * a[1]);
        }
        return sum;
    }

    private double maxX(List<double[]> pts) {
        double max = Double.NEGATIVE_INFINITY;
        for (double[] p : pts) max = Math.max(max, p[0]);
        return max;
    }

    private int rightmostVertexIndex(List<double[]> pts) {
        int idx = 0;
        for (int i = 1; i < pts.size(); i++) {
            if (pts.get(i)[0] > pts.get(idx)[0]) idx = i;
        }
        return idx;
    }

    private double cross2d(double[] a, double[] b, double[] c) {
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    }

    private boolean pointInTriangle(double[] p, double[] a, double[] b, double[] c) {
        double c1 = cross2d(a, b, p);
        double c2 = cross2d(b, c, p);
        double c3 = cross2d(c, a, p);
        boolean hasNeg = (c1 < -1e-11) || (c2 < -1e-11) || (c3 < -1e-11);
        boolean hasPos = (c1 > 1e-11) || (c2 > 1e-11) || (c3 > 1e-11);
        return !(hasNeg && hasPos);
    }

    private boolean samePoint(double[] a, double[] b) {
        return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
    }

    // ==================== GLB 2.0 BINARY PACKAGING ====================

    private byte[] assembleGlb(
            String rootName,
            String shape,
            ParsedCustomProps custom,
            EngineeringMetrics metrics,
            List<MeshGeometry> meshes
    ) {
        List<byte[]> binParts = new ArrayList<>();
        List<Map<String, Object>> bufferViews = new ArrayList<>();
        List<Map<String, Object>> accessors = new ArrayList<>();
        List<Map<String, Object>> materials = new ArrayList<>();
        List<Map<String, Object>> gltfMeshes = new ArrayList<>();
        List<Map<String, Object>> nodes = new ArrayList<>();
        List<Integer> childNodeIndices = new ArrayList<>();

        int currentOffset = 0;

        for (int mIdx = 0; mIdx < meshes.size(); mIdx++) {
            MeshGeometry mesh = meshes.get(mIdx);
            int vertexCount = mesh.positions.length / 3;
            int indexCount = mesh.indices.length;
            if (vertexCount == 0 || indexCount == 0) continue;

            // Compute exact POSITION min/max required by glTF 2.0 spec
            float minX = Float.POSITIVE_INFINITY, minY = Float.POSITIVE_INFINITY, minZ = Float.POSITIVE_INFINITY;
            float maxX = Float.NEGATIVE_INFINITY, maxY = Float.NEGATIVE_INFINITY, maxZ = Float.NEGATIVE_INFINITY;
            for (int v = 0; v < vertexCount; v++) {
                float x = mesh.positions[v * 3];
                float y = mesh.positions[v * 3 + 1];
                float z = mesh.positions[v * 3 + 2];
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
                if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
            }

            // 1. POSITION bufferView & accessor
            byte[] posBytes = floatsToLittleEndianBytes(mesh.positions);
            int posViewIdx = bufferViews.size();
            bufferViews.add(Map.of("buffer", 0, "byteOffset", currentOffset, "byteLength", posBytes.length, "target", 34962));
            binParts.add(posBytes);
            currentOffset += posBytes.length;

            int posAccIdx = accessors.size();
            accessors.add(Map.of(
                    "bufferView", posViewIdx,
                    "componentType", 5126,
                    "count", vertexCount,
                    "type", "VEC3",
                    "min", List.of(minX, minY, minZ),
                    "max", List.of(maxX, maxY, maxZ)
            ));

            // 2. NORMAL bufferView & accessor
            byte[] normBytes = floatsToLittleEndianBytes(mesh.normals);
            int normViewIdx = bufferViews.size();
            bufferViews.add(Map.of("buffer", 0, "byteOffset", currentOffset, "byteLength", normBytes.length, "target", 34962));
            binParts.add(normBytes);
            currentOffset += normBytes.length;

            int normAccIdx = accessors.size();
            accessors.add(Map.of(
                    "bufferView", normViewIdx,
                    "componentType", 5126,
                    "count", vertexCount,
                    "type", "VEC3"
            ));

            // 3. INDICES bufferView & accessor (UINT16 when <= 65535, else UINT32)
            boolean useUint32 = vertexCount > 65535;
            byte[] idxBytes = useUint32 ? intsToUint32Bytes(mesh.indices) : intsToUint16Bytes(mesh.indices);
            int paddedIdxLen = align4(idxBytes.length);
            byte[] paddedIdx = Arrays.copyOf(idxBytes, paddedIdxLen);

            int idxViewIdx = bufferViews.size();
            bufferViews.add(Map.of("buffer", 0, "byteOffset", currentOffset, "byteLength", idxBytes.length, "target", 34963));
            binParts.add(paddedIdx);
            currentOffset += paddedIdxLen;

            int idxAccIdx = accessors.size();
            accessors.add(Map.of(
                    "bufferView", idxViewIdx,
                    "componentType", useUint32 ? 5125 : 5123,
                    "count", indexCount,
                    "type", "SCALAR"
            ));

            // 4. Material
            int matIdx = materials.size();
            Map<String, Object> mat = new LinkedHashMap<>();
            mat.put("name", mesh.name + "_Mat");
            mat.put("alphaMode", mesh.alphaMode);
            mat.put("doubleSided", !"OPAQUE".equals(mesh.alphaMode));
            mat.put("pbrMetallicRoughness", Map.of(
                    "baseColorFactor", List.of(
                            mesh.baseColorRgba[0],
                            mesh.baseColorRgba[1],
                            mesh.baseColorRgba[2],
                            mesh.baseColorRgba[3]
                    ),
                    "metallicFactor", mesh.metallicFactor,
                    "roughnessFactor", mesh.roughnessFactor
            ));
            materials.add(mat);

            // 5. Mesh & Child Node
            int gltfMeshIdx = gltfMeshes.size();
            gltfMeshes.add(Map.of(
                    "name", mesh.name,
                    "primitives", List.of(Map.of(
                            "attributes", Map.of("POSITION", posAccIdx, "NORMAL", normAccIdx),
                            "indices", idxAccIdx,
                            "material", matIdx
                    )),
                    "extras", mesh.extras
            ));

            int nodeIdx = nodes.size() + 1; // index 0 is root assembly node
            childNodeIndices.add(nodeIdx);
            nodes.add(Map.of("mesh", gltfMeshIdx, "name", mesh.name));
        }

        int binLength = align4(currentOffset);
        ByteBuffer binBuf = ByteBuffer.allocate(binLength).order(ByteOrder.LITTLE_ENDIAN);
        for (byte[] part : binParts) {
            binBuf.put(part);
        }
        byte[] binChunk = binBuf.array();

        // Build root node + child layer nodes
        List<Map<String, Object>> allNodes = new ArrayList<>();
        Map<String, Object> rootExtras = new LinkedHashMap<>();
        rootExtras.put("shape", shape);
        rootExtras.put("customShapePreset", custom.customShapePreset());
        rootExtras.put("curved", metrics.curved());
        rootExtras.put("areaM2", metrics.areaM2());
        rootExtras.put("estimatedWeightKg", metrics.estimatedWeightKg());
        rootExtras.put("totalThicknessMm", metrics.totalThicknessMm());
        rootExtras.put("validDrillHoles", metrics.validDrillHoleCount());
        rootExtras.put("disclaimer", metrics.disclaimer());

        Map<String, Object> rootNode = new LinkedHashMap<>();
        rootNode.put("name", rootName);
        rootNode.put("children", childNodeIndices);
        rootNode.put("extras", rootExtras);
        allNodes.add(rootNode);
        allNodes.addAll(nodes);

        Map<String, Object> gltf = new LinkedHashMap<>();
        gltf.put("asset", Map.of(
                "version", "2.0",
                "generator", "Glass 3D Studio ERP Parametric Mesh Engine v2"
        ));
        gltf.put("scene", 0);
        gltf.put("scenes", List.of(Map.of("name", rootName + "_Scene", "nodes", List.of(0))));
        gltf.put("nodes", allNodes);
        gltf.put("materials", materials);
        gltf.put("meshes", gltfMeshes);
        gltf.put("buffers", List.of(Map.of("byteLength", binLength)));
        gltf.put("bufferViews", bufferViews);
        gltf.put("accessors", accessors);

        byte[] rawJson;
        try {
            rawJson = objectMapper.writeValueAsBytes(gltf);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to serialize glTF 2.0 JSON chunk", e);
        }

        int paddedJsonLen = align4(rawJson.length);
        byte[] jsonChunk = new byte[paddedJsonLen];
        System.arraycopy(rawJson, 0, jsonChunk, 0, rawJson.length);
        for (int i = rawJson.length; i < paddedJsonLen; i++) {
            jsonChunk[i] = 0x20; // ASCII space padding per glTF 2.0 spec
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

    // ==================== ENGINEERING HELPERS ====================

    private double computeRawShapeAreaM2(String shape, String preset, double wM, double hM, double cornerRadiusM) {
        if ("CIRCULAR".equals(shape)) {
            double r = Math.min(wM, hM) / 2.0;
            return Math.PI * r * r;
        }
        if ("OVAL".equals(shape)) {
            return Math.PI * (wM / 2.0) * (hM / 2.0);
        }
        if ("CUSTOM".equals(shape)) {
            return switch (preset != null ? preset : "ARCH_TOP") {
                case "ARCH_TOP" -> {
                    double archR = Math.min(wM / 2.0, hM * 0.45);
                    yield wM * (hM - archR) + 0.5 * Math.PI * (wM / 2.0) * archR;
                }
                case "TRAPEZOID" -> ((wM + wM * 0.72) / 2.0) * hM;
                case "NOTCHED_SHOWER" -> wM * hM - (wM * 0.14) * (hM * 0.18);
                case "L_CUTOUT" -> wM * hM - (wM * 0.35) * (hM * 0.35);
                case "OCTAGON" -> {
                    double c = Math.min(wM, hM) * 0.22;
                    yield wM * hM - 2.0 * c * c;
                }
                default -> wM * hM;
            };
        }
        double cr = Math.min(Math.max(0.0, cornerRadiusM), Math.min(wM, hM) * 0.48);
        return wM * hM - (4.0 - Math.PI) * cr * cr;
    }

    private double computeShapePerimeterM(String shape, String preset, double wM, double hM, double cornerRadiusM) {
        if ("CIRCULAR".equals(shape)) {
            return Math.PI * Math.min(wM, hM);
        }
        if ("OVAL".equals(shape)) {
            // Ramanujan ellipse perimeter approximation
            double a = wM / 2.0;
            double b = hM / 2.0;
            return Math.PI * (3.0 * (a + b) - Math.sqrt((3.0 * a + b) * (a + 3.0 * b)));
        }
        if ("CUSTOM".equals(shape)) {
            List<double[]> contour = buildOuterContour(shape, preset, wM, hM, cornerRadiusM);
            double sum = 0.0;
            for (int i = 0; i < contour.size(); i++) {
                double[] p0 = contour.get(i);
                double[] p1 = contour.get((i + 1) % contour.size());
                sum += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            }
            return sum;
        }
        double cr = Math.min(Math.max(0.0, cornerRadiusM), Math.min(wM, hM) * 0.48);
        return 2.0 * (wM + hM) - (8.0 - 2.0 * Math.PI) * cr;
    }

    /**
     * 1D steady-state center-of-glass cavity thermal resistance (m2K/W) based on cavity width,
     * gas fill conductivity/convection, and facing surface emissivity (non-certified analytical model).
     */
    private double computeCavityThermalResistance(double cavityMm, String gasFill, boolean hasLowE) {
        double s = Math.max(0.004, Math.min(0.030, cavityMm * 0.001));
        // Radiative conductance hr = 4 * sigma * Tm^3 * eps_eff (Tm = 283 K => 4*sigma*Tm^3 ≈ 5.14 W/m2K)
        double eps1 = 0.837;
        double eps2 = hasLowE ? 0.04 : 0.837;
        double epsEff = 1.0 / (1.0 / eps1 + 1.0 / eps2 - 1.0);
        double hr = 5.14 * epsEff;

        // Gas thermal conductivity lambda (W/mK) at ~10 C and optimal cavity width before convection increases
        double lambdaGas;
        double optimalWidthM;
        String g = gasFill != null ? gasFill.toUpperCase(Locale.ROOT) : "ARGON";
        if ("KRYPTON".equals(g)) {
            lambdaGas = 0.0090;
            optimalWidthM = 0.012;
        } else if ("ARGON".equals(g)) {
            lambdaGas = 0.0168;
            optimalWidthM = 0.016;
        } else {
            lambdaGas = 0.0250;
            optimalWidthM = 0.016;
        }

        // Nusselt approximation: Nu = 1 below optimal cavity width, grows gently above due to natural convection
        double nu = s <= optimalWidthM ? 1.0 : 1.0 + 0.65 * Math.pow((s - optimalWidthM) / optimalWidthM, 1.15);
        double hg = nu * (lambdaGas / s);
        return 1.0 / Math.max(0.5, hr + hg);
    }

    private double absorptionCoeffPerM(String glassType) {
        return switch (glassType) {
            case "TINTED" -> 65.0;
            case "REFLECTIVE" -> 78.0;
            case "FROSTED" -> 45.0;
            case "LOW_E" -> 16.0;
            default -> 6.0;
        };
    }

    private double interlayerDensity(String interlayerType) {
        if ("SGP".equalsIgnoreCase(interlayerType)) return 950.0;
        if ("EVA".equalsIgnoreCase(interlayerType)) return 960.0;
        return 1070.0; // PVB
    }

    private double spacerLinearDensityKgPerM(String spacerMaterial) {
        if ("STAINLESS_STEEL".equalsIgnoreCase(spacerMaterial)) return 0.22;
        if ("ALUMINUM".equalsIgnoreCase(spacerMaterial)) return 0.16;
        return 0.09; // WARM_EDGE composite
    }

    private double[] glassPaneRgba(String paneType, String colorHex, double transparency) {
        double alpha = switch (paneType) {
            case "FROSTED" -> 0.78;
            case "REFLECTIVE" -> 0.68;
            case "TINTED" -> 0.62;
            default -> Math.max(0.24, Math.min(0.85, 1.0 - Math.max(0.1, Math.min(0.95, transparency)) * 0.58));
        };
        return parseColorRgba(colorHex, transparency, alpha);
    }

    private double[] spacerColorRgba(String spacerMaterial) {
        if ("WARM_EDGE".equalsIgnoreCase(spacerMaterial)) {
            return new double[]{0.20, 0.23, 0.28, 1.0};
        }
        if ("STAINLESS_STEEL".equalsIgnoreCase(spacerMaterial)) {
            return new double[]{0.64, 0.68, 0.73, 1.0};
        }
        return new double[]{0.76, 0.80, 0.85, 1.0}; // Aluminum
    }

    private double[] gasCavityRgba(String gasFill) {
        if ("KRYPTON".equalsIgnoreCase(gasFill)) return new double[]{0.75, 0.90, 0.98, 0.12};
        if ("ARGON".equalsIgnoreCase(gasFill)) return new double[]{0.78, 0.92, 0.99, 0.10};
        return new double[]{0.88, 0.94, 0.98, 0.08};
    }

    private double[] parseColorRgba(String hex, double transparency, double alphaOverride) {
        double r = 0.80, g = 0.91, b = 0.95;
        if (hex != null && hex.matches("^#[0-9a-fA-F]{6}$")) {
            r = Integer.parseInt(hex.substring(1, 3), 16) / 255.0;
            g = Integer.parseInt(hex.substring(3, 5), 16) / 255.0;
            b = Integer.parseInt(hex.substring(5, 7), 16) / 255.0;
        }
        double alpha = alphaOverride > 0 ? alphaOverride
                : Math.max(0.20, Math.min(0.92, 1.0 - Math.max(0.1, Math.min(0.95, transparency)) * 0.55));
        return new double[]{r, g, b, alpha};
    }

    private Map<String, Object> layerExtras(ResolvedLayer layer) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("layerSequence", layer.sequence());
        map.put("layerType", layer.layerType());
        map.put("thicknessMm", layer.thicknessMm());
        if (layer.glassType() != null) map.put("glassType", layer.glassType());
        if (layer.interlayerType() != null) map.put("interlayerType", layer.interlayerType());
        if (layer.spacerMaterial() != null) map.put("spacerMaterial", layer.spacerMaterial());
        if (layer.gasFill() != null) map.put("gasFill", layer.gasFill());
        return map;
    }

    private String normalizeShape(String shape) {
        if (shape == null || shape.isBlank()) return "RECTANGULAR";
        return shape.trim().toUpperCase(Locale.ROOT);
    }

    private double toPositiveDouble(BigDecimal val, double fallback) {
        return (val != null && val.doubleValue() > 0.0) ? val.doubleValue() : fallback;
    }

    private double toNonNegativeDouble(BigDecimal val, double fallback) {
        return (val != null && val.doubleValue() >= 0.0) ? val.doubleValue() : fallback;
    }

    private static int align4(int n) {
        return ((n + 3) / 4) * 4;
    }

    private static byte[] floatsToLittleEndianBytes(float[] arr) {
        ByteBuffer buf = ByteBuffer.allocate(arr.length * 4).order(ByteOrder.LITTLE_ENDIAN);
        for (float f : arr) buf.putFloat(f);
        return buf.array();
    }

    private static byte[] intsToUint16Bytes(int[] arr) {
        ByteBuffer buf = ByteBuffer.allocate(arr.length * 2).order(ByteOrder.LITTLE_ENDIAN);
        for (int v : arr) buf.putShort((short) (v & 0xFFFF));
        return buf.array();
    }

    private static byte[] intsToUint32Bytes(int[] arr) {
        ByteBuffer buf = ByteBuffer.allocate(arr.length * 4).order(ByteOrder.LITTLE_ENDIAN);
        for (int v : arr) buf.putInt(v);
        return buf.array();
    }

    private static float[] toFloatArray(List<Float> list) {
        float[] out = new float[list.size()];
        for (int i = 0; i < list.size(); i++) out[i] = list.get(i);
        return out;
    }

    private static int[] toIntArray(List<Integer> list) {
        int[] out = new int[list.size()];
        for (int i = 0; i < list.size(); i++) out[i] = list.get(i);
        return out;
    }

    private static double round1(double v) { return Math.round(v * 10.0) / 10.0; }
    private static double round2(double v) { return Math.round(v * 100.0) / 100.0; }
    private static double round3(double v) { return Math.round(v * 1000.0) / 1000.0; }
}
