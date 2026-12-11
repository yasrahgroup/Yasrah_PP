package com.project.modules.glassengineering.application.service;

import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.BomAndRoutingResult;
import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.BomComponentDto;
import com.project.modules.glassengineering.application.dto.GlassConfigurationDtos.RoutingStepDto;
import com.project.modules.glassengineering.domain.model.GlassBomRoutingRuleEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import com.project.modules.glassengineering.domain.model.GlassConfigurationLayerEntity;
import com.project.modules.glassengineering.domain.model.GlassOperationCatalogEntity;
import com.project.modules.glassengineering.infrastructure.repository.GlassBomRoutingRuleRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassOperationCatalogRepository;
import com.project.modules.organization.domain.model.StageEnum;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Generates Bill of Materials (BOM) and ordered StageEnum production routing
 * dynamically from tenant-configurable glass_operation_catalog and glass_bom_routing_rules.
 */
@Component
public class BomAndRoutingGenerator {

    private final GlassOperationCatalogRepository operationCatalogRepository;
    private final GlassBomRoutingRuleRepository ruleRepository;

    public BomAndRoutingGenerator(
            GlassOperationCatalogRepository operationCatalogRepository,
            GlassBomRoutingRuleRepository ruleRepository
    ) {
        this.operationCatalogRepository = operationCatalogRepository;
        this.ruleRepository = ruleRepository;
    }

