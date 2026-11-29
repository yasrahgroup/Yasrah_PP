#  Target System Architecture

## 1. Domain Overview
**** is a Glass Manufacturing Production Management System (MES / Production Planning) that tracks glass orders from order entry through job card generation, 6-stage shop-floor QR scanning, quality control (QC) hold/rework management, rack packing, raw material inventory, and immutable scan audit logging.

## 2. Multi-Platform Architecture

```
+---------------------------+       +-----------------------------------+
|  React Web App (apps/web) |       | React Native Mobile (apps/mobile) |
|  Vite + React 18 + TS     |       | Expo Router + TS + Expo SQLite    |
|  TanStack Query + Axios   |       | Offline Drafts + Sync Queue       |
+-------------+-------------+       +-----------------+-----------------+
              |                                       |
              | HTTPS REST (/api/v1/*)                | HTTPS REST (/api/v1/* + /sync/*)
              +-------------------+-------------------+
                                  |
                                  v
              +---------------------------------------+
              |   Java 17.0.12 + Spring Boot 3.x      |
              |   (backend/java)                      |
              |   - Spring Security (JWT + Refresh)   |
              |   - Business & Workflow Engine        |
              |   - Sync Push/Pull & Conflict Engine  |
              |   - Push Notifications (Expo/FCM/APNs)|
              |   - Flyway + Spring Data JPA          |
              +-------------------+-------------------+
                                  |
                                  | JDBC + SSL (HikariCP)
                                  v
              +---------------------------------------+
              |   Neon Serverless PostgreSQL          |
              |   - 13+ Core MES & Inventory Tables   |
              |   - Sync, Device & Notification Tables|
              |   - Auth Refresh Token Store          |
              +---------------------------------------+
```

## 3. Existing Database Schema Audit (Neon PostgreSQL)
Inspected directly on Neon (`neondb`, `public` schema, Alembic head `0004`):

| Table | Rows (Audit) | Purpose |
|---|---:|---|
| `users` | 13 | User accounts (`ADMIN`, `MANAGER`, `OPERATOR`, `QC`, `PACKING`, `AUDITOR`) with BCrypt hashes |
| `customers` | 3 | Customer master records |
| `projects` | 2 | Projects linked to customers |
| `products` | 3 | Products (`DGU`, `TGU`, `MONO`) with `lites_per_unit` and `routing_stages` JSONB |
| `work_centers` | 6 | Work centers (`WC-CUT-01`, `WC-EDG-01`, `WC-TMP-01`, `WC-IGU-01`, `WC-QC-01`, `WC-PACK-01`) |
| `production_orders` | 6 | Orders (`MO-YYYY-NNNN`) with dimensions, quantity, `area_m2`, status |
| `job_cards` | 6 | Job cards (`JC-YYYY-NNNN`) with `qr_token` UUID, `qr_expires_at`, `qr_rotated_at`, status |
| `routing_steps` | 36 | Ordered workflow steps (`1..6`) per job card with `planned_qty`, `qty_unit`, status |
| `operation_runs` | 14 | Stage execution runs with server `start_at`/`end_at`, quantities, `batch_no`, comments |
| `scan_events` | 32 | Append-only audit trail (`id` bigserial, `event_uuid`, `accepted`, `reason`, `metadata` & `scan_metadata` JSONB) |
| `qc_inspections` | 6 | QC checks enforcing `approved_qty + hold_qty = checked_qty` |
| `rework_items` | 6 | Hold items (`RW-...`) with disposition (`REWORK_REQUIRED`, `RELEASED`, `SCRAPPED`) and decision |
| `packing_batches` | 4 | Rack packing records enforcing `packed_qty <= packable_balance` |
| `raw_materials` | 0 | Raw material catalog (glass sheets, spacers, sealants, argon gas, etc.) |
| `raw_material_stock` | 0 | Warehouse stock per location and batch |
| `raw_material_movements` | 0 | Inventory movement ledger (`RECEIPT`, `ISSUE`, `RETURN`, `ADJUSTMENT`, `TRANSFER`, `SCRAP`, `RESERVE`, `RELEASE`) |
| `glass_cutting_patterns` | 0 | Cutting sheet templates |
| `glass_cutting_pattern_parts` | 0 | Cutting pattern parts |
| `alembic_version` | 1 | Legacy Alembic revision (`0004`) |
| `glass_product_categories`, `glass_products` | 8, 31 | Pre-existing catalog tables in shared `neondb`; must be preserved untouched |

### Critical Schema Findings
1. `scan_events` contains both `metadata` (`jsonb NOT NULL DEFAULT '{}'`) and `scan_metadata` (`jsonb NOT NULL DEFAULT '[]'`). Java JPA writes must populate `metadata` safely (and preserve `scan_metadata` default) without dropping existing columns.
2. `raw_materials.material_type` is `VARCHAR(11)`, `unit_of_measure` is `VARCHAR(11)`, `raw_material_movements.movement_type` is `VARCHAR(10)` in Neon — JPA mappings and non-destructive Flyway adjustments must respect existing column widths/data.
3. Flyway must use `baseline-on-migrate: true` so existing Neon data and pre-existing tables remain intact, with new additive migrations (`V2__...`) for sync, notifications, refresh tokens, optimistic versioning, and mobile devices.

## 4. Core Business Workflows Preserved
1. **Order & Area Calculation**: `area_m2 = round((width_mm * height_mm / 1_000_000) * quantity, 3)`; sequential `MO-YYYY-NNNN`.
2. **Job Card & Lite Conversion**: `JC-YYYY-NNNN` + opaque `qr_token` UUID; `LITE` steps use `quantity * lites_per_unit`; `UNIT` steps use `quantity`. Order transitions to `IN_PRODUCTION`.
3. **Shop-Floor QR Scanning (`START` / `CLOSE`)**:
   - Server-authoritative timestamps (never client-supplied).
   - Sequential prerequisite enforcement (`sequence - 1` must be `COMPLETED`).
   - Duplicate `START` prevention & `CLOSE` requires active `IN_PROGRESS` run.
   - `completed_qty + rejected_qty + breakage_qty <= planned_qty`.
   - Immutable `scan_events` recorded for **both** accepted and rejected scans.
4. **QC & Rework**:
   - `approved_qty + hold_qty == checked_qty`.
   - `checked_qty <= assembled_qty - previously_checked`.
   - Holds create `rework_items` (`REWORK_REQUIRED`); resolving as `RELEASED` increases packable balance; `REJECTED` marks `SCRAPPED`.
5. **Packing & Final Close Gates**:
   - `packable_balance = max(0, approved + released_rework - already_packed)`.
   - `packed_qty <= packable_balance`; marks `PACKING` step `COMPLETED` once `total_packed >= planned_qty`.
   - Final close (`LOCKED`) requires all steps `COMPLETED`, assembly >= order qty, QC released >= order qty, packed >= order qty, and zero unresolved `REWORK_REQUIRED` items.
