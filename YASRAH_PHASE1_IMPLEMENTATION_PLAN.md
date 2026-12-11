# Yasrah Phase 1 Implementation Plan: Glass Industry Competitiveness (P0)

## Overview
Phase 1 delivers the **Glass Industry Competitiveness** capabilities as specified in the roadmap. This plan follows the dependency-aware approach: each capability builds on verified foundations, with explicit RLS compliance checks at each step.

## Phase 1 Capabilities (Priority P0)

| Capability | Classification | Dependencies | Estimated Effort |
|---|---|---|---|
| 1. Glass Configuration Engine | PARTIAL → COMPLETE | None (foundation) | HIGH |
| 2. AI Glass Cutting Optimization | MISSING → COMPLETE | Glass Configuration Engine | VERY HIGH |
| 3. Advanced Production Planning | PARTIAL → COMPLETE | Glass Configuration Engine, Machines table (V17) | MODERATE |
| 4. Manufacturing Cost Intelligence | PARTIAL → COMPLETE | Glass Configuration Engine, Production Planning | MODERATE-HIGH |
| 5. White-Label Portals | PARTIAL → COMPLETE | Tenancy domain resolution (existing) | MODERATE |

---

## Capability 1: Glass Configuration Engine

### Business Objective
Configure single/double/triple glazing with all glass parameters (thickness, type, tint, coatings, spacer, gas filling, lamination, tempering, edge processing, drilling). Generate validated BOM and production routing.

### Database Changes (Migration V37)

```sql
-- V37__glass_configuration_engine.sql
CREATE TABLE glass_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    configuration_type VARCHAR(50) NOT NULL, -- SINGLE, DOUBLE, TRIPLE
    glass_spec JSONB NOT NULL, -- {layers: [{thickness, type, tint, coating, ...}], spacer: {...}, gas: {...}}
    lamination_spec JSONB,
    tempering_requirements JSONB,
    edge_processing JSONB,
    drilling_cutouts JSONB,
    is_template BOOLEAN DEFAULT false,
    version INTEGER DEFAULT 1,
    status VARCHAR(20) DEFAULT 'DRAFT', -- DRAFT, ACTIVE, ARCHIVED
    created_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_glass_configurations_tenant_id ON glass_configurations(tenant_id);
CREATE INDEX idx_glass_configurations_status ON glass_configurations(tenant_id, status);
CREATE INDEX idx_glass_configurations_is_template ON glass_configurations(tenant_id, is_template);
CREATE INDEX idx_glass_configurations_glass_spec_gin ON glass_configurations USING GIN (glass_spec);

-- Extend glass_cutting_pattern_parts with configuration reference
ALTER TABLE glass_cutting_pattern_parts ADD COLUMN glass_configuration_id UUID REFERENCES glass_configurations(id);
CREATE INDEX idx_glass_cutting_pattern_parts_config ON glass_cutting_pattern_parts(glass_configuration_id);

-- RLS Policies (V36 fail-closed enforcement)
ALTER TABLE glass_configurations ENABLE ROW LEVEL SECURITY;

CREATE POLICY glass_configurations_tenant_isolation ON glass_configurations
    FOR ALL
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

-- log_rls_access_auto trigger (auto-applied by V36 migration function)
```

### Backend Services (glassengineering module)

**New Service Classes:**
- `GlassConfigurationService` - CRUD, validation, versioning
- `GlassConfigurationValidator` - Technical validation (min/max thickness, compatible coatings, etc.)
- `GlassBomGenerator` - Generates BOM from configuration
- `GlassRoutingGenerator` - Generates production routing from configuration

**New REST Endpoints:**
```
GET    /glassengineering/configurations           - List (paginated, filtered)
POST   /glassengineering/configurations           - Create
GET    /glassengineering/configurations/{id}      - Get by ID
PUT    /glassengineering/configurations/{id}      - Update
DELETE /glassengineering/configurations/{id}      - Soft delete
POST   /glassengineering/configurations/{id}/validate - Technical validation
POST   /glassengineering/configurations/{id}/bom  - Generate BOM
POST   /glassengineering/configurations/{id}/routing - Generate routing
POST   /glassengineering/configurations/{id}/clone - Create new version
GET    /glassengineering/configurations/templates - List templates
```