    @Transactional
    public BomAndRoutingResult generate(
            UUID tenantId,
            GlassConfigurationEntity config,
            List<GlassConfigurationLayerEntity> layers
    ) {
        ensureDefaultCatalogAndRules(tenantId);

        List<GlassOperationCatalogEntity> catalog =
                operationCatalogRepository.findByTenantIdAndActiveTrueOrderByStageAscOperationCodeAsc(tenantId);
        Map<String, GlassOperationCatalogEntity> opByCode = new LinkedHashMap<>();
        for (GlassOperationCatalogEntity op : catalog) {
            opByCode.put(op.getOperationCode(), op);
        }

        List<GlassBomRoutingRuleEntity> rules =
                ruleRepository.findByTenantIdAndActiveTrueOrderBySequenceOrderAscRuleCodeAsc(tenantId);

        BigDecimal widthM = config.getWidthMm().divide(BigDecimal.valueOf(1000), 4, RoundingMode.HALF_UP);
        BigDecimal heightM = config.getHeightMm().divide(BigDecimal.valueOf(1000), 4, RoundingMode.HALF_UP);
        BigDecimal areaM2 = widthM.multiply(heightM).setScale(4, RoundingMode.HALF_UP);
        BigDecimal perimeterM = widthM.add(heightM).multiply(BigDecimal.valueOf(2)).setScale(4, RoundingMode.HALF_UP);
        long glassLiteCount = Math.max(1L, layers.stream().filter(l -> "GLASS".equalsIgnoreCase(l.getLayerType())).count());
        long cavityCount = layers.stream()
                .filter(l -> "SPACER".equalsIgnoreCase(l.getLayerType()) || "GAS_CAVITY".equalsIgnoreCase(l.getLayerType()))
                .count();
        int drillingCount = config.getDrillingCount() != null ? config.getDrillingCount() : 0;
        int cutoutCount = config.getCutoutCount() != null ? config.getCutoutCount() : 0;

        List<BomComponentDto> bom = new ArrayList<>();
        int lineNo = 1;

        // 1. Layer-derived physical BOM lines (substrates, spacers, gas fills, interlayers)
        for (GlassConfigurationLayerEntity layer : layers) {
            String lType = layer.getLayerType().toUpperCase(Locale.ROOT);
            switch (lType) {
                case "GLASS" -> {
                    String substrateCode = String.format("GLS-%s-%sMM",
                            layer.getGlassType() != null ? layer.getGlassType().toUpperCase(Locale.ROOT) : "CLEAR",
                            layer.getThicknessMm().stripTrailingZeros().toPlainString());
                    String desc = String.format("%smm %s glass%s%s",
                            layer.getThicknessMm().stripTrailingZeros().toPlainString(),
                            layer.getGlassType() != null ? layer.getGlassType() : "Clear",
                            layer.getTint() != null && !layer.getTint().isBlank() ? " (" + layer.getTint() + ")" : "",
                            layer.getCoating() != null && !layer.getCoating().isBlank() ? " [" + layer.getCoating() + "]" : "");
                    bom.add(new BomComponentDto(lineNo++, "GLASS_SUBSTRATE", substrateCode, desc, areaM2, "SQM",
                            "Layer #" + layer.getLayerSequence()));
                }
                case "SPACER", "GAS_CAVITY" -> {
                    if (layer.getSpacerMaterial() != null || layer.getThicknessMm().compareTo(BigDecimal.ZERO) > 0) {
                        String spacerCode = String.format("SPC-%s-%sMM",
                                layer.getSpacerMaterial() != null ? layer.getSpacerMaterial().toUpperCase(Locale.ROOT) : "ALU",
                                layer.getThicknessMm().stripTrailingZeros().toPlainString());
                        bom.add(new BomComponentDto(lineNo++, "SPACER_BAR", spacerCode,
                                spacerCode + " Spacer Frame", perimeterM, "METER",
                                "Cavity #" + layer.getLayerSequence()));
                    }
                    if (layer.getGasFill() != null && !layer.getGasFill().isBlank()
                            && !"AIR".equalsIgnoreCase(layer.getGasFill())) {
                        BigDecimal gasLiters = areaM2.multiply(layer.getThicknessMm()).setScale(3, RoundingMode.HALF_UP);
                        bom.add(new BomComponentDto(lineNo++, "CAVITY_GAS",
                                "GAS-" + layer.getGasFill().toUpperCase(Locale.ROOT),
                                layer.getGasFill() + " Cavity Fill", gasLiters, "LITER",
                                "Cavity #" + layer.getLayerSequence()));
                    }
                }
                case "INTERLAYER" -> {
                    String interlayerType = layer.getInterlayerType() != null ? layer.getInterlayerType().toUpperCase(Locale.ROOT) : "PVB";
                    String interlayerCode = "INT-" + interlayerType + "-" + layer.getThicknessMm().stripTrailingZeros().toPlainString() + "MM";
                    bom.add(new BomComponentDto(lineNo++, "INTERLAYER_FILM", interlayerCode,
                            interlayerType + " Lamination Interlayer", areaM2, "SQM",
                            "Layer #" + layer.getLayerSequence()));
                }
                case "COATING" -> {
                    String coatCode = "COAT-" + (layer.getCoating() != null ? layer.getCoating().toUpperCase(Locale.ROOT) : "LOW_E");
                    bom.add(new BomComponentDto(lineNo++, "SURFACE_COATING", coatCode,
                            "Coating layer", areaM2, "SQM", "Layer #" + layer.getLayerSequence()));
                }
                default -> { /* ignore */ }
            }
        }

        // 2. Evaluate configurable GlassBomRoutingRuleEntity rules for additional BOM components & Routing steps
        List<RoutingStepDto> routing = new ArrayList<>();
        Set<String> seenStagesAndOps = new LinkedHashSet<>();
        int stepSeq = 1;

        for (GlassBomRoutingRuleEntity rule : rules) {
            if (!matchesGlazingType(rule.getGlazingType(), config.getGlazingType())) {
                continue;
            }
            if (!evaluateCondition(rule, config, layers)) {
                continue;
            }

            if (rule.getBomComponentType() != null && !rule.getBomComponentType().isBlank()
                    && rule.getBomMaterialCode() != null && !rule.getBomMaterialCode().isBlank()) {
                BigDecimal qty = evaluateQtyFormula(
                        rule.getQtyFormula(), areaM2, perimeterM, glassLiteCount, cavityCount, drillingCount, cutoutCount);
                if (qty.compareTo(BigDecimal.ZERO) > 0) {
                    bom.add(new BomComponentDto(
                            lineNo++,
                            rule.getBomComponentType(),
                            rule.getBomMaterialCode(),
                            rule.getRuleName(),
                            qty,
                            inferBomUnit(rule.getQtyFormula()),
                            "Rule: " + rule.getRuleCode()
                    ));
                }
            }

            if (rule.getTargetStage() != null && !rule.getTargetStage().isBlank()) {
                StageEnum stage = StageEnum.valueOf(rule.getTargetStage().trim().toUpperCase(Locale.ROOT));
                GlassOperationCatalogEntity op = rule.getOperationCode() != null
                        ? opByCode.get(rule.getOperationCode())
                        : null;
                String opCode = op != null ? op.getOperationCode()
                        : (rule.getOperationCode() != null ? rule.getOperationCode() : "OP_" + stage.name());
                String dedupKey = stage.name() + ":" + opCode;
                if (seenStagesAndOps.add(dedupKey)) {
                    String qtyType = op != null ? op.getQtyType() : "UNIT";
                    BigDecimal multiplier = resolveRoutingMultiplier(qtyType, areaM2, perimeterM, glassLiteCount);
                    int setupMins = op != null && op.getSetupMinutes() != null ? op.getSetupMinutes() : 10;
                    BigDecimal runPerUnit = op != null && op.getRunMinutesPerUnit() != null ? op.getRunMinutesPerUnit() : BigDecimal.valueOf(5);
                    BigDecimal estimatedMins = BigDecimal.valueOf(setupMins).add(runPerUnit.multiply(multiplier))
                            .setScale(2, RoundingMode.HALF_UP);
                    routing.add(new RoutingStepDto(
                            stepSeq++,
                            stage.name(),
                            opCode,
                            op != null ? op.getOperationName() : rule.getRuleName(),
                            op != null ? op.getDefaultWorkCenterCode() : "WC-" + stage.name() + "-01",
                            qtyType,
                            setupMins,
                            runPerUnit,
                            estimatedMins,
                            op != null ? op.getRatePerUnit() : BigDecimal.ZERO
                    ));
                }
            }
        }

        return new BomAndRoutingResult(config.getId(), config.getGlazingType(), bom, routing);
    }

