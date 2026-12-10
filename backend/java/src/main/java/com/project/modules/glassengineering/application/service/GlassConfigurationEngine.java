package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.GlassValidationResult;
import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.ValidationIssue;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationLayerEntity;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Deterministic parametric glazing validation & thermal/acoustic physics engine.
 */
@Component
public class GlassConfigurationEngine {

    private static final Set<String> VALID_GLAZING_TYPES = Set.of(
            "SINGLE", "IGU", "DOUBLE_IGU", "LAMINATED", "TRIPLE_IGU"
    );

    private static final Set<String> VALID_EDGE_TYPES = Set.of(
            "RAW", "ARRIS", "FLAT_GRIND", "FLAT_POLISH", "BEVEL", "MITER"
    );

    public GlassValidationResult validateAndCompute(
            GlassConfigurationEntity config,
            List<GlassConfigurationLayerEntity> layers
    ) {
        List<ValidationIssue> issues = new ArrayList<>();
        String glazingType = normalize(config.getGlazingType(), "SINGLE");

        if (!VALID_GLAZING_TYPES.contains(glazingType)) {
            issues.add(new ValidationIssue("INVALID_GLAZING_TYPE", "ERROR", "glazingType",
                    "Unsupported glazing type: " + config.getGlazingType()));
        }

        if (config.getWidthMm() == null || config.getWidthMm().compareTo(BigDecimal.valueOf(100)) < 0
                || config.getWidthMm().compareTo(BigDecimal.valueOf(6000)) > 0) {
            issues.add(new ValidationIssue("WIDTH_OUT_OF_RANGE", "ERROR", "widthMm",
                    "Width must be between 100 mm and 6000 mm for architectural fabrication"));
        }
        if (config.getHeightMm() == null || config.getHeightMm().compareTo(BigDecimal.valueOf(100)) < 0
                || config.getHeightMm().compareTo(BigDecimal.valueOf(3600)) > 0) {
            issues.add(new ValidationIssue("HEIGHT_OUT_OF_RANGE", "ERROR", "heightMm",
                    "Height must be between 100 mm and 3600 mm for architectural fabrication"));
        }

        String edgeType = normalize(config.getEdgeProcessType(), "ARRIS");
        if (!VALID_EDGE_TYPES.contains(edgeType)) {
            issues.add(new ValidationIssue("INVALID_EDGE_PROCESS", "ERROR", "edgeProcessType",
                    "Unsupported edge process type: " + edgeType));
        }

        List<GlassConfigurationLayerEntity> glassLayers = layers.stream()
                .filter(l -> "GLASS".equalsIgnoreCase(l.getLayerType()))
                .toList();
        List<GlassConfigurationLayerEntity> spacerLayers = layers.stream()
                .filter(l -> "SPACER".equalsIgnoreCase(l.getLayerType()) || "GAS_CAVITY".equalsIgnoreCase(l.getLayerType()))
                .toList();
        List<GlassConfigurationLayerEntity> interlayers = layers.stream()
                .filter(l -> "INTERLAYER".equalsIgnoreCase(l.getLayerType()))
                .toList();

        switch (glazingType) {
            case "SINGLE" -> {
                if (glassLayers.size() != 1) {
                    issues.add(new ValidationIssue("SINGLE_LAYER_MISMATCH", "ERROR", "layers",
                            "SINGLE glazing requires exactly 1 GLASS layer (found " + glassLayers.size() + ")"));
                }
            }
            case "IGU", "DOUBLE_IGU" -> {
                if (glassLayers.size() < 2) {
                    issues.add(new ValidationIssue("IGU_GLASS_COUNT", "ERROR", "layers",
                            "Double IGU requires at least 2 GLASS layers"));
                }
                if (spacerLayers.isEmpty()) {
                    issues.add(new ValidationIssue("IGU_SPACER_MISSING", "ERROR", "layers",
                            "Double IGU requires at least 1 SPACER or GAS_CAVITY layer"));
                }
            }
            case "TRIPLE_IGU" -> {
                if (glassLayers.size() < 3) {
                    issues.add(new ValidationIssue("TRIPLE_IGU_GLASS_COUNT", "ERROR", "layers",
                            "Triple IGU requires at least 3 GLASS layers"));
                }
                if (spacerLayers.size() < 2) {
                    issues.add(new ValidationIssue("TRIPLE_IGU_SPACER_COUNT", "ERROR", "layers",
                            "Triple IGU requires at least 2 SPACER/GAS_CAVITY layers"));
                }
            }
            case "LAMINATED" -> {
                if (glassLayers.size() < 2) {
                    issues.add(new ValidationIssue("LAMINATED_GLASS_COUNT", "ERROR", "layers",
                            "LAMINATED glass requires at least 2 GLASS layers"));
                }
                if (interlayers.isEmpty()) {
                    issues.add(new ValidationIssue("LAMINATED_INTERLAYER_MISSING", "ERROR", "layers",
                            "LAMINATED glass requires at least 1 INTERLAYER (PVB/SGP/EVA)"));
                }
            }
            default -> { /* already recorded */ }
        }

        for (GlassConfigurationLayerEntity g : glassLayers) {
            if (g.getThicknessMm() == null || g.getThicknessMm().compareTo(BigDecimal.valueOf(3)) < 0
                    || g.getThicknessMm().compareTo(BigDecimal.valueOf(25)) > 0) {
                issues.add(new ValidationIssue("SUBSTRATE_THICKNESS_RANGE", "ERROR", "layers.thicknessMm",
                        "Glass substrate thickness must be between 3 mm and 25 mm"));
            }
        }

        int holes = config.getDrillingCount() != null ? config.getDrillingCount() : 0;
        int cutouts = config.getCutoutCount() != null ? config.getCutoutCount() : 0;
        boolean temperingRequired = config.isTemperingRequired();
        boolean heatSoakRequired = config.isHeatSoakRequired();

        // Engineering rule: Holes or cutouts require tempering & flat grind/polish edges (cannot leave RAW edge)
        if ((holes > 0 || cutouts > 0) && !temperingRequired) {
            temperingRequired = true;
            issues.add(new ValidationIssue("TEMPERING_AUTO_ENABLED", "INFO", "temperingRequired",
                    "Tempering automatically enforced because holes/cutouts introduce stress risers"));
        }
        if (temperingRequired && "RAW".equals(edgeType)) {
            issues.add(new ValidationIssue("RAW_EDGE_TEMPERING_CONFLICT", "ERROR", "edgeProcessType",
                    "Tempered glass cannot have RAW edges; use ARRIS, FLAT_GRIND, or FLAT_POLISH"));
        }
        if (heatSoakRequired && !temperingRequired) {
            issues.add(new ValidationIssue("HST_REQUIRES_TEMPERING", "ERROR", "heatSoakRequired",
                    "Heat soak testing requires temperingRequired=true"));
        }

        // Aspect ratio / thin-glass area check
        if (config.getWidthMm() != null && config.getHeightMm() != null) {
            BigDecimal areaM2 = config.getWidthMm().multiply(config.getHeightMm())
                    .divide(BigDecimal.valueOf(1_000_000), 4, RoundingMode.HALF_UP);
            BigDecimal minPaneThickness = glassLayers.stream()
                    .map(GlassConfigurationLayerEntity::getThicknessMm)
                    .filter(t -> t != null && t.compareTo(BigDecimal.ZERO) > 0)
                    .min(BigDecimal::compareTo)
                    .orElse(BigDecimal.ZERO);
            if (areaM2.compareTo(BigDecimal.valueOf(2.5)) > 0
                    && minPaneThickness.compareTo(BigDecimal.ZERO) > 0
                    && minPaneThickness.compareTo(BigDecimal.valueOf(6)) < 0) {
                issues.add(new ValidationIssue("MIN_THICKNESS_FOR_LARGE_AREA", "ERROR", "layers.thicknessMm",
                        "Panel area " + areaM2 + " m2 exceeds 2.5 m2 and requires >= 6 mm glass thickness"));
            }
        }

        BigDecimal totalThickness = layers.stream()
                .map(GlassConfigurationLayerEntity::getThicknessMm)
                .filter(t -> t != null)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        // Compute thermal U-value (W/m2K) based on EN 673 simplified analytical model
        double uValue = computeUValue(glazingType, glassLayers, spacerLayers);
        // Compute acoustic Rw (dB) based on mass law + lamination damping + cavity resonance
        double acousticDb = computeAcousticDb(glazingType, glassLayers, spacerLayers, interlayers);
        // Compute VLT (%) & SHGC
        double vlt = computeVlt(glassLayers);
        double shgc = computeShgc(glassLayers);

        boolean hasErrors = issues.stream().anyMatch(i -> "ERROR".equals(i.severity()));
        String status = hasErrors ? "INVALID" : "VALID";

        return new GlassValidationResult(
                !hasErrors,
                status,
                totalThickness,
                BigDecimal.valueOf(uValue).setScale(3, RoundingMode.HALF_UP),
                BigDecimal.valueOf(acousticDb).setScale(2, RoundingMode.HALF_UP),
                BigDecimal.valueOf(vlt).setScale(2, RoundingMode.HALF_UP),
                BigDecimal.valueOf(shgc).setScale(3, RoundingMode.HALF_UP),
                temperingRequired,
                heatSoakRequired,
                issues
        );
    }