**DTOs:**
- `GlassConfigurationDTO` - Full configuration with all specs
- `GlassConfigurationCreateDTO` - Create request
- `GlassConfigurationUpdateDTO` - Update request
- `GlassConfigurationValidationResultDTO` - Validation errors/warnings
- `BomItemDTO` - BOM line item
- `RoutingStepDTO` - Production routing step

### Frontend UI (glassengineering module)

**New Components:**
- `GlassConfiguratorPage` - Main configuration UI (replaces/extends GlassConfigurator in glass3dstudio)
- `ConfigurationListPage` - List with create/edit/delete
- `ConfigurationForm` - Form with layer builder, spacer/gas selector, lamination panel, tempering, edge, drilling
- `ConfigurationPreview` - Visual preview of configuration
- `BomRoutingPreview` - Display generated BOM and routing

**Integration:**
- Connect to existing `CuttingOptimizationPage` - use configuration glass_spec for optimization
- Connect to `EstimationPage` - use configuration for cost calculation

### Security
- All endpoints require `glassengineering:read` / `glassengineering:write` permissions
- RLS enforces tenant isolation at database level
- Platform super-admin bypass via `has_platform_super_admin_role()` (V36)

### Testing
- Unit: ConfigurationValidator, BomGenerator, RoutingGenerator
- Integration: CRUD endpoints with tenant isolation
- Testcontainers: RLS enforcement on glass_configurations table

---

## Capability 2: AI Glass Cutting Optimization

### Business Objective
Replaceable optimization engine abstraction with multi-order optimization, remnant tracking, offcut reuse, thickness-specific optimization, coating/orientation constraints, machine-compatible output adapters.

### Database Changes (Migration V38)

```sql
-- V38__cutting_optimization_engine.sql
CREATE TABLE cutting_optimization_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    configuration_id UUID REFERENCES glass_configurations(id),
    source_type VARCHAR(20) NOT NULL, -- SINGLE_ORDER, MULTI_ORDER, STOCK_REPLENISHMENT
    source_order_ids UUID[],
    stock_sheet_ids UUID[], -- References to available stock sheets
    optimization_parameters JSONB NOT NULL, -- {allow_rotation, kerf_mm, trim_margin_mm, max_nesting_depth}
    status VARCHAR(20) DEFAULT 'PENDING', -- PENDING, RUNNING, COMPLETED, FAILED
    engine_used VARCHAR(50), -- 'MAXIMAL_RECTANGLE', 'GUILLOTINE', 'BEST_FIT', 'CUSTOM_ML'
    created_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE cutting_optimization_patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    job_id UUID NOT NULL REFERENCES cutting_optimization_jobs(id),
    pattern_index INTEGER NOT NULL,
    stock_sheet_id UUID NOT NULL,
    stock_dimensions JSONB NOT NULL, -- {width_mm, height_mm, thickness_mm}
    parts JSONB NOT NULL, -- [{part_id, x, y, rotation, width, height, configuration_layer}]
    yield_percent DECIMAL(5,2) NOT NULL,
    waste_area_mm2 BIGINT NOT NULL,
    offcuts JSONB, -- Remnant tracking: [{x, y, width, height, area_mm2, reusable}]
    machine_output JSONB, -- Adapter-specific output (CNC code, etc.)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE remnant_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    source_job_id UUID REFERENCES cutting_optimization_jobs(id),
    source_pattern_id UUID REFERENCES cutting_optimization_patterns(id),
    dimensions JSONB NOT NULL, -- {width_mm, height_mm, thickness_mm, area_mm2}
    configuration_id UUID REFERENCES glass_configurations(id),
    location VARCHAR(100), -- Rack/bin location
    status VARCHAR(20) DEFAULT 'AVAILABLE', -- AVAILABLE, RESERVED, USED, SCRAPPED
    reserved_for_job_id UUID REFERENCES cutting_optimization_jobs(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    used_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_cutting_optimization_jobs_tenant ON cutting_optimization_jobs(tenant_id);
CREATE INDEX idx_cutting_optimization_jobs_status ON cutting_optimization_jobs(tenant_id, status);
CREATE INDEX idx_cutting_optimization_patterns_job ON cutting_optimization_patterns(job_id);
CREATE INDEX idx_remnant_inventory_tenant_status ON remnant_inventory(tenant_id, status);
CREATE INDEX idx_remnant_inventory_dimensions ON remnant_inventory USING GIN (dimensions);

-- RLS Policies
ALTER TABLE cutting_optimization_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE cutting_optimization_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE remnant_inventory ENABLE ROW LEVEL SECURITY;

CREATE POLICY cutting_jobs_tenant_isolation ON cutting_optimization_jobs
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY cutting_patterns_tenant_isolation ON cutting_optimization_patterns
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY remnant_inventory_tenant_isolation ON remnant_inventory
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
```

