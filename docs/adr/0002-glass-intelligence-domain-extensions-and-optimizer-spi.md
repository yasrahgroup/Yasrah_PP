# ADR-0002: Glass Intelligence Domain Extensions & Replaceable Cutting Optimizer SPI

- **Status**: Accepted
- **Date**: 2026-12-08
- **Extends**: ADR-0001 (`0001-modular-monolith-and-tenancy.md`)

## Context
Evolving YASRAH GLASS ERP/MES into YASRAH GLASS INTELLIGENCE requires Domain B capabilities (Glass Configuration Engine, AI Glass Cutting & Yield Optimization with remnant tracking and machine export, Finite-Capacity Production Planning, Digital Glass Passport, Quality Intelligence, and Manufacturing Cost Intelligence).

In the baseline repository:
- `glassengineering` owns `ProductEntity`, `EngineeringDesignRevisionEntity`, `GlassCuttingPatternEntity`, and `GlassCuttingPatternPartEntity`, while `ProductController` hardcodes 3 routing templates (`TEMPERED`, `IGU`, `LAMINATED`) and `glass3dstudio` models visual multi-layer glazing.
- `apps/web/src/modules/glass-engineering/utilities/cuttingOptimizer.ts` performs client-side single-pattern MaxRects nesting in the browser only.
- `V15__estimation_costing_module.sql` already created `cutting_optimization_runs` (referencing unused `estimations`) and `raw_material_consumption`, while `EstimationService` uses `V16` `estimation_records`.
- `production` owns `JobCardEntity`, `ScanEventEntity`, `MachineEntity`, `ProductionScheduleEntity`, and `WorkCenterDowntimeEntity`.
- `qualitymanagement` owns `QcInspectionEntity`, `ReworkItemEntity`, `QcInspectionTemplateEntity`, and `QcDefectCategoryEntity`.

Creating duplicate top-level modules or duplicate estimation/stock tables would violate R2 and fragment domain ownership.

## Decisions
1. **Extend Existing Spring Modulith Modules (Zero Duplicate Modules/Tables):**
   - **Glass Configuration Engine** is implemented inside `com.project.modules.glassengineering` (`glass_configurations`, `glass_configuration_layers`, `glass_operation_catalog`, `glass_bom_routing_rules`), linked by ID from `glass3dstudio` and `estimation` via `@NamedInterface("api")` ports (`GlassConfigurationPort`).
   - **V15 Table Reconciliation:** Rather than creating a third optimization table, `V41` re-points `cutting_optimization_runs.estimation_id` to `estimation_records(id)` and wires `cutting_optimization_runs` + `raw_material_consumption` with fail-closed RLS (`V36` pattern) and `glass_remnants` in `inventory`.
   - **Finite-Capacity Planning & Digital Glass Passport** extend `com.project.modules.production` (`shift_calendars`, `furnace_batch_profiles`, `production_schedule_allocations`, `glass_passports`, `glass_passport_events`).
   - **Quality Intelligence & Manufacturing Cost Intelligence** extend `com.project.modules.qualitymanagement` (`ncr_reports`, `qc_inspection_results`) and `com.project.modules.finance` (`manufacturing_cost_ledgers`, `manufacturing_cost_lines` exposed via `finance.api` `@NamedInterface("api")`).
2. **Replaceable `CuttingOptimizationEngine` SPI:**
   - Define a pure Java Service Provider Interface `CuttingOptimizationEngine` in `com.project.modules.glassengineering.api` returning deterministic `OptimizationResult` (sheet layouts, multi-order piece assignments, remnant candidates, yield %, waste %).
   - Provide built-in deterministic implementations (`MaxRectsOptimizationEngine`, `GuillotineBatchOptimizationEngine`) and allow external solver/AI optimizer adapters (e.g., MILP/heuristic microservice or vendor library) to be registered by `engineCode` without altering domain services or persistence entities.
3. **Replaceable `MachineExportAdapter` SPI:**
   - Define `MachineExportAdapter` (`DxfCuttingExportAdapter`, `CsvCuttingExportAdapter`, `OptimaMachineExportAdapter`) keyed by format code and persisted in `cutting_machine_exports` for reproducible CNC/cutting-table output.
4. **DTO-Only APIs & Optimistic Locking:**
   - All new and refactored Domain B controllers (`ProductionPlanningController`, `QcExtensionController`, `GlassConfigurationController`, `CuttingOptimizationController`, `GlassPassportController`, `ManufacturingCostController`) accept/return Java `record` DTOs exclusively and enforce `@Version` optimistic locking on stock/remnants/schedules/passports/NCRs/cost ledgers.

## Consequences
- **Positive:** Preserves the 25-module Spring Modulith baseline during M1–M2, eliminates browser-only optimizer drift, reuses existing `V15` optimization tables cleanly, and keeps optimization algorithms and CNC machine formats decoupled behind testable SPIs.
- **Trade-off:** Requires reconciling `V15` `cutting_optimization_runs` FK and `V36` RLS coverage in `V41` before enabling `CUTTING_OPTIMIZATION_AI`.

## Verification
- `ArchitectureTest` and `npm run audit:boundaries` confirm zero forbidden cross-module repository imports.
- `CuttingOptimizationEngineTest` verifies multi-order nesting, remnant selection/creation, `@Version` conflict handling, and deterministic DXF/CSV/Optima export generation.
- `RlsEnforcementTest` (Testcontainers PostgreSQL) verifies fail-closed RLS on all `V40`–`V44` tables and reused `V15` tables.