    private double computeUValue(
            String glazingType,
            List<GlassConfigurationLayerEntity> glassLayers,
            List<GlassConfigurationLayerEntity> spacerLayers
    ) {
        boolean hasLowE = glassLayers.stream()
                .map(GlassConfigurationLayerEntity::getCoating)
                .filter(c -> c != null && !c.isBlank())
                .anyMatch(c -> c.toUpperCase(Locale.ROOT).contains("LOW_E") || c.toUpperCase(Locale.ROOT).contains("LOW-E"));
        boolean hasArgon = spacerLayers.stream()
                .map(GlassConfigurationLayerEntity::getGasFill)
                .filter(g -> g != null && !g.isBlank())
                .anyMatch(g -> "ARGON".equalsIgnoreCase(g));
        boolean hasKrypton = spacerLayers.stream()
                .map(GlassConfigurationLayerEntity::getGasFill)
                .filter(g -> g != null && !g.isBlank())
                .anyMatch(g -> "KRYPTON".equalsIgnoreCase(g));

        double baseU = switch (glazingType) {
            case "SINGLE" -> hasLowE ? 3.8 : 5.7;
            case "LAMINATED" -> hasLowE ? 3.5 : 5.2;
            case "IGU", "DOUBLE_IGU" -> {
                double u = hasLowE ? 1.65 : 2.75;
                if (hasKrypton) u -= 0.45;
                else if (hasArgon) u -= 0.30;
                yield u;
            }
            case "TRIPLE_IGU" -> {
                double u = hasLowE ? 0.95 : 1.95;
                if (hasKrypton) u -= 0.35;
                else if (hasArgon) u -= 0.22;
                yield u;
            }
            default -> 5.7;
        };
        return Math.max(0.50, baseU);
    }