### Backend Services (new module: `cuttingoptimization`)

**Module Structure:**
```
cuttingoptimization/
├── domain/
│   ├── model/
│   │   ├── CuttingOptimizationJobEntity.java
│   │   ├── CuttingOptimizationPatternEntity.java
│   │   └── RemnantInventoryEntity.java
│   └── service/
│       └── OptimizationEngine.java (interface)
├── application/
│   └── service/
│       ├── CuttingOptimizationService.java
│       ├── RemnantManagementService.java
│       └── MachineAdapterRegistry.java
├── infrastructure/
│   ├── repository/
│   │   ├── CuttingOptimizationJobRepository.java
│   │   ├── CuttingOptimizationPatternRepository.java
│   │   └── RemnantInventoryRepository.java
│   ├── optimizer/
│   │   ├── MaximalRectangleOptimizer.java
│   │   ├── GuillotineOptimizer.java
│   │   ├── BestFitOptimizer.java
│   │   └── CustomMlOptimizer.java (placeholder)
│   └── adapter/
│       ├── MachineAdapter.java (interface)
│       ├── BystronicAdapter.java
│       ├── LisecAdapter.java
│       ├── IntermacAdapter.java
│       └── GenericCsvAdapter.java
└── api/
    └── CuttingOptimizationController.java
```

**Engine Abstraction (Core Requirement):**
```java
public interface OptimizationEngine {
    OptimizationResult optimize(OptimizationInput input);
    String getEngineId();
    String getEngineName();
    Set<String> getSupportedConstraints();
}

public class OptimizationInput {
    List<StockSheet> stockSheets;
    List<Part> parts;
    OptimizationParameters parameters;
    List<Remnant> availableRemnants; // For offcut reuse
}

public class OptimizationResult {
    List<OptimizationPattern> patterns;
    BigDecimal overallYieldPercent;
    List<Remnant> generatedRemnants;
    Map<String, Object> engineMetadata;
}
```

**REST Endpoints:**
```
POST   /cutting-optimization/jobs              - Create and run optimization job
GET    /cutting-optimization/jobs              - List jobs
GET    /cutting-optimization/jobs/{id}         - Get job with patterns
GET    /cutting-optimization/jobs/{id}/patterns - Get patterns for job
POST   /cutting-optimization/jobs/{id}/rerun   - Re-run with different parameters
GET    /cutting-optimization/remnants          - List available remnants
POST   /cutting-optimization/remnants/reserve  - Reserve remnant for job
GET    /cutting-optimization/engines           - List available optimization engines
GET    /cutting-optimization/adapters          - List machine output adapters
```

### Frontend UI (cuttingoptimization module)

**New Components:**
- `OptimizationJobPage` - Create job, select orders/configurations, choose engine, view results
- `OptimizationResultViewer` - Visual pattern display (extends existing CuttingOptimizationPage SVG)
- `RemnantInventoryPage` - Track available offcuts, filter by dimensions
- `EngineSelector` - Choose optimization algorithm
- `MachineAdapterConfig` - Configure output format for specific machines

### Integration Points
- Consumes `GlassConfigurationEngine` glass_spec for part dimensions
- Feeds `Advanced Production Planning` with optimized patterns
- Feeds `Manufacturing Cost Intelligence` with yield/waste data
- Outputs to `Machine Integration Platform` (future) via adapters

### Testing
- Unit: Each optimizer implementation, remnant tracking logic
- Integration: Multi-order optimization, remnant reuse scenarios
- Testcontainers: RLS on all three tables; engine registry

---