    private void ensureDefaultCatalogAndRules(UUID tenantId) {
        // Always seed default operations and rules so custom rules have baseline matching rules
        seedOperation(tenantId, "OP_CNC_CUT", "CNC Float Cutting", StageEnum.CUTTING, "WC-CUT-01", "LITE", 10, "3.50", "8.00", "ALL");
        seedOperation(tenantId, "OP_EDGE_GRIND", "Edge Grinding & Seaming", StageEnum.GRINDING, "WC-EDG-01", "METER", 8, "1.20", "4.50", "ALL");
        seedOperation(tenantId, "OP_EDGE_POLISH", "Flat Diamond Edge Polishing", StageEnum.POLISHING, "WC-POL-01", "METER", 10, "1.80", "7.50", "ALL");
        seedOperation(tenantId, "OP_CNC_DRILL", "CNC Hole Drilling", StageEnum.DRILLING, "WC-DRL-01", "LITE", 12, "4.00", "12.00", "ALL");
        seedOperation(tenantId, "OP_CNC_NOTCH", "CNC Cutout & Notching", StageEnum.NOTCHING, "WC-NTC-01", "LITE", 15, "6.00", "18.00", "ALL");
        seedOperation(tenantId, "OP_WASH_DRY", "Deionized Glass Washing", StageEnum.WASHING, "WC-WSH-01", "LITE", 5, "1.50", "2.50", "ALL");
        seedOperation(tenantId, "OP_TEMPER_FURNACE", "Convection Tempering Furnace", StageEnum.TEMPERING, "WC-TMP-01", "SQM", 20, "8.00", "22.00", "ALL");
        seedOperation(tenantId, "OP_HEAT_SOAK", "EN 14179 Heat Soak Test", StageEnum.HEAT_SOAKING, "WC-HST-01", "SQM", 30, "120.00", "15.00", "ALL");
        seedOperation(tenantId, "OP_LAMINATE_AUTO", "PVB/SGP Autoclave Lamination", StageEnum.LAMINATION, "WC-LAM-01", "UNIT", 25, "45.00", "35.00", "LAMINATED");
        seedOperation(tenantId, "OP_IGU_SEAL", "IGU Spacer Assembly & Secondary Sealing", StageEnum.IGU, "WC-IGU-01", "UNIT", 15, "10.00", "28.00", "IGU,DOUBLE_IGU,TRIPLE_IGU");
        seedOperation(tenantId, "OP_QC_FINAL", "Final Dimensional & Optical QC", StageEnum.QC, "WC-QC-01", "UNIT", 5, "4.00", "5.00", "ALL");
        seedOperation(tenantId, "OP_PACK_RACK", "A-Frame Rack Packing", StageEnum.PACKING, "WC-PACK-01", "UNIT", 5, "3.00", "4.00", "ALL");

        seedRule(tenantId, "R-010-CUT", "Cut Glass Lites", "ALL", "glazingType", "ALWAYS", null,
                StageEnum.CUTTING.name(), "OP_CNC_CUT", null, null, 10, "LITE_COUNT");
        seedRule(tenantId, "R-020-GRIND", "Edge Grinding", "ALL", "edgeProcessType", "NEQ", "RAW",
                StageEnum.GRINDING.name(), "OP_EDGE_GRIND", null, null, 20, "PERIMETER_M");
        seedRule(tenantId, "R-025-POLISH", "Edge Polishing", "ALL", "edgeProcessType", "CONTAINS", "POLISH",
                StageEnum.POLISHING.name(), "OP_EDGE_POLISH", null, null, 25, "PERIMETER_M");
        seedRule(tenantId, "R-030-DRILL", "Hole Drilling", "ALL", "drillingCount", "GT", "0",
                StageEnum.DRILLING.name(), "OP_CNC_DRILL", null, null, 30, "DRILLING_COUNT");
        seedRule(tenantId, "R-035-NOTCH", "Cutout & Notching", "ALL", "cutoutCount", "GT", "0",
                StageEnum.NOTCHING.name(), "OP_CNC_NOTCH", null, null, 35, "CUTOUT_COUNT");
        seedRule(tenantId, "R-040-WASH", "Pre-Process Wash", "ALL", "glazingType", "ALWAYS", null,
                StageEnum.WASHING.name(), "OP_WASH_DRY", null, null, 40, "LITE_COUNT");
        seedRule(tenantId, "R-050-TEMPER", "Thermal Tempering", "ALL", "temperingRequired", "EQ", "true",
                StageEnum.TEMPERING.name(), "OP_TEMPER_FURNACE", null, null, 50, "AREA_M2");
        seedRule(tenantId, "R-055-HST", "Heat Soak Test", "ALL", "heatSoakRequired", "EQ", "true",
                StageEnum.HEAT_SOAKING.name(), "OP_HEAT_SOAK", null, null, 55, "AREA_M2");
        seedRule(tenantId, "R-060-LAM", "Autoclave Lamination", "LAMINATED", "glazingType", "EQ", "LAMINATED",
                StageEnum.LAMINATION.name(), "OP_LAMINATE_AUTO", null, null, 60, "AREA_M2");
        seedRule(tenantId, "R-070-IGU", "IGU Assembly & Sealant", "IGU,DOUBLE_IGU,TRIPLE_IGU", "glazingType", "ALWAYS", null,
                StageEnum.IGU.name(), "OP_IGU_SEAL", "IGU_SEALANT", "SEAL-POLYSULFIDE", 70, "PERIMETER_M");
        seedRule(tenantId, "R-072-DES", "IGU Molecular Sieve Desiccant", "IGU,DOUBLE_IGU,TRIPLE_IGU", "glazingType", "ALWAYS", null,
                null, null, "DESICCANT", "DES-3A-SIEVE", 72, "PERIMETER_M");
        seedRule(tenantId, "R-090-QC", "Final QC Inspection", "ALL", "glazingType", "ALWAYS", null,
                StageEnum.QC.name(), "OP_QC_FINAL", null, null, 90, "1");
        seedRule(tenantId, "R-100-PACK", "Rack Packing", "ALL", "glazingType", "ALWAYS", null,
                StageEnum.PACKING.name(), "OP_PACK_RACK", "PACKING_PAD", "PAD-CORK-18MM", 100, "LITE_COUNT");
    }

