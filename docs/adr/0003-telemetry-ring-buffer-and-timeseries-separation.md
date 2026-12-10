# ADR-0003: Telemetry Ring Buffer and Time-Series Separation

- **Status**: Accepted
- **Date**: 2026-12-08
- **Related**: R2 (Telemetry Storage Rule), Milestone M4 (`V55`), ADR-0005

## Context
Domain C (Smart Factory & IoT) introduces continuous high-frequency telemetry from glass manufacturing equipment (CNC cutting tables, edge grinders, tempering furnaces, autoclaves, IGU sealing lines) via OPC UA and MQTT gateways (`smartfactory` module).

Storing raw sub-second or per-second machine telemetry rows indefinitely in standard transactional PostgreSQL ERP tables (such as `machines`, `operation_runs`, `work_center_downtime`, or unpartitioned append-only tables) would cause:
- Unbounded table and index bloat in Neon PostgreSQL (`neondb`), degrading OLTP transactional latency for orders, inventory, and shop-floor scanning.
- Expensive `DELETE` vacuum overhead if row-by-row purging is attempted on an unpartitioned table.
- Lock contention against `TenantAwareDataSourceProxy` connection pools during bursty sensor ingestion.

## Decisions
1. **Strict Separation Between Operational ERP Tables and Telemetry Storage:**
   - Transactional MES tables (`operation_runs`, `scan_events`, `work_center_downtime`, `glass_passport_events`) store **discrete lifecycle events only** (start, pause, complete, fault, scan).
   - High-frequency sensor telemetry is isolated inside the `com.project.modules.smartfactory` module across three tiers:
     1. **Hot State (Optional Redis, `app.redis.enabled`):** Latest machine telemetry snapshot (e.g., current furnace zone temperature, line speed, power draw) cached with short TTL for live Digital Twin UI polling/SSE, with PostgreSQL fallback when Redis is disabled.
     2. **Bounded Raw Ring Buffer (`machine_telemetry_ring`):** PostgreSQL native `PARTITION BY RANGE (recorded_at)` daily partitions (`V55`), retaining **at most 7 days** (configurable `app.telemetry.ring-retention-days`, default `7`) of raw readings. Retention is enforced by a scheduled tenant-aware maintenance job that drops expired daily partitions (`DROP TABLE` / `DETACH PARTITION`) — zero row-by-row `DELETE` vacuum storms.
     3. **Downsampled Rollup & OEE Tables (`machine_telemetry_rollups`, `oee_shift_metrics`):** Scheduled aggregation compacts raw ring-buffer samples into 1-minute and per-shift min/max/avg/count buckets plus Availability/Performance/Quality OEE records for long-term BI (`plant_energy_readings_rollup` in M5) and predictive maintenance.
2. **Batch Ingestion & Fail-Closed Tenant Isolation:**
   - `TelemetryRingBufferService` ingests validated batches via JDBC batch inserts within explicit `TenantContext` bounds (derived from authenticated `iot_gateway_endpoints` tenant registration, never unvalidated payload headers).
   - `machine_telemetry_ring` and all rollup tables carry `tenant_id UUID NOT NULL` with `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `USING`/`WITH CHECK rls_tenant_isolation_check(tenant_id)`, and `trg_rls_audit` (applied cleanly to partitioned parent/child tables in PostgreSQL).
3. **H2 Test Parity:**
   - Because H2 (`application-test.yml`) does not support PostgreSQL `PARTITION BY RANGE`, the JPA entity / JDBC repository maps standard columns `(id, tenant_id, machine_id, metric_key, metric_value, unit, quality_code, recorded_at)` while `PARTITION BY RANGE (recorded_at)` DDL and partition management SQL live in `V55` and are exercised in PostgreSQL Testcontainers tests.

## Consequences
- **Positive:** Guarantees bounded raw telemetry storage footprint, sub-millisecond partition-drop cleanup, zero OLTP interference on ERP tables, and clean upgrade path to TimescaleDB/external TSDB if telemetry volume outgrows PostgreSQL native partitioning.
- **Trade-off:** Requires partition pre-creation and drop scheduling in `smartfactory` plus Testcontainers PostgreSQL verification for partition pruning and RLS inheritance.

## Verification
- `TelemetryRingBufferAndOeeTest` (Testcontainers PostgreSQL 16) verifies partitioned insert, RLS isolation across tenants, 1-minute/shift rollup accuracy, and automated partition expiry purge.
- `k6-load-test.js` (M4/M6) measures sustained telemetry batch ingestion alongside concurrent ERP transactions.