## Capability 3: Advanced Production Planning

### Business Objective
Finite-capacity scheduling with machine availability, production routing, furnace capacity planning, shift planning, priority orders, delivery commitments, bottleneck identification, dynamic rescheduling, production load visualization, ECT.

### Database Changes (Migration V39)

```sql
-- V39__advanced_production_planning.sql
-- Extend existing machines table (V17)
ALTER TABLE machines ADD COLUMN IF NOT EXISTS machine_type VARCHAR(50); -- CUTTING, TEMPERING, LAMINATING, IGU_LINE, EDGE_PROCESSING, DRILLING, WASHING
ALTER TABLE machines ADD COLUMN IF NOT EXISTS furnace_capacity_sqm_per_hour DECIMAL(10,2);
ALTER TABLE machines ADD COLUMN IF NOT EXISTS setup_time_minutes INTEGER DEFAULT 0;
ALTER TABLE machines ADD COLUMN IF NOT EXISTS maintenance_windows JSONB; -- [{day_of_week, start_time, end_time}]
ALTER TABLE machines ADD COLUMN IF NOT EXISTS shift_assignments JSONB; -- [{shift_id, priority}]

CREATE TABLE shift_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    name VARCHAR(255) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    days_of_week INTEGER[], -- 1=Mon ... 7=Sun
    assigned_machine_ids UUID[],
    capacity_multiplier DECIMAL(3,2) DEFAULT 1.0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE production_schedule_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    production_order_id UUID NOT NULL,
    job_card_id UUID,
    machine_id UUID NOT NULL REFERENCES machines(id),
    shift_plan_id UUID REFERENCES shift_plans(id),
    scheduled_start TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_end TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start TIMESTAMP WITH TIME ZONE,
    actual_end TIMESTAMP WITH TIME ZONE,
    sequence_number INTEGER NOT NULL,
    status VARCHAR(20) DEFAULT 'SCHEDULED', -- SCHEDULED, IN_PROGRESS, COMPLETED, DELAYED, CANCELLED
    priority INTEGER DEFAULT 0,
    ect_minutes INTEGER, -- Estimated Completion Time
    bottleneck_flag BOOLEAN DEFAULT false,
    bottleneck_reason VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE bottleneck_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    machine_id UUID REFERENCES machines(id),
    schedule_event_id UUID REFERENCES production_schedule_events(id),
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    resolved_at TIMESTAMP WITH TIME ZONE,
    severity VARCHAR(20), -- LOW, MEDIUM, HIGH, CRITICAL
    description TEXT,
    impact_analysis JSONB,
    resolution_notes TEXT
);

CREATE INDEX idx_production_schedule_events_tenant ON production_schedule_events(tenant_id);
CREATE INDEX idx_production_schedule_events_machine_time ON production_schedule_events(machine_id, scheduled_start, scheduled_end);
CREATE INDEX idx_production_schedule_events_order ON production_schedule_events(production_order_id);
CREATE INDEX idx_production_schedule_events_status ON production_schedule_events(tenant_id, status);
CREATE INDEX idx_shift_plans_tenant ON shift_plans(tenant_id);
CREATE INDEX idx_bottleneck_incidents_tenant ON bottleneck_incidents(tenant_id);

-- RLS Policies
ALTER TABLE shift_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_schedule_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE bottleneck_incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY shift_plans_tenant_isolation ON shift_plans
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY schedule_events_tenant_isolation ON production_schedule_events
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY bottleneck_incidents_tenant_isolation ON bottleneck_incidents
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
```

### Backend Services (production module extensions)

**New Services:**
- `FiniteCapacityScheduler` - Core scheduling algorithm
- `ShiftPlanningService` - Shift CRUD, capacity calculation
- `BottleneckDetectionService` - Analyzes schedule for bottlenecks
- `DynamicReschedulingService` - Handles priority changes, delays
- `EctCalculationService` - Estimated completion time per order