    private void seedOperation(
            UUID tenantId, String code, String name, StageEnum stage, String wc,
            String qtyType, int setup, String run, String rate, String glazingTypes
    ) {
        GlassOperationCatalogEntity op = new GlassOperationCatalogEntity();
        op.setTenantId(tenantId);
        op.setOperationCode(code);
        op.setOperationName(name);
        op.setStage(stage.name());
        op.setDefaultWorkCenterCode(wc);
        op.setQtyType(qtyType);
        op.setSetupMinutes(setup);
        op.setRunMinutesPerUnit(new BigDecimal(run));
        op.setRatePerUnit(new BigDecimal(rate));
        op.setApplicableGlazingTypes(glazingTypes);
        op.setActive(true);
        operationCatalogRepository.save(op);
    }

    private void seedRule(
            UUID tenantId, String code, String name, String glazingType, String attr, String op,
            String val, String stage, String opCode, String bomType, String bomMat, int seq, String formula
    ) {
        GlassBomRoutingRuleEntity rule = new GlassBomRoutingRuleEntity();
        rule.setTenantId(tenantId);
        rule.setRuleCode(code);
        rule.setRuleName(name);
        rule.setGlazingType(glazingType);
        rule.setConditionAttribute(attr);
        rule.setConditionOperator(op);
        rule.setConditionValue(val);
        rule.setTargetStage(stage);
        rule.setOperationCode(opCode);
        rule.setBomComponentType(bomType);
        rule.setBomMaterialCode(bomMat);
        rule.setSequenceOrder(seq);
        rule.setQtyFormula(formula);
        rule.setActive(true);
        ruleRepository.save(rule);
    }