    private double computeAcousticDb(
            String glazingType,
            List<GlassConfigurationLayerEntity> glassLayers,
            List<GlassConfigurationLayerEntity> spacerLayers,
            List<GlassConfigurationLayerEntity> interlayers
    ) {
        double totalGlassMm = glassLayers.stream()
                .mapToDouble(l -> l.getThicknessMm() != null ? l.getThicknessMm().doubleValue() : 0.0)
                .sum();
        double rw = 26.0 + Math.log10(Math.max(4.0, totalGlassMm)) * 10.5;
        if ("LAMINATED".equals(glazingType) || !interlayers.isEmpty()) {
            boolean acousticInterlayer = interlayers.stream()
                    .map(GlassConfigurationLayerEntity::getInterlayerType)
                    .filter(t -> t != null)
                    .anyMatch(t -> t.toUpperCase(Locale.ROOT).contains("ACOUSTIC") || t.toUpperCase(Locale.ROOT).contains("SGP"));
            rw += acousticInterlayer ? 5.0 : 3.0;
        }
        if ("IGU".equals(glazingType) || "DOUBLE_IGU".equals(glazingType)) {
            rw += spacerLayers.stream().mapToDouble(s -> s.getThicknessMm() != null ? s.getThicknessMm().doubleValue() : 12.0).max().orElse(12.0) >= 16.0 ? 4.5 : 3.0;
        } else if ("TRIPLE_IGU".equals(glazingType)) {
            rw += 5.5;
        }
        return Math.min(52.0, rw);
    }

    private double computeVlt(List<GlassConfigurationLayerEntity> glassLayers) {
        double vlt = 90.0;
        for (GlassConfigurationLayerEntity g : glassLayers) {
            vlt *= 0.96;
            if (g.getTint() != null && !g.getTint().isBlank() && !"CLEAR".equalsIgnoreCase(g.getTint())) {
                vlt *= 0.72;
            }
            if (g.getCoating() != null && !g.getCoating().isBlank()) {
                vlt *= 0.85;
            }
        }
        return Math.max(12.0, Math.min(92.0, vlt));
    }

    private double computeShgc(List<GlassConfigurationLayerEntity> glassLayers) {
        double shgc = 0.82;
        for (GlassConfigurationLayerEntity g : glassLayers) {
            shgc *= 0.94;
            if (g.getTint() != null && !g.getTint().isBlank() && !"CLEAR".equalsIgnoreCase(g.getTint())) {
                shgc *= 0.75;
            }
            if (g.getCoating() != null && g.getCoating().toUpperCase(Locale.ROOT).contains("SOLAR")) {
                shgc *= 0.55;
            } else if (g.getCoating() != null && g.getCoating().toUpperCase(Locale.ROOT).contains("LOW")) {
                shgc *= 0.72;
            }
        }
        return Math.max(0.18, Math.min(0.88, shgc));
    }

    private String normalize(String val, String fallback) {
        return val != null && !val.isBlank() ? val.trim().toUpperCase(Locale.ROOT) : fallback;
    }
}