**Scheduling Algorithm (Simplified):**
```java
public class FiniteCapacityScheduler {
    public ScheduleResult schedule(List<ProductionOrder> orders, 
                                   List<Machine> machines,
                                   List<ShiftPlan> shifts,
                                   SchedulingParameters params) {
        // 1. Sort orders by priority, delivery date
        // 2. For each order, get routing from GlassConfigurationEngine
        // 3. For each routing step, find available machine capacity
        // 4. Apply furnace capacity constraints for tempering/lamination
        // 5. Generate schedule events with ECT
        // 6. Detect bottlenecks (overutilized machines, missed deliveries)
        // 7. Return schedule with bottleneck flags
    }
}
```

**REST Endpoints (extend existing production):**
```
GET    /production/schedules                    - List schedules
POST   /production/schedules/generate           - Generate new schedule
GET    /production/schedules/{id}               - Get schedule with events
PUT    /production/schedules/{id}               - Update schedule (manual adjust)
POST   /production/schedules/{id}/reschedule    - Dynamic reschedule
GET    /production/shifts                       - List shift plans
POST   /production/shifts                       - Create shift plan
GET    /production/bottlenecks                  - List bottleneck incidents
GET    /production/ect/{orderId}                - Get ECT for order
GET    /production/load                         - Get production load visualization data
```

### Frontend UI (production module)

**New Components:**
- `ProductionSchedulingPage` - Gantt-style schedule visualization
- `ShiftPlannerPage` - Shift creation and machine assignment
- `BottleneckDashboard` - Real-time bottleneck list with severity
- `EctTracker` - ECT display on job cards and orders
- `ProductionLoadChart` - Machine utilization over time

### Integration Points
- Consumes `GlassConfigurationEngine` routing output
- Consumes `CuttingOptimization` patterns for cutting stage scheduling
- Feeds `Manufacturing Cost Intelligence` with actual vs planned time
- Integrates with existing `JobCard` and `WorkCenter` entities

---

## Capability 4: Manufacturing Cost Intelligence

### Business Objective
Cost by production order, product, glass lite, sqm, machine, process, customer, project. Raw material, labour, energy, consumables, wastage, rework, packaging, transport. Planned vs actual.

### Database Changes (Migration V40)

```sql
-- V40__manufacturing_cost_intelligence.sql
CREATE TABLE cost_aggregates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    aggregate_level VARCHAR(20) NOT NULL, -- ORDER, PRODUCT, LITE, SQM, MACHINE, PROCESS, CUSTOMER, PROJECT
    aggregate_id UUID NOT NULL, -- References the entity at that level
    cost_category VARCHAR(30) NOT NULL, -- RAW_MATERIAL, LABOUR, ENERGY, CONSUMABLES, WASTAGE, REWORK, PACKAGING, TRANSPORT
    planned_amount DECIMAL(15,4) DEFAULT 0,
    actual_amount DECIMAL(15,4) DEFAULT 0,
    variance_amount DECIMAL(15,4) GENERATED ALWAYS AS (actual_amount - planned_amount) STORED,
    variance_percent DECIMAL(6,2) GENERATED ALWAYS AS (
        CASE WHEN planned_amount != 0 
             THEN ((actual_amount - planned_amount) / planned_amount) * 100 
             ELSE NULL END
    ) STORED,
    currency VARCHAR(3) DEFAULT 'AED',
    period_start DATE,
    period_end DATE,
    calculated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    metadata JSONB -- Additional context (machine_id, process_type, etc.)
);

CREATE TABLE cost_planned_actuals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    production_order_id UUID NOT NULL,
    job_card_id UUID,
    operation_run_id UUID,
    cost_category VARCHAR(30) NOT NULL,
    planned_quantity DECIMAL(10,4),
    planned_unit_cost DECIMAL(10,4),
    planned_total DECIMAL(15,4),
    actual_quantity DECIMAL(10,4),
    actual_unit_cost DECIMAL(10,4),
    actual_total DECIMAL(15,4),
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    recorded_by UUID
);

CREATE TABLE machine_costs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    machine_id UUID NOT NULL REFERENCES machines(id),
    cost_type VARCHAR(20) NOT NULL, -- ENERGY, MAINTENANCE, CONSUMABLES, DEPRECIATION
    cost_per_hour DECIMAL(10,4) NOT NULL,
    currency VARCHAR(3) DEFAULT 'AED',
    effective_from TIMESTAMP WITH TIME ZONE NOT NULL,
    effective_to TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE energy_consumption (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    machine_id UUID REFERENCES machines(id),
    production_order_id UUID,
    job_card_id UUID,
    consumption_kwh DECIMAL(10,4) NOT NULL,
    cost_per_kwh DECIMAL(10,4),
    total_cost DECIMAL(15,4),
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    source VARCHAR(20) DEFAULT 'MANUAL', -- MANUAL, IOT, ESTIMATED
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX idx_cost_aggregates_tenant_level ON cost_aggregates(tenant_id, aggregate_level, aggregate_id);
CREATE INDEX idx_cost_aggregates_period ON cost_aggregates(tenant_id, period_start, period_end);
CREATE INDEX idx_cost_planned_actuals_order ON cost_planned_actuals(production_order_id);
CREATE INDEX idx_machine_costs_machine ON machine_costs(machine_id, effective_from);
CREATE INDEX idx_energy_consumption_machine ON energy_consumption(machine_id, recorded_at);

-- RLS Policies
ALTER TABLE cost_aggregates ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_planned_actuals ENABLE ROW LEVEL SECURITY;
ALTER TABLE machine_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE energy_consumption ENABLE ROW LEVEL SECURITY;

CREATE POLICY cost_aggregates_tenant_isolation ON cost_aggregates
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY cost_planned_actuals_tenant_isolation ON cost_planned_actuals
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY machine_costs_tenant_isolation ON machine_costs
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY energy_consumption_tenant_isolation ON energy_consumption
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
```