    private boolean matchesGlazingType(String ruleGlazingTypes, String configGlazingType) {
        if (ruleGlazingTypes == null || ruleGlazingTypes.isBlank() || "ALL".equalsIgnoreCase(ruleGlazingTypes.trim())) {
            return true;
        }
        String target = configGlazingType != null ? configGlazingType.trim().toUpperCase(Locale.ROOT) : "";
        for (String token : ruleGlazingTypes.split(",")) {
            if (token.trim().equalsIgnoreCase(target)) {
                return true;
            }
        }
        return false;
    }

    private boolean evaluateCondition(
            GlassBomRoutingRuleEntity rule,
            GlassConfigurationEntity config,
            List<GlassConfigurationLayerEntity> layers
    ) {
        String op = rule.getConditionOperator() != null ? rule.getConditionOperator().toUpperCase(Locale.ROOT) : "EQ";
        if ("ALWAYS".equals(op)) {
            return true;
        }
        String attrVal = resolveAttributeValue(rule.getConditionAttribute(), config, layers);
        String expected = rule.getConditionValue() != null ? rule.getConditionValue().trim() : "";

        return switch (op) {
            case "EQ" -> attrVal.equalsIgnoreCase(expected);
            case "NEQ" -> !attrVal.equalsIgnoreCase(expected);
            case "CONTAINS" -> attrVal.toUpperCase(Locale.ROOT).contains(expected.toUpperCase(Locale.ROOT));
            case "GT" -> compareNumeric(attrVal, expected) > 0;
            case "GTE" -> compareNumeric(attrVal, expected) >= 0;
            case "LT" -> compareNumeric(attrVal, expected) < 0;
            case "LTE" -> compareNumeric(attrVal, expected) <= 0;
            default -> false;
        };
    }