### Backend Services (new module: `costing` or extend `finance`)

**New Services:**
- `CostAggregationService` - Rollup costs by all dimensions
- `PlannedActualComparisonService` - Variance analysis
- `CostCalculationEngine` - Cost from BOM, routing, actual production data
- `MachineCostService` - Machine cost rates and energy consumption

**Cost Rollup Logic:**
```java
public class CostAggregationService {
    public CostAggregate calculateOrderCosts(UUID productionOrderId) {
        // 1. Get BOM from GlassConfigurationEngine → raw material costs
        // 2. Get routing from GlassConfigurationEngine → labour/machine time estimates
        // 3. Get actual operation_runs → actual labour/machine time
        // 4. Get QC rework_items → rework costs
        // 5. Get dispatch_notes → packaging/transport costs
        // 6. Get energy_consumption → energy costs
        // 7. Roll up by dimension (order, product, lite, sqm, machine, process, customer, project)
    }
}
```

**REST Endpoints:**
```
GET    /costing/aggregates                      - List aggregates (filterable)
GET    /costing/aggregates/{id}                 - Get aggregate detail
GET    /costing/orders/{orderId}/profitability  - Profitability by order
GET    /costing/products/{productId}/profitability - Profitability by product
GET    /costing/machines/{machineId}/costs      - Machine cost breakdown
GET    /costing/projects/{projectId}/costs      - Project cost breakdown
GET    /costing/variances                       - Variance analysis (planned vs actual)
POST   /costing/machine-costs                   - Set machine cost rates
POST   /costing/energy-consumption              - Record energy consumption
```

### Frontend UI (costing module or extend finance)

**New Components:**
- `CostDashboard` - KPIs: total cost, variance, top cost drivers
- `ProfitabilityAnalyzer` - By order/product/lite/machine/process/customer/project
- `VarianceReport` - Planned vs actual with drill-down
- `MachineCostConfig` - Set machine cost rates
- `EnergyConsumptionTracker` - Record/visualize energy usage

### Integration Points
- Consumes `GlassConfigurationEngine` BOM and routing
- Consumes `Advanced Production Planning` actual times
- Consumes `CuttingOptimization` yield/waste for material cost accuracy
- Feeds `Business Performance Intelligence` dashboards
- Future: `Machine Integration Platform` → energy_consumption via IoT

---

## Capability 5: White-Label Portals

### Business Objective
Configurable branding, organization-specific domains, logos, themes, portal configuration. Extends existing domain resolution in TenantFilter.

### Database Changes (Migration V41)

```sql
-- V41__white_label_portals.sql
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_theme VARCHAR(50) DEFAULT 'default';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_logo_url VARCHAR(500);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_favicon_url VARCHAR(500);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_primary_color VARCHAR(7); -- Hex color
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_secondary_color VARCHAR(7);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_custom_css TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_login_background_url VARCHAR(500);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_company_name VARCHAR(255);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_support_email VARCHAR(255);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_support_phone VARCHAR(50);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_terms_url VARCHAR(500);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS portal_privacy_url VARCHAR(500);

CREATE TABLE white_label_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) UNIQUE,
    theme_config JSONB NOT NULL, -- Full theme tokens override
    component_overrides JSONB, -- Per-component style overrides
    email_templates JSONB, -- Branded email templates
    portal_features JSONB, -- Feature flags for portal
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX idx_tenants_custom_domain ON tenants(custom_domain) WHERE custom_domain IS NOT NULL;
CREATE INDEX idx_white_label_configs_tenant ON white_label_configurations(tenant_id);

-- RLS Policies
ALTER TABLE white_label_configurations ENABLE ROW LEVEL SECURITY;

CREATE POLICY white_label_configs_tenant_isolation ON white_label_configurations
    FOR ALL USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
```

### Backend Services (extend `platformadmin` or `tenancy`)