    private String resolveAttributeValue(
            String attr,
            GlassConfigurationEntity config,
            List<GlassConfigurationLayerEntity> layers
    ) {
        if (attr == null) return "";
        return switch (attr) {
            case "glazingType" -> nonNull(config.getGlazingType());
            case "shape" -> nonNull(config.getShape());
            case "edgeProcessType" -> nonNull(config.getEdgeProcessType());
            case "temperingRequired" -> Boolean.toString(config.isTemperingRequired());
            case "heatSoakRequired" -> Boolean.toString(config.isHeatSoakRequired());
            case "drillingCount" -> String.valueOf(config.getDrillingCount() != null ? config.getDrillingCount() : 0);
            case "cutoutCount" -> String.valueOf(config.getCutoutCount() != null ? config.getCutoutCount() : 0);
            case "totalThicknessMm" -> config.getTotalThicknessMm() != null ? config.getTotalThicknessMm().toPlainString() : "0";
            case "hasCoating" -> Boolean.toString(layers.stream().anyMatch(l -> l.getCoating() != null && !l.getCoating().isBlank()));
            case "gasFill" -> layers.stream().map(GlassConfigurationLayerEntity::getGasFill).filter(Objects::nonNull).findFirst().orElse("");
            default -> "";
        };
    }

    private int compareNumeric(String a, String b) {
        try {
            return new BigDecimal(a).compareTo(new BigDecimal(b));
        } catch (NumberFormatException ex) {
            return a.compareToIgnoreCase(b);
        }
    }

    private BigDecimal evaluateQtyFormula(
            String formula,
            BigDecimal areaM2,
            BigDecimal perimeterM,
            long liteCount,
            long cavityCount,
            int drillingCount,
            int cutoutCount
    ) {
        if (formula == null || formula.isBlank()) return BigDecimal.ONE;
        return switch (formula.trim().toUpperCase(Locale.ROOT)) {
            case "AREA_M2" -> areaM2;
            case "PERIMETER_M" -> perimeterM.multiply(BigDecimal.valueOf(Math.max(1L, cavityCount)));
            case "LITE_COUNT" -> BigDecimal.valueOf(liteCount);
            case "CAVITY_COUNT" -> BigDecimal.valueOf(cavityCount);
            case "DRILLING_COUNT" -> BigDecimal.valueOf(drillingCount);
            case "CUTOUT_COUNT" -> BigDecimal.valueOf(cutoutCount);
            default -> {
                try {
                    yield new BigDecimal(formula.trim());
                } catch (NumberFormatException ex) {
                    yield BigDecimal.ONE;
                }
            }
        };
    }

    private String inferBomUnit(String formula) {
        if (formula == null) return "UNIT";
        return switch (formula.trim().toUpperCase(Locale.ROOT)) {
            case "AREA_M2" -> "SQM";
            case "PERIMETER_M" -> "METER";
            default -> "UNIT";
        };
    }

    private BigDecimal resolveRoutingMultiplier(
            String qtyType,
            BigDecimal areaM2,
            BigDecimal perimeterM,
            long liteCount
    ) {
        return switch (qtyType != null ? qtyType.toUpperCase(Locale.ROOT) : "UNIT") {
            case "LITE" -> BigDecimal.valueOf(liteCount);
            case "SQM" -> areaM2;
            case "METER" -> perimeterM;
            default -> BigDecimal.ONE;
        };
    }

    private String nonNull(String s) {
        return s != null ? s : "";
    }
}