**New Services:**
- `WhiteLabelConfigurationService` - CRUD for white-label config
- `ThemeTokenService` - Resolves theme tokens for tenant (CSS variables)
- `PortalDomainService` - Validates custom domains, generates SSL certs (Let's Encrypt integration)

**REST Endpoints:**
```
GET    /platform-admin/tenants/{id}/white-label      - Get white-label config
PUT    /platform-admin/tenants/{id}/white-label      - Update white-label config
GET    /platform-admin/tenants/{id}/theme-tokens     - Get resolved CSS variables
POST   /platform-admin/tenants/{id}/domain/validate  - Validate custom domain
POST   /platform-admin/tenants/{id}/domain/provision - Provision custom domain (SSL)
GET    /white-label/config                            - Current tenant's config (for frontend)
```

### Frontend Integration

**Theme System Integration:**
- Extend `tokens.css` with tenant-specific CSS variables loaded at runtime
- `AppShell` loads tenant theme on mount
- `Topbar` displays tenant logo/colors
- Login page uses tenant branding

**Implementation:**
```typescript
// New hook in platform/ui
export function useTenantTheme() {
  const [theme, setTheme] = useState<ThemeTokens>(defaultTheme);
  
  useEffect(() => {
    // Fetch from /white-label/config or /platform-admin/tenants/{id}/theme-tokens
    fetchTheme().then(setTheme);
  }, []);
  
  // Apply to document.documentElement.style
  useEffect(() => {
    Object.entries(theme).forEach(([key, value]) => {
      document.documentElement.style.setProperty(key, value);
    });
  }, [theme]);
  
  return theme;
}
```

### Integration Points
- `TenantFilter` already resolves tenant by Host header → zero new infrastructure
- `PlatformAdminPage` gets white-label management UI
- All portal pages (Customer Self-Service, Dealer Portal, Architect Portal) inherit branding

---

## V36 RLS Compliance Verification Checklist (Every Migration)

For **each new migration (V37-V41)**, the following must be verified:

### Migration-Time Verification (V36 Standard)
- [ ] All new tables have `tenant_id UUID NOT NULL REFERENCES tenants(id)`
- [ ] All new tables have `ENABLE ROW LEVEL SECURITY`
- [ ] All new tables have `CREATE POLICY ... USING (rls_tenant_isolation_check(tenant_id)) WITH CHECK (rls_tenant_isolation_check(tenant_id))`
- [ ] All new tables have indexes on `tenant_id` (and composite indexes for query patterns)
- [ ] `log_rls_access_auto` trigger automatically applied (V36 function handles this)

### Code-Level Verification
- [ ] All new JPA entities have `@Column(name = "tenant_id", nullable = false)` 
- [ ] All new repositories extend `TenantAwareRepository` or include tenant_id in queries
- [ ] All new service methods validate tenant context before operations
- [ ] All new REST controllers have `@PreAuthorize` or permission checks

### Test Verification (Testcontainers)
- [ ] Integration test: Create entity as tenant A, verify tenant B cannot read (expect 404/empty)
- [ ] Integration test: Create entity as tenant A, verify tenant B cannot update (expect 403/404)
- [ ] Integration test: Platform super-admin (role `rls_super_admin`) can access all tenants
- [ ] Migration test: Apply migration, verify V36 verification queries pass

---

## Implementation Sequence & Dependencies

```
Week 1-2:  Glass Configuration Engine (Foundation)
   ├── V37 Migration + RLS verification
   ├── Backend services + API
   ├── Frontend UI (Configurator)
   └── Integration tests

Week 3-4:  AI Cutting Optimization (Depends on Config Engine)
   ├── V38 Migration + RLS verification
   ├── Engine abstraction + 3 optimizers
   ├── Remnant tracking + Machine adapters
   ├── Frontend UI
   └── Integration tests

Week 5-6:  Advanced Production Planning (Depends on Config Engine, Machines V17)
   ├── V39 Migration + RLS verification
   ├── Scheduler + Shift planning + Bottleneck detection
   ├── Frontend Gantt/Load visualization
   └── Integration tests

Week 7-8:  Manufacturing Cost Intelligence (Depends on Config Engine, Production Planning)
   ├── V40 Migration + RLS verification
   ├── Cost aggregation engine + Variance analysis
   ├── Machine cost + Energy tracking
   ├── Frontend dashboards
   └── Integration tests

Week 9:    White-Label Portals (Depends on TenantFilter domain resolution)
   ├── V41 Migration + RLS verification
   ├── Theme token system + Domain provisioning
   ├── Platform admin UI
   ├── Frontend theme integration
   └── Integration tests

Week 10:   Cross-Capability Integration Testing
   ├── End-to-end: Config → Optimization → Schedule → Cost
   ├── RLS boundary tests across all 5 capabilities
   ├── Performance tests (RLS overhead)
   └── Documentation & handoff
```

---

## Definition of Done (Per Capability)

Per Section 19 of specification, each capability is complete when:
- [ ] All database migrations applied and V36 verification passes
- [ ] Backend services implemented with unit tests (>80% coverage)
- [ ] REST API documented (OpenAPI) with integration tests
- [ ] Frontend UI implemented with component tests
- [ ] Permission checks on all endpoints (RBAC + feature flags)
- [ ] RLS enforcement verified via Testcontainers (tenant isolation)
- [ ] Feature flag gating where appropriate (`featureKey` on routes)
- [ ] Audit logging via `log_rls_access_auto` verified
- [ ] Documentation updated (API, data model, user guide)

---

## Risk Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| RLS fail-closed blocks development | HIGH | Use `rls_super_admin` role in dev; TenantFilter sets context on every request |
| Optimization engine performance | MEDIUM | Start with proven algorithms (Maximal Rectangle); benchmark before ML |
| Scheduling algorithm complexity | MEDIUM | Phase approach: basic FCFS → priority → finite capacity → dynamic |
| Cost aggregation data quality | HIGH | Validate planned costs from Config Engine; actuals from production events |
| Theme token conflicts | LOW | CSS variable scoping; tenant-specific prefix; fallback to defaults |

---

## Next Phase Preview (Phase 2: Intelligent Manufacturing)

| Capability | Depends On |
|---|---|
| Machine Integration Platform | Cost Intelligence (machine_costs), Production Planning (machines) |
| IoT Gateway | Machine Integration Platform |
| OEE & Machine Performance | Machine Integration Platform, IoT Gateway |
| Predictive Maintenance | IoT Gateway, OEE |
| Digital Glass Passport | Glass Configuration Engine, Cutting Optimization, Production Planning, Quality |

---

## Approval Gates

| Gate | Criteria | Approver |
|---|---|---|
| V37 Migration | V36 verification passes, RLS tests green | Tech Lead |
| Config Engine API | All endpoints return 200/401/403 correctly, tenant isolation verified | Tech Lead |
| Optimization Engine | 3 optimizers produce valid patterns, yield > 75% on test cases | Tech Lead |
| Production Scheduler | Generates valid schedule for 100 orders, bottlenecks detected | Tech Lead |
| Cost Intelligence | Planned vs actual variance < 5% on sample data | Tech Lead |
| White-Label | Tenant A sees Brand A, Tenant B sees Brand B on same domain | Product Owner |
| Phase 1 Complete | All 5 capabilities DoD met, integration tests pass | Engineering Manager |